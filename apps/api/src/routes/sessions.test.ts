// Persistent per-device sessions (migration 0012_user_session). planner_test only.
//
// The "database mode" suite needs the user_session table. Until migration 0012 is approved and applied to planner_test
// it is SKIPPED (reported as skipped, not passed); the legacy-mode checks below run either way.
import jwt from "jsonwebtoken";
import request from "supertest";
import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, it, vi } from "vitest";
import { createApp } from "../app.js";
import { config } from "../config.js";
import { bootstrapAdministrator } from "../lib/bootstrap-admin.js";
import { detectSessionStore, hashSessionSecret, sessionStore, sessionStoreMode } from "../lib/session-store.js";
import { signSession } from "../lib/session.js";
import { cleanTestData, issueTestToken, seedTestData, setupTestDatabase, testPrisma, type TestSeed } from "../test-setup.js";
import { finalizedPlan, PERIOD, seedWorkflow } from "../test-workflow-fixture.js";

await setupTestDatabase();
const MODE = await sessionStoreMode();
const app = createApp();
let seed: TestSeed;

beforeAll(async () => {
  await setupTestDatabase();
});
beforeEach(async () => {
  await cleanTestData();
  seed = await seedTestData();
});
afterEach(() => {
  vi.restoreAllMocks();
});
afterAll(async () => {
  await testPrisma.$disconnect();
});

const PASSWORD = "TestPass1";
const cookieOf = (res: request.Response) => String(res.headers["set-cookie"]).split(";")[0];
const sidOf = (cookie: string) => (jwt.decode(cookie.replace(/^jrp_session=/, "")) as { sid?: string }).sid;
const login = (loginIdentifier = "test-supervisor", password = PASSWORD) => request(app).post("/api/auth/login").send({ loginIdentifier, password });
/** Another signed-in device of the Supervisor, created directly (sign-in itself is rate-limited to 10 per 15 minutes). */
const device = async (u = seed.viewer) => `jrp_session=${await issueTestToken(u.userId, (await testPrisma.appUser.findUniqueOrThrow({ where: { userId: u.userId } })).sessionVersion)}`;
const me = (cookie: string) => request(app).get("/api/auth/me").set("Cookie", cookie);
const sessionRows = (userId: number) => testPrisma.$queryRaw<{ session_hash: string; revoked_at: Date | null; expires_at: Date }[]>`SELECT session_hash, revoked_at, expires_at FROM user_session WHERE user_id = ${userId}`;

describe("session store mode", () => {
  it.skipIf(process.env.REQUIRE_SESSION_TESTS !== "true")("REQUIRE_SESSION_TESTS=true: the database-mode session tests must run, not be skipped", () => {
    expect(MODE).toBe("database");
  });

  it(`is detected (${MODE}); production refuses to run without the table`, async () => {
    expect(["database", "legacy"]).toContain(MODE);
    if (MODE === "legacy") await expect(detectSessionStore(true)).rejects.toThrow(/user_session table is missing/);
    else await expect(detectSessionStore(true)).resolves.toBe("database");
  });
});

describe.skipIf(MODE !== "database")("persistent sessions (needs migration 0012 on planner_test)", () => {
  it("login creates a session row holding only a hash; the JWT carries the secret and authenticates", async () => {
    const res = await login();
    expect(res.status).toBe(200);
    const cookie = cookieOf(res);
    const sid = sidOf(cookie)!;
    expect(sid).toMatch(/^[A-Za-z0-9_-]{43}$/);
    const rows = await sessionRows(seed.viewer.userId);
    expect(rows.map((r) => r.session_hash)).toContain(hashSessionSecret(sid));
    expect(JSON.stringify(rows)).not.toContain(sid);
    expect((await me(cookie)).status).toBe(200);
  });

  it("logout revokes this device only; the revoked token is refused; another device stays signed in", async () => {
    const a = await device();
    const b = await device();
    expect((await request(app).post("/api/auth/logout").set("Cookie", a)).status).toBe(204);
    expect((await me(a)).status).toBe(401);
    expect((await me(b)).status).toBe(200);
  });

  it("repeated and concurrent logout are safe, and no request succeeds after revocation", async () => {
    const a = await device();
    const [l1, l2] = await Promise.all([request(app).post("/api/auth/logout").set("Cookie", a), request(app).post("/api/auth/logout").set("Cookie", a)]);
    expect([l1.status, l2.status]).toEqual([204, 204]);
    expect((await request(app).post("/api/auth/logout").set("Cookie", a)).status).toBe(204);
    expect((await me(a)).status).toBe(401);
  });

  it("reports a failed revocation (503) instead of claiming success, and the session is then still listed as live", async () => {
    const a = await device();
    vi.spyOn(sessionStore, "revoke").mockRejectedValueOnce(new Error("connection lost"));
    const res = await request(app).post("/api/auth/logout").set("Cookie", a);
    expect(res.status).toBe(503);
    expect(String(res.headers["set-cookie"])).toMatch(/jrp_session=;/); // the browser cookie is cleared anyway
    expect((await me(a)).status).toBe(200); // honest: the server-side session was not ended
  });

  it("expired, missing, forged and legacy session identifiers are refused", async () => {
    const a = await device();
    await testPrisma.$executeRaw`UPDATE user_session SET expires_at = ${new Date(Date.now() - 1000)} WHERE session_hash = ${hashSessionSecret(sidOf(a)!)}`;
    expect((await me(a)).status).toBe(401);
    const v = seed.viewer;
    expect((await me(`jrp_session=${signSession(v.userId, v.sessionVersion)}`)).status).toBe(401); // legacy: no sid
    expect((await me(`jrp_session=${signSession(v.userId, v.sessionVersion, "A".repeat(43))}`)).status).toBe(401); // unknown sid
    // A valid sid of another user cannot be reused under a different user id.
    const other = sidOf(await device(seed.admin))!;
    expect((await me(`jrp_session=${signSession(v.userId, v.sessionVersion, other)}`)).status).toBe(401);
    // A token signed with another key is refused before any session lookup.
    const forged = jwt.sign({ sv: v.sessionVersion, sid: other }, "x".repeat(40), { subject: String(v.userId), algorithm: "HS256" });
    expect((await me(`jrp_session=${forged}`)).status).toBe(401);
  });

  it("a new sign-in in the same browser ends the previous session (no fixation, no orphan)", async () => {
    const first = cookieOf(await login());
    const second = await request(app).post("/api/auth/login").set("Cookie", first).send({ loginIdentifier: "test-supervisor", password: PASSWORD });
    expect(second.status).toBe(200);
    expect(sidOf(cookieOf(second))).not.toBe(sidOf(first));
    expect((await me(first)).status).toBe(401);
  });

  it("password change ends every other session and gives this device a new one", async () => {
    const a = await device();
    const b = await device();
    const changed = await request(app).post("/api/account/password").set("Cookie", a).send({ currentPassword: PASSWORD, newPassword: "N3w-Passw0rd-2026" });
    expect(changed.status).toBe(200);
    const fresh = cookieOf(changed);
    expect((await me(a)).status).toBe(401);
    expect((await me(b)).status).toBe(401);
    expect((await me(fresh)).status).toBe(200);
    expect((await sessionRows(seed.viewer.userId)).filter((r) => r.revoked_at === null)).toHaveLength(1);
  });

  it("administrator password reset and deactivation end every session of that account", async () => {
    const s = await device();
    const admin = await device(seed.admin);
    await testPrisma.permission.createMany({ data: [{ permissionKey: "users.manage", category: "A", description: "u", sortOrder: 9 }], skipDuplicates: true });
    await testPrisma.rolePermission.create({ data: { roleId: seed.adminRole.roleId, permissionKey: "users.manage" } });
    expect((await request(app).post(`/api/users/${seed.viewer.userId}/password`).set("Cookie", admin).send({ newPassword: "Temp-Passw0rd-2026" })).status).toBe(200);
    expect((await me(s)).status).toBe(401);
    expect((await sessionRows(seed.viewer.userId)).every((r) => r.revoked_at !== null)).toBe(true);
    const again = await device();
    expect((await request(app).patch(`/api/users/${seed.viewer.userId}/status`).set("Cookie", admin).send({ isActive: false })).status).toBe(200);
    expect((await me(again)).status).toBe(401);
  });

  it("password reset with an emailed code ends every session", async () => {
    const s = await device();
    const { otpHash } = await import("../lib/otp.js");
    const email = "supervisor@example.test";
    await testPrisma.appUser.update({ where: { userId: seed.viewer.userId }, data: { email } });
    const expiresAt = new Date(Date.now() + 5 * 60_000);
    await testPrisma.passwordResetToken.create({ data: { userId: seed.viewer.userId, tokenHash: otpHash(seed.viewer.userId, expiresAt, "123456"), expiresAt } });
    const verified = await request(app).post("/api/auth/verify-otp").send({ loginIdentifier: "test-supervisor", email, code: "123456" });
    expect(verified.status).toBe(200);
    expect((await request(app).post("/api/auth/reset-password").send({ resetToken: verified.body.resetToken, newPassword: "N3w-Passw0rd-2026" })).status).toBe(200);
    expect((await me(s)).status).toBe(401);
    expect((await sessionRows(seed.viewer.userId)).every((r) => r.revoked_at !== null)).toBe(true);
  });

  it("a failed session insert fails the sign-in without setting a cookie", async () => {
    vi.spyOn(sessionStore, "create").mockRejectedValueOnce(new Error("insert failed"));
    const res = await login();
    expect(res.status).toBe(500);
    expect(res.headers["set-cookie"]).toBeUndefined();
  });

  it("purge removes only rows expired or revoked more than a day ago, in bounded batches, idempotently", async () => {
    const live = sidOf(await device())!;
    const day = 24 * 60 * 60 * 1000;
    const old = new Date(Date.now() - 2 * day);
    await testPrisma.$executeRaw`INSERT INTO user_session (session_hash, user_id, created_at, expires_at) VALUES (${"a".repeat(64)}, ${seed.viewer.userId}, ${old}, ${old})`;
    await testPrisma.$executeRaw`INSERT INTO user_session (session_hash, user_id, created_at, expires_at, revoked_at) VALUES (${"b".repeat(64)}, ${seed.viewer.userId}, ${old}, ${new Date(Date.now() + day)}, ${old})`;
    await testPrisma.$executeRaw`INSERT INTO user_session (session_hash, user_id, created_at, expires_at, revoked_at) VALUES (${"c".repeat(64)}, ${seed.viewer.userId}, ${new Date()}, ${new Date(Date.now() + day)}, ${new Date()})`;
    expect(await sessionStore.purge()).toBe(2);
    expect(await sessionStore.purge()).toBe(0);
    const left = (await sessionRows(seed.viewer.userId)).map((r) => r.session_hash);
    expect(left).toContain(hashSessionSecret(live));
    expect(left).toContain("c".repeat(64)); // revoked recently: kept for diagnostics until a day has passed
  });

  it("roles and employee isolation are unchanged with session tokens", async () => {
    const ids = await seedWorkflow(seed);
    await finalizedPlan(app, seed.viewerToken);
    const emp = seed.noPermsToken; // linked to E1, issued through issueTestToken (a real session)
    expect((await request(app).get(`/api/execution?period=${PERIOD}`).set("Cookie", `jrp_session=${seed.adminToken}`)).status).toBe(403);
    expect((await request(app).get(`/api/execution?period=${PERIOD}`).set("Cookie", `jrp_session=${seed.viewerToken}`)).status).toBe(200);
    const snap = await request(app).get(`/api/competencies/snapshot?asOf=2026-06-01&employeeId=${ids.e3}`).set("Cookie", `jrp_session=${emp}`);
    expect(snap.status).toBe(200);
    expect((snap.body.items as { employeeId: number }[]).every((r) => r.employeeId === ids.e1)).toBe(true);
  });

  it("the first-Administrator bootstrap works with sessions", async () => {
    await cleanTestData();
    await bootstrapAdministrator({ loginIdentifier: "admin.first", password: "Bootstrap-Passw0rd-2026" });
    const res = await login("admin.first", "Bootstrap-Passw0rd-2026");
    expect(res.status).toBe(200);
    expect(sidOf(cookieOf(res))).toBeTruthy();
  });
});

describe.skipIf(MODE !== "legacy")("legacy mode (before migration 0012 is applied)", () => {
  it("keeps the previous behaviour outside production: tokens carry no session and logout only clears the cookie", async () => {
    const res = await login();
    expect(res.status).toBe(200);
    const cookie = cookieOf(res);
    expect(sidOf(cookie)).toBeUndefined();
    expect((await request(app).post("/api/auth/logout").set("Cookie", cookie)).status).toBe(204);
    expect(config.isProduction).toBe(false);
  });
});
