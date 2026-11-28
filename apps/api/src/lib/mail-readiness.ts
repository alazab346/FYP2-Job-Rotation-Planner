// Whether password-recovery emails can actually be delivered right now.
//
// "SMTP_HOST is set" is not enough: it can point at a Mailpit container that is not running, a wrong port, or a server
// that refuses the login. So readiness is a real check of the mail server (connect, TLS and authentication with
// nodemailer's verify(); no message is sent), cached so that:
//  - the sign-in page and /auth/options never wait for a mail server: a recent answer is returned at once, a stale one is
//    returned while a fresh check runs in the background, and with no answer yet the wait is capped (waitMs);
//  - a working server is re-checked every okTtlMs, a failing one sooner (failTtlMs), so recovery comes back by itself;
//  - concurrent checks share one connection attempt (single flight).
// Real sends feed the same state: a connection/authentication failure marks the service not ready at once; a success
// marks it ready. A rejected recipient (bad address) says nothing about the service and is ignored.
// The answer depends only on server configuration and the mail server, never on an account, so using it in public
// responses reveals nothing about who is registered. Nothing here logs credentials or addresses.

/** Error codes (nodemailer / Node) that mean "the mail service itself is unavailable". */
const SERVICE_ERRORS = new Set(["ECONNECTION", "ECONNREFUSED", "ECONNRESET", "ETIMEDOUT", "ESOCKET", "EDNS", "ENOTFOUND", "EAUTH", "EENVELOPE_TLS", "ETLS"]);

export const isServiceError = (e: unknown): boolean => {
  const code = (e as { code?: unknown } | null)?.code;
  const response = (e as { responseCode?: unknown } | null)?.responseCode;
  return (typeof code === "string" && SERVICE_ERRORS.has(code)) || response === 535 || response === 534;
};

export interface MailReadinessOptions {
  /** Whether an outgoing mail server is configured at all (SMTP_HOST). */
  configured: () => boolean;
  /** Connects and authenticates; rejects when the service cannot be used. Sends nothing. */
  verify: () => Promise<void>;
  now?: () => number;
  /** How long a "ready" answer is trusted (default 5 minutes). */
  okTtlMs?: number;
  /** How long a "not ready" answer is trusted before checking again (default 30 seconds). */
  failTtlMs?: number;
  /** Longest a single verification may take (default 6 seconds). */
  verifyTimeoutMs?: number;
  /** Longest a caller waits when there is no answer yet (default 2.5 seconds). */
  waitMs?: number;
  /** Called when the answer changes, with a short reason code (never a message that could hold secrets). */
  onChange?: (ready: boolean, reason: string) => void;
}

export function createMailReadiness(o: MailReadinessOptions) {
  const now = o.now ?? (() => Date.now());
  const okTtl = o.okTtlMs ?? 5 * 60_000;
  const failTtl = o.failTtlMs ?? 30_000;
  const verifyTimeout = o.verifyTimeoutMs ?? 6_000;
  const waitCap = o.waitMs ?? 2_500;
  let state: { ready: boolean; at: number } | null = null;
  let inflight: Promise<boolean> | null = null;

  const set = (ready: boolean, reason: string) => {
    const changed = state?.ready !== ready;
    state = { ready, at: now() };
    if (changed) o.onChange?.(ready, reason);
  };
  const reasonOf = (e: unknown) => {
    const c = (e as { code?: unknown } | null)?.code;
    return typeof c === "string" ? c : "UNREACHABLE";
  };
  const fresh = () => !!state && now() - state.at < (state.ready ? okTtl : failTtl);

  function refresh(): Promise<boolean> {
    if (inflight) return inflight;
    inflight = new Promise<boolean>((resolve) => {
      let done = false;
      const finish = (ready: boolean, reason: string) => {
        if (done) return;
        done = true;
        clearTimeout(timer);
        set(ready, reason);
        inflight = null;
        resolve(ready);
      };
      const timer = setTimeout(() => finish(false, "TIMEOUT"), verifyTimeout);
      let started: Promise<void>;
      try {
        started = o.verify();
      } catch (e) {
        started = Promise.reject(e);
      }
      started.then(
        () => finish(true, "OK"),
        (e) => finish(false, reasonOf(e)),
      );
    });
    return inflight;
  }

  return {
    /** Whether recovery emails can be delivered now. Never throws; never waits longer than waitMs. */
    async check(): Promise<boolean> {
      if (!o.configured()) return false;
      if (fresh()) return state!.ready;
      const running = refresh();
      if (state) return state.ready; // stale answer now, fresh one for the next caller
      return Promise.race([running, new Promise<boolean>((r) => setTimeout(() => r(false), waitCap).unref?.())]);
    },
    /** Reports the outcome of a real send. `undefined` = delivered to the mail server. */
    noteSend(error?: unknown): void {
      if (!o.configured()) return;
      if (error === undefined) set(true, "SEND_OK");
      else if (isServiceError(error)) set(false, reasonOf(error));
    },
    /** Forgets the cached answer (tests). */
    reset(): void {
      state = null;
      inflight = null;
    },
  };
}
