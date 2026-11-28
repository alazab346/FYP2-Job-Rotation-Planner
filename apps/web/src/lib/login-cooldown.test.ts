import { describe, expect, it } from "vitest";
import {
  COOLDOWN_KEY,
  LEGACY_COOLDOWN_KEY,
  MAX_COOLDOWN_SECONDS,
  MAX_TRACKED_IDS,
  clearBlockedUntil,
  cooldownKeyFor,
  deadlineFromRetryAfter,
  dropLegacyCooldown,
  formatCountdown,
  loadDeadlines,
  pruneDeadlines,
  readBlockedUntil,
  remainingSeconds,
  writeBlockedUntil,
} from "./login-cooldown";

const memoryStorage = () => {
  const m = new Map<string, string>();
  return { getItem: (k: string) => m.get(k) ?? null, setItem: (k: string, v: string) => void m.set(k, v), removeItem: (k: string) => void m.delete(k), raw: m };
};

describe("formatCountdown", () => {
  it("shows 00:60 down to 00:00 for the 60-second cooldown", () => {
    expect(formatCountdown(60)).toBe("00:60");
    expect(formatCountdown(59)).toBe("00:59");
    expect(formatCountdown(10)).toBe("00:10");
    expect(formatCountdown(1)).toBe("00:01");
    expect(formatCountdown(0)).toBe("00:00");
  });
  it("switches to mm:ss for longer waits and never goes negative", () => {
    expect(formatCountdown(100)).toBe("01:40");
    expect(formatCountdown(900)).toBe("15:00");
    expect(formatCountdown(-5)).toBe("00:00");
  });
});

describe("remainingSeconds", () => {
  it("counts down by whole seconds, rounding up, and stops at zero", () => {
    const until = 1_000_000 + 60_000;
    expect(remainingSeconds(until, 1_000_000)).toBe(60);
    expect(remainingSeconds(until, 1_000_001)).toBe(60); // 59.999 s left still shows 60
    expect(remainingSeconds(until, 1_001_000)).toBe(59);
    expect(remainingSeconds(until, 1_059_000)).toBe(1);
    expect(remainingSeconds(until, 1_060_000)).toBe(0);
    expect(remainingSeconds(until, 2_000_000)).toBe(0);
  });
  it("ignores unusable and absurd deadlines", () => {
    expect(remainingSeconds(Number.NaN, 5)).toBe(0);
    expect(remainingSeconds(undefined, 5)).toBe(0);
    expect(remainingSeconds(0, 5)).toBe(0);
    expect(remainingSeconds(10 ** 15, 5)).toBe(MAX_COOLDOWN_SECONDS);
  });
});

describe("deadlineFromRetryAfter", () => {
  it("turns the API's seconds into a deadline and rejects bad values", () => {
    expect(deadlineFromRetryAfter(60, 1000)).toBe(61_000);
    expect(deadlineFromRetryAfter(40, 1000)).toBe(41_000);
    expect(deadlineFromRetryAfter(100_000, 0)).toBe(MAX_COOLDOWN_SECONDS * 1000);
    for (const bad of [undefined, null, "60", 0, -1, Number.NaN, Infinity]) expect(deadlineFromRetryAfter(bad, 1000)).toBeNull();
  });
});

describe("cooldownKeyFor", () => {
  it("matches the server's reading of the login ID (trimmed, case-insensitive) and differs between login IDs", () => {
    expect(cooldownKeyFor("test-supervisor")).toMatch(/^[0-9a-f]{16}$/);
    expect(cooldownKeyFor("  TEST-Supervisor ")).toBe(cooldownKeyFor("test-supervisor"));
    const keys = ["test-supervisor", "test-administrator", "test-employee", "employee-01", "employee-02"].map(cooldownKeyFor);
    expect(new Set(keys).size).toBe(keys.length);
    expect(cooldownKeyFor("   ")).toBe("");
  });
  it("does not store the login ID in clear text", () => {
    const s = memoryStorage();
    writeBlockedUntil("test-supervisor", 61_000, 1_000, s);
    expect(s.raw.get(COOLDOWN_KEY)).not.toContain("supervisor");
  });
});

describe("one cooldown per login ID", () => {
  it("a locked Supervisor does not lock the Administrator or any employee", () => {
    const s = memoryStorage();
    writeBlockedUntil("test-supervisor", 61_000, 1_000, s);
    expect(readBlockedUntil("test-supervisor", 1_000, s)).toBe(61_000);
    for (const other of ["test-administrator", "test-employee", "employee-01", "employee-02"]) expect(readBlockedUntil(other, 1_000, s)).toBe(0);
  });
  it("several login IDs keep their own deadlines; clearing one leaves the others", () => {
    const s = memoryStorage();
    writeBlockedUntil("user-a", 61_000, 1_000, s);
    writeBlockedUntil("user-b", 91_000, 31_000, s);
    expect(readBlockedUntil("user-a", 31_000, s)).toBe(61_000);
    expect(readBlockedUntil("user-b", 31_000, s)).toBe(91_000);
    clearBlockedUntil("user-a", 31_000, s);
    expect(readBlockedUntil("user-a", 31_000, s)).toBe(0);
    expect(readBlockedUntil("user-b", 31_000, s)).toBe(91_000);
  });
  it("reads back only while in the future (reload, second tab), and never shows an expired one", () => {
    const s = memoryStorage();
    writeBlockedUntil("test-supervisor", 61_000, 1_000, s);
    expect(readBlockedUntil("test-supervisor", 31_000, s)).toBe(61_000);
    expect(readBlockedUntil("test-supervisor", 61_000, s)).toBe(0);
    expect(loadDeadlines(61_000, s)).toEqual({});
  });
  it("pruning drops finished deadlines but keeps one another tab has just extended", () => {
    const s = memoryStorage();
    writeBlockedUntil("user-a", 61_000, 1_000, s);
    writeBlockedUntil("user-b", 200_000, 1_000, s);
    expect(pruneDeadlines(61_000, s)).toEqual({ [cooldownKeyFor("user-b")]: 200_000 });
    expect(JSON.parse(s.raw.get(COOLDOWN_KEY)!)).toEqual({ [cooldownKeyFor("user-b")]: 200_000 });
    pruneDeadlines(200_000, s);
    expect(s.raw.has(COOLDOWN_KEY)).toBe(false);
  });
  it("remembers at most MAX_TRACKED_IDS login IDs", () => {
    const s = memoryStorage();
    for (let i = 0; i < MAX_TRACKED_IDS + 10; i++) writeBlockedUntil(`ghost-${i}`, 100_000 + i, 1_000, s);
    expect(Object.keys(loadDeadlines(1_000, s)!)).toHaveLength(MAX_TRACKED_IDS);
    expect(readBlockedUntil(`ghost-${MAX_TRACKED_IDS + 9}`, 1_000, s)).toBe(100_000 + MAX_TRACKED_IDS + 9); // newest kept
  });
  it("removes the old single shared deadline", () => {
    const s = memoryStorage();
    s.setItem(LEGACY_COOLDOWN_KEY, "9999999999999");
    dropLegacyCooldown(s);
    expect(s.raw.has(LEGACY_COOLDOWN_KEY)).toBe(false);
  });
  it("copes with garbage, a missing store and a store that throws", () => {
    const s = memoryStorage();
    s.setItem(COOLDOWN_KEY, "not-json");
    expect(readBlockedUntil("test-supervisor", 1_000, s)).toBe(0);
    s.setItem(COOLDOWN_KEY, JSON.stringify({ [cooldownKeyFor("x")]: "61000", "not-a-key": 61_000 }));
    expect(loadDeadlines(1_000, s)).toEqual({});
    expect(readBlockedUntil("test-supervisor", 1_000, null)).toBe(0);
    expect(writeBlockedUntil("test-supervisor", 61_000, 1_000, null)).toBeNull();
    const throwing = { getItem: () => { throw new Error("blocked"); }, setItem: () => { throw new Error("blocked"); }, removeItem: () => { throw new Error("blocked"); } };
    expect(loadDeadlines(1_000, throwing)).toBeNull();
    expect(() => writeBlockedUntil("a", 1, 0, throwing)).not.toThrow();
    expect(() => clearBlockedUntil("a", 0, throwing)).not.toThrow();
    expect(() => dropLegacyCooldown(throwing)).not.toThrow();
  });
});
