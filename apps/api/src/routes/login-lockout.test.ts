// Five-failure sign-in lockout through the real HTTP route (Supertest). planner_test only (see test-setup.ts).
// The clock is moved with fake Date so the 60-second cooldown can be checked without waiting; timers stay real.
import request from "supertest";
import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, it, vi } from "vitest";
import { createApp } from "../app.js";
import { loginThrottle } from "../middleware/login-throttle.js";
import { cleanTestData, seedTestData, setupTestDatabase, testPrisma } from "../test-setup.js";

const app = createApp();

beforeAll(async () => {
  await setupTestDatabase();
});
beforeEach(async () => {
  await cleanTestData();
  await seedTestData();
  loginThrottle.reset();
});
afterEach(() => {
  vi.useRealTimers();
  loginThrottle.reset();
});
afterAll(async () => {
  await cleanTestData();
  await testPrisma.$disconnect();
});

const login = (id: string, password: string) => request(app).post("/api/auth/login").send({ loginIdentifier: id, password });
const bad = (id: string) => login(id, "Wrong-Passw0rd");

describe("five consecutive failures", () => {
  it("answers 401 for failures 1 to 4 and 429 with the full cooldown on the fifth", async () => {
    for (let i = 1; i <= 4; i++) {
      const r = await bad("test-supervisor");
      expect(r.status, `failure ${i}`).toBe(401);
      expect(r.body).toEqual({ error: "Invalid login ID or password." });
    }
    const fifth = await bad("test-supervisor");
    expect(fifth.status).toBe(429);
    expect(fifth.body.error).toBe("Too many unsuccessful sign-in attempts. Please wait 60 seconds before trying again.");
    expect(fifth.body.retryAfterSeconds).toBe(60);
    expect(fifth.headers["retry-after"]).toBe("60");
  });

  it("refuses every request during the cooldown, even with the correct password, and reports the remaining time", async () => {
    vi.useFakeTimers({ toFake: ["Date"] });
    for (let i = 0; i < 5; i++) await bad("test-supervisor");
    vi.advanceTimersByTime(20_000);
    const during = await login("test-supervisor", "TestPass1");
    expect(during.status).toBe(429);
    expect(during.body.retryAfterSeconds).toBe(40);
    expect(during.headers["retry-after"]).toBe("40");
    expect(during.headers["set-cookie"]).toBeUndefined();
    // Hammering does not extend or shorten the wait.
    for (let i = 0; i < 10; i++) expect((await bad("test-supervisor")).status).toBe(429);
    expect((await bad("test-supervisor")).body.retryAfterSeconds).toBe(40);
  });

  it("allows signing in again after 60 seconds, and the correct password then works", async () => {
    vi.useFakeTimers({ toFake: ["Date"] });
    for (let i = 0; i < 5; i++) await bad("test-supervisor");
    vi.advanceTimersByTime(59_000);
    expect((await login("test-supervisor", "TestPass1")).status).toBe(429);
    vi.advanceTimersByTime(1_000);
    const ok = await login("test-supervisor", "TestPass1");
    expect(ok.status).toBe(200);
    expect(String(ok.headers["set-cookie"])).toMatch(/jrp_session=/);
  });

  it("starts a new count after the cooldown (the next failure is failure 1, not 6)", async () => {
    vi.useFakeTimers({ toFake: ["Date"] });
    for (let i = 0; i < 5; i++) await bad("test-supervisor");
    vi.advanceTimersByTime(60_000);
    expect((await bad("test-supervisor")).status).toBe(401);
  });

  it("a successful sign-in resets the failure counter", async () => {
    for (let i = 0; i < 4; i++) expect((await bad("test-supervisor")).status).toBe(401);
    expect((await login("test-supervisor", "TestPass1")).status).toBe(200);
    for (let i = 0; i < 4; i++) expect((await bad("test-supervisor")).status).toBe(401); // would have been blocked without the reset
  });
});

describe("no account enumeration, no lock-out of other people", () => {
  it("unknown login IDs and wrong passwords get identical responses at every step", async () => {
    for (let i = 1; i <= 5; i++) {
      const unknown = await bad("no-such-user");
      const wrong = await bad("test-employee");
      expect(unknown.status).toBe(wrong.status);
      expect(unknown.body).toEqual(wrong.body);
    }
  });

  it("the cooldown for one login ID does not block another login ID from the same client", async () => {
    for (let i = 0; i < 5; i++) await bad("test-employee");
    expect((await bad("test-employee")).status).toBe(429);
    expect((await login("test-supervisor", "TestPass1")).status).toBe(200);
  });

  it("is not bypassed by changing X-Forwarded-For (no proxy is trusted by default)", async () => {
    const statuses: number[] = [];
    for (let i = 0; i < 6; i++) statuses.push((await request(app).post("/api/auth/login").set("X-Forwarded-For", `198.51.100.${i}`).send({ loginIdentifier: "test-employee", password: "Wrong-Passw0rd" })).status);
    expect(statuses).toEqual([401, 401, 401, 401, 429, 429]);
  });

  it("the login ID is matched the way the route reads it (case and spaces do not give a fresh allowance)", async () => {
    for (let i = 0; i < 4; i++) await bad("test-employee");
    const fifth = await login("  TEST-Employee ", "Wrong-Passw0rd");
    expect(fifth.status).toBe(429);
  });

  it("a malformed request is a 400 and is not counted", async () => {
    for (let i = 0; i < 6; i++) expect((await request(app).post("/api/auth/login").send({})).status).toBe(400);
    expect((await bad("test-employee")).status).toBe(401);
  });
});

describe("each login identity is locked independently", () => {
  it("a locked Supervisor does not block the Administrator or the Employee, and stays locked", async () => {
    for (let i = 0; i < 5; i++) await bad("test-supervisor");
    expect((await login("test-supervisor", "TestPass1")).status).toBe(429);
    expect((await login("test-admin", "TestPass1")).status).toBe(200);
    expect((await login("test-employee", "TestPass1")).status).toBe(200);
    expect((await login("test-supervisor", "TestPass1")).status).toBe(429); // their sign-ins did not clear it
  });

  it("several identities locked at once each keep their own cooldown", async () => {
    vi.useFakeTimers({ toFake: ["Date"] });
    for (let i = 0; i < 5; i++) await bad("test-supervisor");
    vi.advanceTimersByTime(30_000);
    for (let i = 0; i < 5; i++) await bad("test-employee");
    expect((await bad("test-supervisor")).body.retryAfterSeconds).toBe(30);
    expect((await bad("test-employee")).body.retryAfterSeconds).toBe(60);
    expect((await login("test-admin", "TestPass1")).status).toBe(200);
    vi.advanceTimersByTime(30_000);
    expect((await login("test-supervisor", "TestPass1")).status).toBe(200);
    expect((await login("test-employee", "TestPass1")).status).toBe(429);
  });

  it("one person failing over and over (30 times across several cooldowns) never blocks anyone else", async () => {
    vi.useFakeTimers({ toFake: ["Date"] });
    for (let round = 0; round < 6; round++) {
      for (let i = 0; i < 5; i++) await bad("test-supervisor");
      vi.advanceTimersByTime(60_000);
    }
    expect((await login("test-admin", "TestPass1")).status).toBe(200);
    expect((await login("test-employee", "TestPass1")).status).toBe(200);
    expect((await login("test-supervisor", "TestPass1")).status).toBe(200);
  });
});

describe("password spraying from one client (many different login IDs)", () => {
  it("ten distinct failing IDs block new IDs from that client for 15 minutes", async () => {
    vi.useFakeTimers({ toFake: ["Date"] });
    for (let i = 1; i <= 9; i++) expect((await bad(`ghost-${i}`)).status).toBe(401);
    const tenth = await bad("ghost-10");
    expect(tenth.status).toBe(429);
    expect(tenth.body.retryAfterSeconds).toBe(900);
    expect(tenth.body.error).toBe("Too many unsuccessful sign-in attempts. Please wait 15 minutes before trying again.");
    expect((await bad("ghost-11")).status).toBe(429);
    vi.advanceTimersByTime(15 * 60_000);
    expect((await bad("ghost-11")).status).toBe(401);
  });

  it("a person who already signed in successfully from that client keeps working during the block", async () => {
    expect((await login("test-admin", "TestPass1")).status).toBe(200);
    for (let i = 1; i <= 10; i++) await bad(`ghost-${i}`);
    expect((await login("test-admin", "TestPass1")).status).toBe(200);
    // Trust does not lift the per-identity rule.
    for (let i = 0; i < 5; i++) await bad("test-admin");
    expect((await login("test-admin", "TestPass1")).status).toBe(429);
  });

  it("unknown and existing IDs are treated the same while the client is blocked (no enumeration)", async () => {
    for (let i = 1; i <= 10; i++) await bad(`ghost-${i}`);
    const unknown = await bad("ghost-99");
    const existing = await bad("test-employee");
    expect(unknown.status).toBe(429);
    expect(existing.status).toBe(429);
    expect(unknown.body).toEqual(existing.body);
  });
});

describe("all three roles still authenticate", () => {
  it.each([
    ["test-admin", "Administrator"],
    ["test-supervisor", "Supervisor"],
    ["test-employee", "Employee"],
  ])("%s signs in as %s with an HttpOnly cookie and a database-backed session", async (id, role) => {
    const res = await login(id, "TestPass1");
    expect(res.status).toBe(200);
    expect(res.body.role).toBe(role);
    const cookie = String(res.headers["set-cookie"]);
    expect(cookie).toMatch(/HttpOnly/i);
    expect(cookie).toMatch(/SameSite=Lax/i);
    expect(JSON.stringify(res.body)).not.toMatch(/passwordHash|\$2[aby]\$/);
    expect((await request(app).get("/api/auth/me").set("Cookie", cookie.split(";")[0])).status).toBe(200);
  });
});
