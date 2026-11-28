// Authentication hardening regression tests (Phase 4A): route-level authentication coverage
// and sign-in behaviour. planner_test only.
import request from "supertest";
import { afterAll, beforeAll, beforeEach, describe, expect, it } from "vitest";
import { createApp } from "../app.js";
import { cleanTestData, seedTestData, setupTestDatabase, testPrisma, type TestSeed } from "../test-setup.js";

const app = createApp();
let seed: TestSeed;

beforeAll(async () => {
  await setupTestDatabase();
});
beforeEach(async () => {
  await cleanTestData();
  seed = await seedTestData();
});
afterAll(async () => {
  await testPrisma.$disconnect();
});

describe("every API route requires a session except the documented public ones", () => {
  type Layer = { route?: { path: string; methods: Record<string, boolean> }; handle?: { stack?: Layer[] } };
  const PUBLIC = new Set([
    "GET /",
    "GET /health",
    "GET /health/live",
    "GET /health/ready",
    "GET /metrics", // token-protected; 404 without METRICS_TOKEN
    "GET /auth/options",
    "POST /auth/login",
    "POST /auth/logout",
    "POST /auth/register", // 404 unless ALLOW_SELF_REGISTRATION=true
    "POST /auth/forgot-password",
    "POST /auth/verify-otp",
    "POST /auth/reset-password",
  ]);

  it("answers 401 without a session on every other route", async () => {
    const routes: { method: string; path: string }[] = [];
    const walk = (stack: Layer[]) => {
      for (const l of stack) {
        if (l.route) for (const m of Object.keys(l.route.methods)) routes.push({ method: m.toUpperCase(), path: l.route.path });
        else if (l.handle?.stack) walk(l.handle.stack);
      }
    };
    walk((app as unknown as { router: { stack: Layer[] } }).router.stack);
    expect(routes.length).toBeGreaterThan(70);
    const open: string[] = [];
    for (const r of routes) {
      const key = `${r.method} ${r.path}`;
      if (PUBLIC.has(key)) continue;
      const url = "/api" + r.path.replace(/:\w+/g, "1");
      const res = await (request(app) as unknown as Record<string, (u: string) => request.Test>)[r.method.toLowerCase()](url).send({});
      if (res.status !== 401) open.push(`${key} -> ${res.status}`);
    }
    expect(open).toEqual([]);
  });
});

// Password recovery (email code: enumeration, hashing, expiry, single use, attempt limits, session revocation) is
// covered in password-recovery.test.ts, with a mocked mail transport.

describe("sign-in", () => {
  it("gives the same answer for an unknown login and a wrong password", async () => {
    const unknown = await request(app).post("/api/auth/login").send({ loginIdentifier: "no-such-user", password: "Whatever1" });
    const wrong = await request(app).post("/api/auth/login").send({ loginIdentifier: "test-supervisor", password: "Whatever1" });
    expect(unknown.status).toBe(401);
    expect(wrong.status).toBe(401);
    expect(unknown.body).toEqual(wrong.body);
  });

  it("sets an HttpOnly, SameSite=Lax session cookie and never returns the password hash", async () => {
    const res = await request(app).post("/api/auth/login").send({ loginIdentifier: "test-supervisor", password: "TestPass1" });
    expect(res.status).toBe(200);
    const cookie = String(res.headers["set-cookie"]);
    expect(cookie).toMatch(/jrp_session=/);
    expect(cookie).toMatch(/HttpOnly/i);
    expect(cookie).toMatch(/SameSite=Lax/i);
    expect(JSON.stringify(res.body)).not.toMatch(/passwordHash|\$2[aby]\$/);
  });

  it("a deactivated account cannot use an existing session", async () => {
    await testPrisma.appUser.update({ where: { userId: seed.viewer.userId }, data: { accountStatus: "inactive" } });
    expect((await request(app).get("/api/auth/me").set("Cookie", `jrp_session=${seed.viewerToken}`)).status).toBe(401);
  });
});
