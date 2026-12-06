// Administrator-only Login ID editing (PATCH /api/users/:id with loginIdentifier). planner_test only.
// The mail transport is a spy: no email is sent and no real address is used.
import request from "supertest";
import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, it, vi } from "vitest";

const sent = vi.hoisted(() => ({ calls: [] as { to: string; code: string }[] }));
vi.mock("../lib/mailer.js", async (importOriginal) => {
  const actual = await importOriginal<typeof import("../lib/mailer.js")>();
  return {
    ...actual,
    mailReadiness: { check: vi.fn(async () => true), noteSend: vi.fn(), reset: vi.fn() },
    sendPasswordResetCode: vi.fn(async (to: string, _name: string, code: string) => void sent.calls.push({ to, code })),
  };
});

import { createApp } from "../app.js";
import { loginThrottle } from "../middleware/login-throttle.js";
import { resetRecoveryState } from "./password-reset.js";
import { cleanTestData, issueTestToken, seedTestData, setupTestDatabase, testPrisma, type TestSeed } from "../test-setup.js";

const app = createApp();
let seed: TestSeed;
const cookie = (t: string) => `jrp_session=${t}`;
const patch = (token: string | null, id: number, body: object) => {
  const r = request(app).patch(`/api/users/${id}`);
  return (token ? r.set("Cookie", cookie(token)) : r).send(body);
};
// The full edit form body; loginIdentifier is added only when renaming.
const form = (u: { roleId: number; fullName?: string | null; email?: string | null; phone?: string | null }, extra: object = {}) => ({
  roleId: u.roleId,
  // An Employee account must keep its linked employee record (the edit form always sends it).
  employeeId: u.roleId === seed.employeeRole.roleId ? seed.employee1.employeeId : null,
  fullName: u.fullName ?? null,
  email: u.email ?? null,
  phone: u.phone ?? null,
  ...extra,
});
const login = (id: string, password: string) => request(app).post("/api/auth/login").send({ loginIdentifier: id, password });
const me = (t: string) => request(app).get("/api/auth/me").set("Cookie", cookie(t));
const row = (userId: number) => testPrisma.appUser.findUniqueOrThrow({ where: { userId } });

let supervisorToken: string;

beforeAll(async () => {
  await setupTestDatabase();
});
beforeEach(async () => {
  await cleanTestData();
  seed = await seedTestData();
  // The test seed's Administrator needs the account-management permissions the real catalogue gives it.
  await testPrisma.permission.createMany({
    data: [
      { permissionKey: "users.view", category: "A", description: "view users", sortOrder: 20 },
      { permissionKey: "users.manage", category: "A", description: "manage users", sortOrder: 21 },
    ],
    skipDuplicates: true,
  });
  await testPrisma.rolePermission.createMany({
    data: ["users.view", "users.manage"].map((permissionKey) => ({ roleId: seed.adminRole.roleId, permissionKey })),
    skipDuplicates: true,
  });
  await testPrisma.employee.update({ where: { employeeId: seed.employee1.employeeId }, data: { userId: seed.noPerms.userId } });
  await testPrisma.appUser.update({ where: { userId: seed.noPerms.userId }, data: { email: "employee@example.test", fullName: "Alice Test" } });
  // Sessions were issued before the permission rows existed; issue fresh tokens for the signed-in actors.
  seed.adminToken = await issueTestToken(seed.admin.userId, seed.admin.sessionVersion);
  supervisorToken = seed.viewerToken;
  sent.calls.length = 0;
  resetRecoveryState();
  loginThrottle.reset();
});
afterEach(() => {
  vi.useRealTimers();
});
afterAll(async () => {
  await cleanTestData();
  await testPrisma.$disconnect();
});

describe("an Administrator renames a Login ID", () => {
  it("changes only the Login ID: same user id, same password hash, role, permissions, employee link, email, status", async () => {
    const before = await row(seed.noPerms.userId);
    const grants = await testPrisma.rolePermission.findMany({ orderBy: [{ roleId: "asc" }, { permissionKey: "asc" }] });
    const res = await patch(seed.adminToken, seed.noPerms.userId, form(before, { employeeId: seed.employee1.employeeId, loginIdentifier: "  Alice.Test-01 " }));
    expect(res.status).toBe(200);
    expect(res.body).toMatchObject({ userId: seed.noPerms.userId, loginIdentifier: "alice.test-01", loginIdChanged: true, sessionEnded: false });
    const after = await row(seed.noPerms.userId);
    expect(after.userId).toBe(before.userId);
    expect(after.loginIdentifier).toBe("alice.test-01");
    expect(after.passwordHash).toBe(before.passwordHash);
    expect(after.roleId).toBe(before.roleId);
    expect(after.email).toBe(before.email);
    expect(after.fullName).toBe(before.fullName);
    expect(after.accountStatus).toBe("active");
    expect(after.mustChangePassword).toBe(before.mustChangePassword);
    expect((await testPrisma.employee.findUniqueOrThrow({ where: { employeeId: seed.employee1.employeeId } })).userId).toBe(seed.noPerms.userId);
    expect(await testPrisma.appUser.count()).toBe(3); // no new account
    expect(await testPrisma.rolePermission.findMany({ orderBy: [{ roleId: "asc" }, { permissionKey: "asc" }] })).toEqual(grants);
    expect(JSON.stringify(res.body)).not.toMatch(/passwordHash|\$2[aby]\$/);
  });

  it("the old Login ID stops authenticating and the new one works with the existing password", async () => {
    expect((await patch(seed.adminToken, seed.noPerms.userId, form(await row(seed.noPerms.userId), { loginIdentifier: "alice.renamed" }))).status).toBe(200);
    expect((await login("test-employee", "TestPass1")).status).toBe(401);
    const ok = await login("alice.renamed", "TestPass1");
    expect(ok.status).toBe(200);
    expect(ok.body.role).toBe("Employee");
    expect(ok.body.userId).toBe(seed.noPerms.userId);
    expect((await login("ALICE.RENAMED ", "TestPass1")).status).toBe(200); // read like every other sign-in
  });

  it("other accounts are unaffected: their sessions stay valid and their rows do not change", async () => {
    const others = await testPrisma.appUser.findMany({ where: { userId: { not: seed.noPerms.userId } }, orderBy: { userId: "asc" } });
    await patch(seed.adminToken, seed.noPerms.userId, form(await row(seed.noPerms.userId), { loginIdentifier: "alice.renamed" }));
    expect((await me(seed.adminToken)).status).toBe(200);
    expect((await me(supervisorToken)).status).toBe(200);
    expect(await testPrisma.appUser.findMany({ where: { userId: { not: seed.noPerms.userId } }, orderBy: { userId: "asc" } })).toEqual(others);
  });

  it("session policy: every session of the renamed account ends (version raised and rows revoked); nobody else's does", async () => {
    const t1 = seed.noPermsToken;
    const t2 = await issueTestToken(seed.noPerms.userId, seed.noPerms.sessionVersion);
    expect((await me(t1)).status).toBe(200);
    expect((await me(t2)).status).toBe(200);
    const v = (await row(seed.noPerms.userId)).sessionVersion;
    await patch(seed.adminToken, seed.noPerms.userId, form(await row(seed.noPerms.userId), { loginIdentifier: "alice.renamed" }));
    expect((await row(seed.noPerms.userId)).sessionVersion).toBe(v + 1);
    expect((await me(t1)).status).toBe(401);
    expect((await me(t2)).status).toBe(401);
    expect(await testPrisma.userSession.count({ where: { userId: seed.noPerms.userId, revokedAt: null } })).toBe(0);
    expect(await testPrisma.userSession.count({ where: { userId: { not: seed.noPerms.userId }, revokedAt: null } })).toBeGreaterThanOrEqual(2);
  });

  it("an Administrator renaming their own account is signed out, with the cookie cleared and a clear signal", async () => {
    const res = await patch(seed.adminToken, seed.admin.userId, form(await row(seed.admin.userId), { loginIdentifier: "chief.admin" }));
    expect(res.status).toBe(200);
    expect(res.body).toMatchObject({ loginIdentifier: "chief.admin", loginIdChanged: true, sessionEnded: true });
    expect(String(res.headers["set-cookie"])).toMatch(/jrp_session=;/);
    expect((await me(seed.adminToken)).status).toBe(401);
    expect((await login("test-admin", "TestPass1")).status).toBe(401);
    expect((await login("chief.admin", "TestPass1")).status).toBe(200);
  });

  it("open recovery codes for the old name are cancelled", async () => {
    const exp = new Date(Date.now() + 5 * 60_000);
    await testPrisma.passwordResetToken.create({ data: { userId: seed.noPerms.userId, tokenHash: "a".repeat(64), expiresAt: exp } });
    await patch(seed.adminToken, seed.noPerms.userId, form(await row(seed.noPerms.userId), { loginIdentifier: "alice.renamed" }));
    expect(await testPrisma.passwordResetToken.count({ where: { userId: seed.noPerms.userId, usedAt: null } })).toBe(0);
  });
});

describe("a normal edit never renames", () => {
  it("editing name, email and phone without a Login ID keeps the Login ID and sessions", async () => {
    const res = await patch(seed.adminToken, seed.noPerms.userId, form(await row(seed.noPerms.userId), { fullName: "Alice B. Test", email: "alice.b@example.test" }));
    expect(res.status).toBe(200);
    expect(res.body.loginIdentifier).toBe("test-employee");
    expect(res.body.loginIdChanged).toBeUndefined();
    expect((await me(seed.noPermsToken)).status).toBe(200);
    expect((await login("test-employee", "TestPass1")).status).toBe(200);
  });

  it("sending the unchanged Login ID is not a rename (no sign-out)", async () => {
    const res = await patch(seed.adminToken, seed.noPerms.userId, form(await row(seed.noPerms.userId), { loginIdentifier: "test-employee", phone: "+60 12 345 6789" }));
    expect(res.status).toBe(200);
    expect(res.body.loginIdChanged).toBeUndefined();
    expect((await me(seed.noPermsToken)).status).toBe(200);
  });
});

describe("authorization is enforced on the server", () => {
  it("a Supervisor and an Employee cannot rename any account, including their own (403, nothing changes)", async () => {
    for (const [token, target] of [
      [supervisorToken, seed.noPerms.userId],
      [supervisorToken, seed.viewer.userId],
      [seed.noPermsToken, seed.noPerms.userId],
      [seed.noPermsToken, seed.admin.userId],
    ] as const) {
      const res = await patch(token, target, form(await row(target), { loginIdentifier: "hijacked.name" }));
      expect(res.status).toBe(403);
    }
    expect((await row(seed.noPerms.userId)).loginIdentifier).toBe("test-employee");
    expect((await row(seed.viewer.userId)).loginIdentifier).toBe("test-supervisor");
    expect((await row(seed.admin.userId)).loginIdentifier).toBe("test-admin");
  });

  it("without a session: 401", async () => {
    expect((await patch(null, seed.noPerms.userId, form(await row(seed.noPerms.userId), { loginIdentifier: "x.y.z" }))).status).toBe(401);
  });

  it("even a non-Administrator role that was granted users.manage cannot rename; its other edits still work", async () => {
    await testPrisma.rolePermission.create({ data: { roleId: seed.viewerRole.roleId, permissionKey: "users.manage" } });
    await testPrisma.rolePermission.create({ data: { roleId: seed.viewerRole.roleId, permissionKey: "users.view" } });
    const target = await row(seed.noPerms.userId);
    const denied = await patch(supervisorToken, seed.noPerms.userId, form(target, { loginIdentifier: "granted.rename" }));
    expect(denied.status).toBe(403);
    expect(denied.body.error).toBe("Only an Administrator can change a login ID.");
    expect((await row(seed.noPerms.userId)).loginIdentifier).toBe("test-employee");
    expect((await patch(supervisorToken, seed.noPerms.userId, form(target, { fullName: "Edited By Delegate" }))).status).toBe(200);
  });

  it("the account renamed is the one in the URL: ids in the body cannot redirect it", async () => {
    const res = await patch(seed.adminToken, seed.noPerms.userId, form(await row(seed.noPerms.userId), { loginIdentifier: "alice.renamed", userId: seed.admin.userId, id: seed.admin.userId }));
    expect(res.status).toBe(200);
    expect((await row(seed.noPerms.userId)).loginIdentifier).toBe("alice.renamed");
    expect((await row(seed.admin.userId)).loginIdentifier).toBe("test-admin");
    expect((await patch(seed.adminToken, 999999, form(await row(seed.noPerms.userId), { loginIdentifier: "nobody.here" }))).status).toBe(404);
  });
});

describe("validation and uniqueness", () => {
  it("rejects a Login ID that another account already uses (409), and changes nothing", async () => {
    const res = await patch(seed.adminToken, seed.noPerms.userId, form(await row(seed.noPerms.userId), { loginIdentifier: "test-supervisor" }));
    expect(res.status).toBe(409);
    expect(res.body.error).toBe("This login ID is already taken.");
    expect((await row(seed.noPerms.userId)).loginIdentifier).toBe("test-employee");
    expect((await me(seed.noPermsToken)).status).toBe(200); // a refused rename signs nobody out
  });

  it("rejects case-insensitive duplicates, including accounts whose stored name has capitals", async () => {
    expect((await patch(seed.adminToken, seed.noPerms.userId, form(await row(seed.noPerms.userId), { loginIdentifier: "TEST-SUPERVISOR" }))).status).toBe(409);
    await testPrisma.appUser.create({ data: { roleId: seed.employeeRole.roleId, loginIdentifier: "Legacy.Mixed", passwordHash: seed.noPerms.passwordHash, accountStatus: "active" } });
    expect((await patch(seed.adminToken, seed.noPerms.userId, form(await row(seed.noPerms.userId), { loginIdentifier: "legacy.mixed" }))).status).toBe(409);
  });

  it("two simultaneous renames to the same name: exactly one wins, the other gets 409 (unique index)", async () => {
    const [a, b] = await Promise.all([
      patch(seed.adminToken, seed.noPerms.userId, form(await row(seed.noPerms.userId), { loginIdentifier: "race.winner" })),
      patch(seed.adminToken, seed.viewer.userId, form(await row(seed.viewer.userId), { loginIdentifier: "race.winner" })),
    ]);
    expect([a.status, b.status].sort()).toEqual([200, 409]);
    expect(await testPrisma.appUser.count({ where: { loginIdentifier: "race.winner" } })).toBe(1);
  });

  it.each([
    ["blank", ""],
    ["spaces only", "    "],
    ["too short", "ab"],
    ["too long", "a".repeat(31)],
    ["space inside", "alice test"],
    ["unsafe characters", "alice<script>"],
    ["an email-like name", "alice@example.test"],
    ["control characters", "alice\u0000test"],
    ["a line break", "alice\ntest"],
    ["non-ASCII", "alicé.test"],
  ])("rejects a malformed Login ID: %s", async (_name, value) => {
    const res = await patch(seed.adminToken, seed.noPerms.userId, form(await row(seed.noPerms.userId), { loginIdentifier: value }));
    expect(res.status).toBe(400);
    expect((await row(seed.noPerms.userId)).loginIdentifier).toBe("test-employee");
  });

  it("rejects a Login ID of the wrong type", async () => {
    for (const value of [5, ["alice.test"], { a: 1 }, null, true]) {
      const res = await patch(seed.adminToken, seed.noPerms.userId, form(await row(seed.noPerms.userId), { loginIdentifier: value }));
      expect(res.status, JSON.stringify(value)).toBe(400);
    }
  });

  it("other user-management functions still work: create, role change, deactivate, password reset", async () => {
    const created = await request(app).post("/api/users").set("Cookie", cookie(seed.adminToken)).send({ loginIdentifier: "new.person", roleId: seed.employeeRole.roleId, employeeId: seed.employee2.employeeId, password: "Temp-Passw0rd1", fullName: null, email: null, phone: null });
    expect(created.status).toBe(201);
    expect((await request(app).post("/api/users").set("Cookie", cookie(seed.adminToken)).send({ loginIdentifier: "Test-Supervisor", roleId: seed.viewerRole.roleId, employeeId: null, password: "Temp-Passw0rd1", fullName: null, email: null, phone: null })).status).toBe(409);
    expect((await patch(seed.adminToken, created.body.userId, form({ roleId: seed.employeeRole.roleId }, { employeeId: seed.employee2.employeeId }))).status).toBe(200);
    expect((await request(app).patch(`/api/users/${created.body.userId}/status`).set("Cookie", cookie(seed.adminToken)).send({ isActive: false })).status).toBe(200);
    expect((await request(app).post(`/api/users/${seed.viewer.userId}/password`).set("Cookie", cookie(seed.adminToken)).send({ newPassword: "Reset-Passw0rd1" })).status).toBe(200);
  });
});

describe("after a rename: password recovery and lockout use the new Login ID", () => {
  const ask = (loginIdentifier: string, email: string) => request(app).post("/api/auth/forgot-password").send({ loginIdentifier, email });
  const settle = () => new Promise((r) => setTimeout(r, 400));

  it("recovery works with the new Login ID + the account's email, and not with the old one", async () => {
    await patch(seed.adminToken, seed.noPerms.userId, form(await row(seed.noPerms.userId), { email: "employee@example.test", loginIdentifier: "alice.renamed" }));
    expect((await ask("test-employee", "employee@example.test")).status).toBe(202);
    await settle();
    expect(sent.calls).toHaveLength(0); // old name: no account, no code, same answer as any unknown name
    resetRecoveryState();
    expect((await ask("alice.renamed", "employee@example.test")).status).toBe(202);
    await settle();
    expect(sent.calls.map((c) => c.to)).toEqual(["employee@example.test"]);
    const code = sent.calls[0].code;
    const verified = await request(app).post("/api/auth/verify-otp").send({ loginIdentifier: "alice.renamed", email: "employee@example.test", code });
    expect(verified.status).toBe(200);
    expect((await request(app).post("/api/auth/reset-password").send({ resetToken: verified.body.resetToken, newPassword: "Brand-New-Passw0rd1" })).status).toBe(200);
    expect((await login("alice.renamed", "Brand-New-Passw0rd1")).status).toBe(200);
    expect((await login("test-supervisor", "TestPass1")).status).toBe(200); // others untouched
  });

  it("recovery with the new Login ID and an unrelated email sends nothing", async () => {
    await patch(seed.adminToken, seed.noPerms.userId, form(await row(seed.noPerms.userId), { email: "employee@example.test", loginIdentifier: "alice.renamed" }));
    for (const other of ["attacker@evil.example", "supervisor@example.test"]) expect((await ask("alice.renamed", other)).status).toBe(202);
    await settle();
    expect(sent.calls).toHaveLength(0);
  });

  it("lockout is per Login ID: failures on the old name do not lock the new one, and the new one locks independently", async () => {
    const bad = (id: string) => login(id, "Wrong-Passw0rd1");
    await patch(seed.adminToken, seed.noPerms.userId, form(await row(seed.noPerms.userId), { loginIdentifier: "alice.renamed" }));
    for (let i = 0; i < 5; i++) await bad("test-employee"); // the old name no longer exists
    expect((await bad("test-employee")).status).toBe(429);
    expect((await login("alice.renamed", "TestPass1")).status).toBe(200); // not locked by the old name's failures
    for (let i = 0; i < 5; i++) await bad("alice.renamed");
    expect((await login("alice.renamed", "TestPass1")).status).toBe(429);
    expect((await login("test-supervisor", "TestPass1")).status).toBe(200);
    expect((await login("test-admin", "TestPass1")).status).toBe(200);
  });
});

describe("one email policy in the account forms", () => {
  const bad = ["supervisor", "supervisor@", "supervisorgmail.com", "supervisor@gmail", "supervisor@.com", "supervisor gmail.com", "supervisor@@gmail.com"];
  it("creating an account rejects malformed emails (400) and accepts well-formed ones from any extension", async () => {
    for (const email of bad) {
      const res = await request(app).post("/api/users").set("Cookie", cookie(seed.adminToken)).send({ loginIdentifier: "mail.check", roleId: seed.viewerRole.roleId, employeeId: null, password: "Temp-Passw0rd1", fullName: null, email, phone: null });
      expect(res.status, email).toBe(400);
    }
    expect(await testPrisma.appUser.count({ where: { loginIdentifier: "mail.check" } })).toBe(0);
    const ok = await request(app).post("/api/users").set("Cookie", cookie(seed.adminToken)).send({ loginIdentifier: "mail.check", roleId: seed.viewerRole.roleId, employeeId: null, password: "Temp-Passw0rd1", fullName: null, email: "First.Last+Work@Example.edu.my", phone: null });
    expect(ok.status).toBe(201);
    expect(ok.body.email).toBe("first.last+work@example.edu.my"); // stored lower-case
  });
  it("editing an account rejects malformed emails and leaves the registered email unchanged", async () => {
    const before = (await row(seed.noPerms.userId)).email;
    for (const email of bad) expect((await patch(seed.adminToken, seed.noPerms.userId, form(await row(seed.noPerms.userId), { email }))).status, email).toBe(400);
    expect((await row(seed.noPerms.userId)).email).toBe(before);
    expect((await patch(seed.adminToken, seed.noPerms.userId, form(await row(seed.noPerms.userId), { email: "new.address@example.org" }))).status).toBe(200);
  });
  it("the self-service contact email follows the same policy", async () => {
    await testPrisma.permission.createMany({ data: [{ permissionKey: "self.view", category: "S", description: "own records", sortOrder: 30 }], skipDuplicates: true });
    await testPrisma.rolePermission.createMany({ data: [{ roleId: seed.employeeRole.roleId, permissionKey: "self.view" }], skipDuplicates: true });
    const mine = { Cookie: cookie(seed.noPermsToken) };
    await testPrisma.employee.update({ where: { employeeId: seed.employee1.employeeId }, data: { userId: seed.noPerms.userId } });
    for (const email of bad) expect((await request(app).patch("/api/me/profile").set(mine).send({ contactPhone: "", contactEmail: email })).status, email).toBe(400);
  });
});
