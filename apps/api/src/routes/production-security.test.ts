// Phase 4A production security: response headers, public registration policy, health/readiness, metrics protection,
// request ids, error-message hygiene, proxy-header spoofing and privilege escalation. Runs only against planner_test.
import express from "express";
import request from "supertest";
import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, it } from "vitest";
import { createApp } from "../app.js";
import { errorHandler } from "../middleware/errors.js";
import { requestContext } from "../middleware/request-context.js";
import { cleanTestData, seedTestData, setupTestDatabase, testPrisma, type TestSeed } from "../test-setup.js";
import { createHealthRouter } from "./health.js";

const app = createApp();
let seed: TestSeed;

beforeAll(async () => {
  await setupTestDatabase();
});
beforeEach(async () => {
  delete process.env.ALLOW_SELF_REGISTRATION;
  await cleanTestData();
  seed = await seedTestData();
});
afterEach(() => {
  delete process.env.ALLOW_SELF_REGISTRATION;
});
afterAll(async () => {
  await testPrisma.$disconnect();
});

const cookie = (token: string) => `jrp_session=${token}`;

describe("security headers on every API response", () => {
  it.each([
    ["a public route", (r: request.Agent) => r.get("/api/health")],
    ["an unknown route (404)", (r: request.Agent) => r.get("/api/does-not-exist")],
    ["a refused request (401)", (r: request.Agent) => r.get("/api/users")],
    ["a validation error (400)", (r: request.Agent) => r.post("/api/auth/login").send({})],
  ])("are set on %s", async (_name, call) => {
    const res = await call(request.agent(app));
    expect(res.headers["content-security-policy"]).toBe("default-src 'none'; frame-ancestors 'none'; base-uri 'none'; form-action 'none'");
    expect(res.headers["x-content-type-options"]).toBe("nosniff");
    expect(res.headers["x-frame-options"]).toBe("DENY");
    expect(res.headers["referrer-policy"]).toBe("no-referrer");
    expect(res.headers["cache-control"]).toBe("no-store");
    expect(res.headers["permissions-policy"]).toMatch(/camera=\(\)/);
    expect(res.headers["cross-origin-opener-policy"]).toBe("same-origin");
    expect(res.headers["x-powered-by"]).toBeUndefined();
    // HSTS only in production (over HTTPS); tests run with NODE_ENV=test.
    expect(res.headers["strict-transport-security"]).toBeUndefined();
  });

  it("does not let another site read authenticated responses (CORS allows only the configured web origin)", async () => {
    const res = await request(app).get("/api/auth/me").set("Origin", "https://evil.example").set("Cookie", cookie(seed.adminToken));
    // The allowed origin is fixed, so the browser refuses to expose the response to any other site.
    expect(res.headers["access-control-allow-origin"]).toBe("http://localhost:5173");
    expect(res.headers["access-control-allow-origin"]).not.toBe("https://evil.example");
    const ok = await request(app).get("/api/auth/me").set("Origin", "http://localhost:5173").set("Cookie", cookie(seed.adminToken));
    expect(ok.headers["access-control-allow-origin"]).toBe("http://localhost:5173");
    expect(ok.headers["access-control-allow-credentials"]).toBe("true");
  });
});

describe("public self-registration is disabled by default", () => {
  const body = () => ({ employeeId: seed.employee1.employeeId, fullName: "Alice Test", loginIdentifier: "alice.self", password: "Str0ngPass!2026" });

  it("refuses unauthenticated registration and creates no account", async () => {
    const before = await testPrisma.appUser.count();
    const res = await request(app).post("/api/auth/register").send(body());
    expect(res.status).toBe(404);
    expect(await testPrisma.appUser.count()).toBe(before);
    expect(await testPrisma.appUser.findUnique({ where: { loginIdentifier: "alice.self" } })).toBeNull();
    expect((await request(app).get("/api/auth/options")).body).toEqual({ selfRegistration: false, passwordRecoveryByEmail: expect.any(Boolean) });
  });

  it("is refused even with a valid session or other casing tricks", async () => {
    expect((await request(app).post("/api/auth/register").set("Cookie", cookie(seed.adminToken)).send(body())).status).toBe(404);
    expect((await request(app).post("/api/AUTH/REGISTER").send(body())).status).toBe(404);
    expect(await testPrisma.appUser.findUnique({ where: { loginIdentifier: "alice.self" } })).toBeNull();
  });

  it("works only when explicitly enabled, and then creates an Employee account only", async () => {
    process.env.ALLOW_SELF_REGISTRATION = "true";
    expect((await request(app).get("/api/auth/options")).body).toEqual({ selfRegistration: true, passwordRecoveryByEmail: expect.any(Boolean) });
    const res = await request(app).post("/api/auth/register").send({ ...body(), roleId: seed.adminRole.roleId });
    expect(res.status).toBe(201);
    const created = await testPrisma.appUser.findUniqueOrThrow({ where: { loginIdentifier: "alice.self" }, include: { role: true } });
    expect(created.role.roleName).toBe("Employee"); // a roleId in the body is ignored
  });

  it("administrator account creation still requires users.manage", async () => {
    const input = { loginIdentifier: "new.user", password: "Str0ngPass!2026", roleId: seed.employeeRole.roleId };
    expect((await request(app).post("/api/users").send(input)).status).toBe(401);
    expect((await request(app).post("/api/users").set("Cookie", cookie(seed.viewerToken)).send(input)).status).toBe(403);
  });
});

describe("privilege escalation", () => {
  it("a user cannot change their own role or grant permissions without roles.manage", async () => {
    const put = await request(app).put(`/api/roles/${seed.viewerRole.roleId}/permissions`).set("Cookie", cookie(seed.viewerToken)).send({ permissions: ["users.manage", "roles.manage"] });
    expect(put.status).toBe(403);
    const patch = await request(app).patch(`/api/users/${seed.viewer.userId}`).set("Cookie", cookie(seed.viewerToken)).send({ roleId: seed.adminRole.roleId });
    expect([401, 403, 404]).toContain(patch.status);
    const me = await testPrisma.appUser.findUniqueOrThrow({ where: { userId: seed.viewer.userId } });
    expect(me.roleId).toBe(seed.viewerRole.roleId);
  });

  it("a forged or expired session is rejected", async () => {
    const forged = seed.adminToken.slice(0, -4) + "AAAA";
    expect((await request(app).get("/api/auth/me").set("Cookie", cookie(forged))).status).toBe(401);
    const noneAlg = Buffer.from(JSON.stringify({ alg: "none", typ: "JWT" })).toString("base64url") + "." + Buffer.from(JSON.stringify({ sub: String(seed.admin.userId), sv: 0 })).toString("base64url") + ".";
    expect((await request(app).get("/api/auth/me").set("Cookie", cookie(noneAlg))).status).toBe(401);
  });
});

describe("rate limiting cannot be bypassed with forwarding headers", () => {
  it("keeps counting sign-in attempts when X-Forwarded-For changes (no proxy trusted by default)", async () => {
    const statuses: number[] = [];
    for (let i = 0; i < 12; i++)
      statuses.push((await request(app).post("/api/auth/login").set("X-Forwarded-For", `203.0.113.${i}`).send({ loginIdentifier: "nobody", password: "wrong-password" })).status);
    // The limit is 10 per window for the whole file (earlier tests also sign in), so it must be reached within 12
    // attempts although every attempt claims a different client address.
    expect(statuses.every((s) => s === 401 || s === 429)).toBe(true);
    expect(statuses.at(-1)).toBe(429);
    expect(statuses.filter((s) => s === 401).length).toBeLessThanOrEqual(10);
  });
});

describe("liveness, readiness and metrics", () => {
  const mini = (opts: Parameters<typeof createHealthRouter>[0]) => {
    const a = express();
    a.use(requestContext);
    a.use("/api", createHealthRouter(opts));
    return a;
  };

  it("liveness answers without touching the database; readiness checks PostgreSQL", async () => {
    expect((await request(app).get("/api/health/live")).body).toEqual({ status: "ok" });
    expect((await request(app).get("/api/health")).body).toEqual({ status: "ok" });
    const ready = await request(app).get("/api/health/ready");
    expect(ready.status).toBe(200);
    expect(ready.body).toEqual({ status: "ready" });
  });

  it("readiness returns 503 without details when the database fails or is too slow", async () => {
    const failing = await request(mini({ check: () => Promise.reject(new Error("connect ECONNREFUSED 10.0.0.5:5432 password authentication failed")) })).get("/api/health/ready");
    expect(failing.status).toBe(503);
    expect(failing.body).toEqual({ status: "unavailable" });
    expect(JSON.stringify(failing.body)).not.toMatch(/5432|ECONN|password/);
    const slow = await request(mini({ check: () => new Promise((r) => setTimeout(r, 500)), timeoutMs: 50 })).get("/api/health/ready");
    expect(slow.status).toBe(503);
  });

  it("metrics do not exist without a token, and need the exact bearer token when configured", async () => {
    expect((await request(app).get("/api/metrics")).status).toBe(404);
    const token = "m3tr1cs-token-for-tests-only-0123456789";
    const m = mini({ metricsToken: token });
    expect((await request(m).get("/api/metrics")).status).toBe(401);
    expect((await request(m).get("/api/metrics").set("Authorization", "Bearer wrong-token-wrong-token-wrong")).status).toBe(401);
    const ok = await request(m).get("/api/metrics").set("Authorization", `Bearer ${token}`);
    expect(ok.status).toBe(200);
    expect(ok.body).toHaveProperty("requests.total");
    expect(ok.body).toHaveProperty("authFailures");
    expect(JSON.stringify(ok.body)).not.toMatch(/password|loginIdentifier|employee/i);
  });
});

describe("request ids and error hygiene", () => {
  it("returns a request id, keeps a well-formed incoming one and replaces an unsafe one", async () => {
    const a = await request(app).get("/api/health");
    expect(a.headers["x-request-id"]).toMatch(/^[0-9a-f-]{36}$/);
    expect((await request(app).get("/api/health").set("X-Request-Id", "edge-req-12345678")).headers["x-request-id"]).toBe("edge-req-12345678");
    const injected = await request(app).get("/api/health").set("X-Request-Id", 'bad"id {injected} <script>');
    expect(injected.headers["x-request-id"]).not.toContain("injected");
  });

  it("an unexpected error returns a generic message and the request id, never the stack or internals", async () => {
    const a = express();
    a.use(requestContext);
    a.get("/boom", () => {
      throw new Error("relation \"app_user\" does not exist at postgresql://user:pw@db/jrp");
    });
    a.use(errorHandler);
    const res = await request(a).get("/boom");
    expect(res.status).toBe(500);
    expect(res.body.error).toBe("Something went wrong on the server.");
    expect(res.body.requestId).toBe(res.headers["x-request-id"]);
    expect(JSON.stringify(res.body)).not.toMatch(/app_user|postgresql|stack|at /);
  });

  it("validation errors describe fields but never echo submitted secrets", async () => {
    const res = await request(app).post("/api/auth/reset-password").send({ resetToken: "short", newPassword: "My-Secret-Value" });
    expect(res.status).toBe(400);
    expect(JSON.stringify(res.body)).not.toContain("My-Secret-Value");
  });
});

describe("per-user API rate limit", () => {
  it("limits each signed-in user separately, does not count health checks, and answers 429 with Retry-After", async () => {
    const limited = createApp({ apiRateLimitPerMinute: 5 });
    const as = (token: string) => request(limited).get("/api/auth/me").set("Cookie", cookie(token));
    for (let i = 0; i < 10; i++) expect((await request(limited).get("/api/health/live")).status).toBe(200);
    const statuses: number[] = [];
    for (let i = 0; i < 7; i++) statuses.push((await as(seed.viewerToken)).status);
    expect(statuses).toEqual([200, 200, 200, 200, 200, 429, 429]);
    const blocked = await as(seed.viewerToken);
    expect(blocked.headers["retry-after"]).toMatch(/^\d+$/);
    expect(blocked.body.error).toMatch(/Too many requests/);
    expect((await as(seed.adminToken)).status).toBe(200); // another user has their own budget
  });
});
