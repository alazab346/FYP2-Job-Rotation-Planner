// Pure helpers for the sign-in cooldown shown after the API answers 429 (five failed attempts for one login ID).
//
// The server is the authority: it refuses sign-in requests during a cooldown whatever the browser does. The browser
// only mirrors the remaining time so the user can see it. Cooldowns are kept PER LOGIN ID, because the server locks each
// login ID separately: the Supervisor's cooldown must never appear when someone types "test-administrator".
//
// Storage: one localStorage entry, a JSON object { <key of the login ID>: <deadline ms since the epoch> }. The key is a
// hash of the normalised login ID (trimmed, lower case, as the server reads it), so login IDs are not written to the
// browser in clear text. localStorage is shared by the tabs of one browser, so a reload or a second tab shows the same
// countdown for the same login ID. Expired entries are dropped whenever the store is read or written. If the browser
// clock is wrong the worst case is a button enabled a little early or late; an early attempt is refused again by the
// server, which answers with the true remaining time.

/** localStorage key holding the per-login-ID deadlines. */
export const COOLDOWN_KEY = "jrp.loginCooldowns";
/** The single, shared deadline used before cooldowns were per login ID; removed when found. */
export const LEGACY_COOLDOWN_KEY = "jrp.loginBlockedUntil";

/** Longest cooldown the browser will honour (the API's widest rule is 15 minutes), so a damaged value cannot lock the form. */
export const MAX_COOLDOWN_SECONDS = 15 * 60;
/** At most this many login IDs are remembered (the newest deadlines are kept). */
export const MAX_TRACKED_IDS = 50;

/** Deadlines by login-ID key. */
export type Deadlines = Record<string, number>;

/** Whole seconds left until `blockedUntil` (rounded up), never negative. */
export function remainingSeconds(blockedUntil: number | undefined, now: number): number {
  if (blockedUntil === undefined || !Number.isFinite(blockedUntil) || blockedUntil <= now) return 0;
  return Math.min(MAX_COOLDOWN_SECONDS, Math.ceil((blockedUntil - now) / 1000));
}

/** "00:60" … "00:01" for the usual 60-second cooldown; "mm:ss" beyond a minute and a half. */
export function formatCountdown(totalSeconds: number): string {
  const s = Math.max(0, Math.floor(totalSeconds));
  if (s <= 99) return `00:${String(s).padStart(2, "0")}`;
  return `${String(Math.floor(s / 60)).padStart(2, "0")}:${String(s % 60).padStart(2, "0")}`;
}

/** The deadline implied by an API answer of "wait this many seconds", or null when the answer has no usable value. */
export function deadlineFromRetryAfter(retryAfterSeconds: unknown, now: number): number | null {
  if (typeof retryAfterSeconds !== "number" || !Number.isFinite(retryAfterSeconds) || retryAfterSeconds <= 0) return null;
  return now + Math.min(retryAfterSeconds, MAX_COOLDOWN_SECONDS) * 1000;
}

/** The login ID as the server compares it. */
export const normaliseLoginId = (loginId: string) => loginId.trim().toLowerCase();

const fnv1a = (s: string, seed: number) => {
  let h = seed >>> 0;
  for (let i = 0; i < s.length; i++) {
    h ^= s.charCodeAt(i);
    h = Math.imul(h, 0x01000193);
  }
  return (h >>> 0).toString(16).padStart(8, "0");
};

/** Storage key for a login ID: 16 hex characters (two 32-bit FNV-1a hashes); "" for an empty login ID. */
export function cooldownKeyFor(loginId: string): string {
  const id = normaliseLoginId(loginId);
  return id ? fnv1a(id, 0x811c9dc5) + fnv1a(id, 0x01000193 ^ 0x5bd1e995) : "";
}
const KEY_PATTERN = /^[0-9a-f]{16}$/;

/** Only the deadlines still in the future, newest MAX_TRACKED_IDS. */
export function liveDeadlines(d: Deadlines, now: number): Deadlines {
  const live = Object.entries(d).filter(([k, v]) => KEY_PATTERN.test(k) && remainingSeconds(v, now) > 0);
  live.sort((a, b) => b[1] - a[1]);
  return Object.fromEntries(live.slice(0, MAX_TRACKED_IDS));
}

type StorageLike = Pick<Storage, "getItem" | "setItem" | "removeItem">;

function safeStorage(): StorageLike | null {
  try {
    return typeof localStorage === "undefined" ? null : localStorage;
  } catch {
    return null; // blocked storage (private window, site data disabled): countdowns then do not survive a reload
  }
}

/** The stored live deadlines, or null when there is no usable storage. */
export function loadDeadlines(now: number, storage: StorageLike | null = safeStorage()): Deadlines | null {
  let raw: string | null;
  try {
    if (!storage) return null;
    raw = storage.getItem(COOLDOWN_KEY);
  } catch {
    return null; // storage refuses to be read
  }
  try {
    const parsed: unknown = raw ? JSON.parse(raw) : {};
    if (!parsed || typeof parsed !== "object" || Array.isArray(parsed)) return {};
    const numbers: Deadlines = {};
    for (const [k, v] of Object.entries(parsed)) if (typeof v === "number") numbers[k] = v;
    return liveDeadlines(numbers, now);
  } catch {
    return {}; // garbage in the entry: treat as empty
  }
}

function save(d: Deadlines, storage: StorageLike | null) {
  try {
    if (Object.keys(d).length > 0) storage?.setItem(COOLDOWN_KEY, JSON.stringify(d));
    else storage?.removeItem(COOLDOWN_KEY);
  } catch {
    /* storage full or blocked: the in-page state still works */
  }
}

/** Remaining deadline for one login ID (0 when none). */
export function readBlockedUntil(loginId: string, now: number, storage: StorageLike | null = safeStorage()): number {
  const key = cooldownKeyFor(loginId);
  return (key && loadDeadlines(now, storage)?.[key]) || 0;
}

/** Records a deadline for one login ID (other login IDs are untouched) and returns the stored map, or null without storage. */
export function writeBlockedUntil(loginId: string, deadline: number, now: number, storage: StorageLike | null = safeStorage()): Deadlines | null {
  const key = cooldownKeyFor(loginId);
  const d = loadDeadlines(now, storage);
  if (d === null || !key) return d;
  const next = liveDeadlines({ ...d, [key]: deadline }, now);
  save(next, storage);
  return next;
}

/** Forgets one login ID's deadline (after it signed in successfully); returns the stored map, or null without storage. */
export function clearBlockedUntil(loginId: string, now: number, storage: StorageLike | null = safeStorage()): Deadlines | null {
  const key = cooldownKeyFor(loginId);
  const d = loadDeadlines(now, storage);
  if (d === null) return null;
  delete d[key];
  save(d, storage);
  return d;
}

/**
 * Drops expired deadlines from the store and returns what is left (null without storage). Safe for several tabs: an
 * entry another tab has just extended is still in the future and is kept.
 */
export function pruneDeadlines(now: number, storage: StorageLike | null = safeStorage()): Deadlines | null {
  const d = loadDeadlines(now, storage);
  if (d !== null) save(d, storage);
  return d;
}

/** Removes the old single shared deadline, which applied one person's cooldown to every login ID. */
export function dropLegacyCooldown(storage: StorageLike | null = safeStorage()): void {
  try {
    storage?.removeItem(LEGACY_COOLDOWN_KEY);
  } catch {
    /* ignore */
  }
}
