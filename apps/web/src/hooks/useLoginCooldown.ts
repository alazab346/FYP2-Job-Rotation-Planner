import { useCallback, useEffect, useState } from "react";
import {
  COOLDOWN_KEY,
  type Deadlines,
  clearBlockedUntil,
  cooldownKeyFor,
  deadlineFromRetryAfter,
  dropLegacyCooldown,
  liveDeadlines,
  loadDeadlines,
  pruneDeadlines,
  remainingSeconds,
  writeBlockedUntil,
} from "@/lib/login-cooldown";

const without = <V,>(o: Record<string, V>, k: string): Record<string, V> => {
  if (!(k in o)) return o;
  const copy = { ...o };
  delete copy[k];
  return copy;
};

/**
 * Sign-in cooldowns, one per login ID, for the login ID currently typed in the form.
 *
 * `remaining` / `active` describe that login ID only: switching to another login ID shows that one's own state (usually
 * none). `start(loginId, retryAfterSeconds)` records the API's answer for the login ID that was submitted (false when the
 * value is unusable), `clear(loginId)` forgets it after a successful sign-in, and `expired` is true once that login ID's
 * cooldown has run out while the page was open. Deadlines are shared through localStorage, so a reload or another tab of
 * the same browser shows the same countdown for the same login ID; expired ones are never shown.
 */
export function useLoginCooldown(loginId: string) {
  const key = cooldownKeyFor(loginId);
  const [deadlines, setDeadlines] = useState<Deadlines>(() => {
    dropLegacyCooldown();
    return loadDeadlines(Date.now()) ?? {};
  });
  const [now, setNow] = useState(() => Date.now());
  const [ended, setEnded] = useState<Record<string, true>>({}); // login-ID keys whose cooldown ran out on this page

  const remaining = remainingSeconds(deadlines[key], now);

  // Tick while any cooldown is known (so switching login IDs always shows a current value), and retire finished ones.
  useEffect(() => {
    const keys = Object.keys(deadlines);
    if (keys.length === 0) return;
    const id = window.setInterval(() => {
      const t = Date.now();
      setNow(t);
      const done = keys.filter((k) => remainingSeconds(deadlines[k], t) === 0);
      if (done.length === 0) return;
      setEnded((e) => ({ ...e, ...Object.fromEntries(done.map((k) => [k, true as const])) }));
      setDeadlines(pruneDeadlines(t) ?? liveDeadlines(deadlines, t));
    }, 250);
    return () => window.clearInterval(id);
  }, [deadlines]);

  // Another tab started, ended or cleared a cooldown.
  useEffect(() => {
    const onStorage = (e: StorageEvent) => {
      if (e.key !== COOLDOWN_KEY && e.key !== null) return;
      const t = Date.now();
      const next = loadDeadlines(t) ?? {};
      // Gone because its time ran out (the other tab retired it a moment earlier): show "try again" here too.
      // Gone well before its time: that login ID signed in elsewhere; nothing to announce.
      const finished = Object.keys(deadlines).filter((k) => !(k in next) && deadlines[k] - t < 2000);
      setNow(t);
      setDeadlines(next);
      setEnded((was) => {
        const out = { ...was };
        for (const k of finished) out[k] = true;
        for (const k of Object.keys(next)) delete out[k]; // a new cooldown started for that login ID
        return out;
      });
    };
    window.addEventListener("storage", onStorage);
    return () => window.removeEventListener("storage", onStorage);
  }, [deadlines]);

  const start = useCallback((forLoginId: string, retryAfterSeconds: unknown): boolean => {
    const t = Date.now();
    const deadline = deadlineFromRetryAfter(retryAfterSeconds, t);
    const k = cooldownKeyFor(forLoginId);
    if (!deadline || !k) return false;
    const stored = writeBlockedUntil(forLoginId, deadline, t);
    setNow(t);
    setDeadlines((d) => stored ?? liveDeadlines({ ...d, [k]: deadline }, t));
    setEnded((e) => without(e, k));
    return true;
  }, []);

  const clear = useCallback((forLoginId: string) => {
    const t = Date.now();
    const k = cooldownKeyFor(forLoginId);
    const stored = clearBlockedUntil(forLoginId, t);
    setDeadlines((d) => stored ?? without(d, k));
    setEnded((e) => without(e, k));
  }, []);

  return { remaining, active: remaining > 0, expired: remaining === 0 && !!ended[key], start, clear };
}
