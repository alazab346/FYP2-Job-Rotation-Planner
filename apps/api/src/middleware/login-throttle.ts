// Sign-in throttle (in memory, like the other limiters; docs/operations/BACKLOG.md R-04).
//
// 1. Per login identity: five consecutive failures for one login ID (normalised: trimmed, lower-case) from one client
//    block THAT login ID for 60 seconds. Every login ID has its own counter, so a Supervisor who mistypes five times
//    never affects the Administrator or an Employee signing in from the same browser or network. The key is what was
//    typed, never whether the account exists, so the answers are identical for known and unknown login IDs.
//    "Consecutive": a successful sign-in clears the counter, and a counter idle for 15 minutes is forgotten. The block
//    ends by itself; it is never extended by repeated requests and it is never permanent.
//
// 2. Per client IP, against password spraying: only when one IP produces failures for many DIFFERENT login IDs
//    (default 10 within 15 minutes) is that IP flagged for 15 minutes. While flagged, the IP may still sign in to any
//    login ID that signed in successfully from it during the last 24 hours ("known" users on a shared network keep
//    working); other login IDs are refused. One person's five failures count as one login ID and can never flag the
//    network.
//
// The server clock is authoritative: every refusal carries the seconds left (body `retryAfterSeconds` and a
// `Retry-After` header). A restart clears the counters.
import { HttpError } from "../lib/http-error.js";

export interface LoginThrottleOptions {
  /** Consecutive failures for one login ID (per client) that start the cooldown. */
  maxFailures?: number;
  /** Cooldown length once `maxFailures` is reached. */
  cooldownMs?: number;
  /** A login ID's failure counter is forgotten after this much time without another failure. */
  idleMs?: number;
  /** Distinct failing login IDs from one IP, within `sprayWindowMs`, that flag the IP. */
  sprayDistinctIds?: number;
  sprayWindowMs?: number;
  /** How long a flagged IP stays flagged. */
  sprayBlockMs?: number;
  /** A successful sign-in from an IP keeps that login ID usable from it while the IP is flagged, for this long. */
  trustMs?: number;
  /** Upper bound on tracked keys per map (the oldest are dropped). */
  maxKeys?: number;
  /** Clock, replaceable in tests. */
  now?: () => number;
}

interface PairEntry {
  failures: number;
  lastFailureAt: number;
  blockedUntil: number;
}
interface IpEntry {
  /** login ID -> time of its latest failure from this IP */
  failingIds: Map<string, number>;
  flaggedUntil: number;
}

const seconds = (ms: number) => Math.max(1, Math.ceil(ms / 1000));
export const normaliseLoginId = (loginId: string) => loginId.trim().toLowerCase();

export class LoginThrottle {
  private readonly pairs = new Map<string, PairEntry>();
  private readonly ips = new Map<string, IpEntry>();
  private readonly trusted = new Map<string, number>();
  private readonly o: Required<LoginThrottleOptions>;

  constructor(options: LoginThrottleOptions = {}) {
    this.o = {
      maxFailures: 5,
      cooldownMs: 60_000,
      idleMs: 15 * 60_000,
      sprayDistinctIds: 10,
      sprayWindowMs: 15 * 60_000,
      sprayBlockMs: 15 * 60_000,
      trustMs: 24 * 60 * 60_000,
      maxKeys: 10_000,
      now: () => Date.now(), // read at call time, so a replaced clock is honoured
      ...options,
    };
  }

  private static key(ip: string, loginId: string) {
    return `${ip}\u0000${normaliseLoginId(loginId)}`;
  }

  /** Seconds the client must still wait before trying this login ID (0 when it may try). Never changes a counter. */
  check(ip: string, loginId: string): number {
    const now = this.o.now();
    const key = LoginThrottle.key(ip, loginId);
    const pair = this.pairs.get(key);
    const pairWait = pair && pair.blockedUntil > now ? pair.blockedUntil - now : 0;
    const ipEntry = this.ips.get(ip);
    const trustedAt = this.trusted.get(key);
    const isTrusted = trustedAt !== undefined && now - trustedAt <= this.o.trustMs;
    const ipWait = ipEntry && ipEntry.flaggedUntil > now && !isTrusted ? ipEntry.flaggedUntil - now : 0;
    const wait = Math.max(pairWait, ipWait);
    return wait > 0 ? seconds(wait) : 0;
  }

  /**
   * Records a failed sign-in. Returns the seconds to wait when this failure started (or falls in) a block, else 0.
   * The fifth consecutive failure returns the full cooldown, so the very response that starts the block lets the
   * browser start counting.
   */
  recordFailure(ip: string, loginId: string): number {
    const now = this.o.now();
    const id = normaliseLoginId(loginId);
    const key = LoginThrottle.key(ip, id);

    let pair = this.pairs.get(key);
    if (!pair || now - pair.lastFailureAt > this.o.idleMs || (pair.blockedUntil > 0 && pair.blockedUntil <= now)) {
      pair = { failures: 0, lastFailureAt: now, blockedUntil: 0 };
    }
    pair.failures += 1;
    pair.lastFailureAt = now;
    if (pair.failures >= this.o.maxFailures) pair.blockedUntil = now + this.o.cooldownMs;
    this.pairs.delete(key); // re-insert so Map order stays oldest-first
    this.pairs.set(key, pair);

    // Spraying detector: distinct failing login IDs from this IP within the window.
    let ipEntry = this.ips.get(ip);
    if (!ipEntry) ipEntry = { failingIds: new Map(), flaggedUntil: 0 };
    for (const [k, t] of ipEntry.failingIds) if (now - t >= this.o.sprayWindowMs) ipEntry.failingIds.delete(k);
    ipEntry.failingIds.delete(id);
    ipEntry.failingIds.set(id, now);
    if (ipEntry.failingIds.size > this.o.sprayDistinctIds * 4) {
      for (const k of ipEntry.failingIds.keys()) {
        if (ipEntry.failingIds.size <= this.o.sprayDistinctIds * 4) break;
        ipEntry.failingIds.delete(k);
      }
    }
    if (ipEntry.failingIds.size >= this.o.sprayDistinctIds && ipEntry.flaggedUntil <= now) {
      ipEntry.flaggedUntil = now + this.o.sprayBlockMs;
      ipEntry.failingIds.clear(); // like the per-ID rule: after the block, counting starts again from zero
    }
    this.ips.delete(ip);
    this.ips.set(ip, ipEntry);

    this.prune(now);
    return this.check(ip, id);
  }

  /** A successful sign-in ends this login ID's failure streak and marks it as known from this IP. */
  recordSuccess(ip: string, loginId: string): void {
    const key = LoginThrottle.key(ip, loginId);
    this.pairs.delete(key);
    this.trusted.delete(key);
    this.trusted.set(key, this.o.now());
    this.prune(this.o.now());
  }

  /** Forgets everything (tests). */
  reset(): void {
    this.pairs.clear();
    this.ips.clear();
    this.trusted.clear();
  }

  private prune(now: number) {
    const cap = <V>(m: Map<string, V>, expired: (v: V) => boolean) => {
      if (m.size <= this.o.maxKeys) return;
      for (const [k, v] of m) if (expired(v)) m.delete(k);
      for (const k of m.keys()) {
        if (m.size <= this.o.maxKeys) break;
        m.delete(k);
      }
    };
    cap(this.pairs, (v) => v.blockedUntil <= now && now - v.lastFailureAt > this.o.idleMs);
    cap(this.ips, (v) => v.flaggedUntil <= now && [...v.failingIds.values()].every((t) => now - t >= this.o.sprayWindowMs));
    cap(this.trusted, (t) => now - t > this.o.trustMs);
  }
}

/** Plain-language wait, e.g. "60 seconds" or "15 minutes". */
export function formatWait(totalSeconds: number): string {
  if (totalSeconds < 120) return `${totalSeconds} second${totalSeconds === 1 ? "" : "s"}`;
  return `${Math.ceil(totalSeconds / 60)} minutes`;
}

/** The 429 the sign-in route answers with (message, `retryAfterSeconds` in the body, `Retry-After` header). */
export function tooManyAttempts(waitSeconds: number): HttpError {
  return new HttpError(429, `Too many unsuccessful sign-in attempts. Please wait ${formatWait(waitSeconds)} before trying again.`, waitSeconds);
}

/** The throttle used by POST /api/auth/login. */
export const loginThrottle = new LoginThrottle();
