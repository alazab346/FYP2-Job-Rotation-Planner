// Unit tests of the sign-in throttle with an injected clock (no database, no waiting).
import { describe, expect, it } from "vitest";
import { LoginThrottle, formatWait, tooManyAttempts } from "./login-throttle.js";

function setup(options = {}) {
  let t = 1_000_000;
  const clock = { advance: (ms: number) => (t += ms) };
  const throttle = new LoginThrottle({ now: () => t, ...options });
  return { throttle, clock };
}
const fail = (th: LoginThrottle, n: number, ip = "1.1.1.1", id = "alice") => Array.from({ length: n }, () => th.recordFailure(ip, id));

describe("five consecutive failures start a 60-second cooldown", () => {
  it("allows failures 1 to 4 without blocking", () => {
    const { throttle } = setup();
    expect(fail(throttle, 4)).toEqual([0, 0, 0, 0]);
    expect(throttle.check("1.1.1.1", "alice")).toBe(0);
  });

  it("blocks on the fifth failure and reports the full 60 seconds", () => {
    const { throttle } = setup();
    const results = fail(throttle, 5);
    expect(results.slice(0, 4)).toEqual([0, 0, 0, 0]);
    expect(results[4]).toBe(60);
    expect(throttle.check("1.1.1.1", "alice")).toBe(60);
  });

  it("counts the remaining time down from the server clock and rounds up", () => {
    const { throttle, clock } = setup();
    fail(throttle, 5);
    clock.advance(1_000);
    expect(throttle.check("1.1.1.1", "alice")).toBe(59);
    clock.advance(500);
    expect(throttle.check("1.1.1.1", "alice")).toBe(59); // 58.5 s left -> 59
    clock.advance(58_000);
    expect(throttle.check("1.1.1.1", "alice")).toBe(1);
  });

  it("allows a new attempt exactly when the 60 seconds are over, then starts a fresh count", () => {
    const { throttle, clock } = setup();
    fail(throttle, 5);
    clock.advance(59_999);
    expect(throttle.check("1.1.1.1", "alice")).toBe(1);
    clock.advance(1);
    expect(throttle.check("1.1.1.1", "alice")).toBe(0);
    expect(throttle.recordFailure("1.1.1.1", "alice")).toBe(0); // failure 1 of a new streak
    expect(fail(throttle, 3)).toEqual([0, 0, 0]);
    expect(fail(throttle, 1)).toEqual([60]); // the fifth failure of the new streak
  });

  it("does not extend the cooldown while the client keeps asking (check never changes counters)", () => {
    const { throttle, clock } = setup();
    fail(throttle, 5);
    for (let i = 0; i < 30; i++) {
      clock.advance(1_000);
      throttle.check("1.1.1.1", "alice");
    }
    expect(throttle.check("1.1.1.1", "alice")).toBe(30);
  });
});

describe("consecutive means consecutive", () => {
  it("a success resets the counter", () => {
    const { throttle } = setup();
    fail(throttle, 4);
    throttle.recordSuccess("1.1.1.1", "alice");
    expect(fail(throttle, 4)).toEqual([0, 0, 0, 0]);
    expect(throttle.check("1.1.1.1", "alice")).toBe(0);
  });

  it("failures older than 15 idle minutes are forgotten", () => {
    const { throttle, clock } = setup();
    fail(throttle, 4);
    clock.advance(15 * 60_000 + 1);
    expect(fail(throttle, 4)).toEqual([0, 0, 0, 0]);
  });
});

describe("scoping: nobody can lock somebody else out", () => {
  it("a block applies to one (IP, login ID) pair only", () => {
    const { throttle } = setup();
    fail(throttle, 5, "1.1.1.1", "alice");
    expect(throttle.check("1.1.1.1", "alice")).toBe(60);
    expect(throttle.check("2.2.2.2", "alice")).toBe(0); // the real user on another network is not affected
    expect(throttle.check("1.1.1.1", "bob")).toBe(0); // the same client may still try another login ID
  });

  it("unknown and known login IDs are treated identically (the key is what was typed)", () => {
    const { throttle } = setup();
    expect(fail(throttle, 5, "1.1.1.1", "no-such-user")).toEqual([0, 0, 0, 0, 60]);
    expect(fail(throttle, 5, "1.1.1.1", "test-supervisor")).toEqual([0, 0, 0, 0, 60]);
  });

  it("the block always ends by itself (never longer than the cooldown, never permanent)", () => {
    const { throttle, clock } = setup();
    fail(throttle, 5);
    clock.advance(60_000);
    expect(throttle.check("1.1.1.1", "alice")).toBe(0);
  });
});

describe("independent per login identity", () => {
  it("five Supervisor failures lock the Supervisor only; Administrator and Employees on the same IP are unaffected", () => {
    const { throttle } = setup();
    expect(fail(throttle, 5, "10.0.0.1", "test-supervisor").at(-1)).toBe(60);
    expect(throttle.check("10.0.0.1", "test-supervisor")).toBe(60);
    for (const other of ["test-administrator", "employee-01", "employee-02"]) expect(throttle.check("10.0.0.1", other)).toBe(0);
  });

  it("several users each failing up to five times do not affect each other or a further user", () => {
    const { throttle } = setup();
    for (const u of ["a", "b", "c", "d"]) fail(throttle, 5, "10.0.0.1", u);
    for (const u of ["a", "b", "c", "d"]) expect(throttle.check("10.0.0.1", u)).toBe(60);
    expect(throttle.check("10.0.0.1", "e")).toBe(0);
  });

  it("normalises the login ID the way the route does (case and surrounding spaces)", () => {
    const { throttle } = setup();
    fail(throttle, 4, "10.0.0.1", "Test-Supervisor");
    expect(throttle.recordFailure("10.0.0.1", "  test-SUPERVISOR ")).toBe(60);
    expect(throttle.check("10.0.0.1", "test-supervisor")).toBe(60);
  });
});

describe("per-IP spraying protection", () => {
  it("one person's repeated failures (one login ID) never flag the network", () => {
    const { throttle, clock } = setup();
    for (let round = 0; round < 6; round++) {
      fail(throttle, 5, "10.0.0.1", "test-supervisor");
      clock.advance(60_000);
    }
    expect(throttle.check("10.0.0.1", "test-administrator")).toBe(0);
    expect(throttle.check("10.0.0.1", "never-seen-before")).toBe(0);
  });

  it("failures for 10 different login IDs from one IP flag it for 15 minutes for login IDs without a recent success", () => {
    const { throttle, clock } = setup();
    for (let i = 0; i < 9; i++) throttle.recordFailure("9.9.9.9", `user-${i}`);
    expect(throttle.check("9.9.9.9", "fresh")).toBe(0);
    expect(throttle.recordFailure("9.9.9.9", "user-9")).toBe(900);
    expect(throttle.check("9.9.9.9", "anything-else")).toBe(900);
    expect(throttle.check("8.8.8.8", "anything-else")).toBe(0); // other networks unaffected
    clock.advance(15 * 60_000);
    expect(throttle.check("9.9.9.9", "anything-else")).toBe(0);
  });

  it("while the IP is flagged, users who signed in successfully from it in the last 24 hours keep working", () => {
    const { throttle, clock } = setup();
    throttle.recordSuccess("9.9.9.9", "test-administrator");
    clock.advance(60 * 60_000);
    for (let i = 0; i < 10; i++) throttle.recordFailure("9.9.9.9", `spray-${i}`);
    expect(throttle.check("9.9.9.9", "spray-new")).toBeGreaterThan(60);
    expect(throttle.check("9.9.9.9", "test-administrator")).toBe(0);
    expect(throttle.check("9.9.9.9", "TEST-Administrator")).toBe(0);
  });

  it("a known user's own five failures still lock that user (trust does not bypass the per-identity rule)", () => {
    const { throttle } = setup();
    throttle.recordSuccess("9.9.9.9", "test-administrator");
    expect(fail(throttle, 5, "9.9.9.9", "test-administrator").at(-1)).toBe(60);
  });

  it("failures older than the window do not count towards spraying", () => {
    const { throttle, clock } = setup();
    for (let i = 0; i < 9; i++) throttle.recordFailure("9.9.9.9", `old-${i}`);
    clock.advance(15 * 60_000 + 1);
    throttle.recordFailure("9.9.9.9", "new-1");
    expect(throttle.check("9.9.9.9", "fresh")).toBe(0);
  });
});

describe("memory is bounded", () => {
  it("drops the oldest entries beyond maxKeys", () => {
    const { throttle } = setup({ maxKeys: 50 });
    for (let i = 0; i < 500; i++) throttle.recordFailure(`10.0.0.${i % 250}`, `user-${i}`);
    expect((throttle as unknown as { pairs: Map<string, unknown> }).pairs.size).toBeLessThanOrEqual(50);
  });
});

describe("the 429 answer", () => {
  it("carries a plain-language message and the seconds to wait", () => {
    const e = tooManyAttempts(60);
    expect(e.status).toBe(429);
    expect(e.retryAfterSeconds).toBe(60);
    expect(e.message).toBe("Too many unsuccessful sign-in attempts. Please wait 60 seconds before trying again.");
  });
  it("formats waits", () => {
    expect(formatWait(1)).toBe("1 second");
    expect(formatWait(60)).toBe("60 seconds");
    expect(formatWait(900)).toBe("15 minutes");
  });
});
