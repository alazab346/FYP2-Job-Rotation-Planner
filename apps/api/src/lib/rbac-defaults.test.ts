// The approved role policy, written out independently of the catalogue in permissions.ts, checked against (1) the grants a
// fresh setup receives and (2) real endpoint enforcement under those default grants. Runs only against planner_test
// (test-setup.ts refuses any other database).
import request from "supertest";
import { afterAll, beforeAll, beforeEach, describe, expect, it } from "vitest";
import { createApp } from "../app.js";
import { cleanTestData, issueTestToken, setupTestDatabase, testPrisma } from "../test-setup.js";
import { ensurePermissions, PERMISSION_KEYS } from "./permissions.js";

/** The approved policy (administrator, supervisor and employee), one entry per permission. */
const POLICY: Record<string, string[]> = {
  Administrator: [
    "users.view", "users.manage", "roles.manage", // user accounts and role assignments
    "master_data.view", "master_data.manage", "settings.view", "settings.manage", // authorised system settings
    "dashboard.view", "reports.view", "planning.view", // view planning results and reports, read-only
    "privacy.manage", // review and process data-deletion and privacy requests
  ],
  Supervisor: [
    "master_data.view", "dashboard.view", "reports.view",
    "planning.view", "planning.generate", "planning.decide", // plan, review, approve, modify, reject, finalise
    "execution.manage", // execution tracking
    "competency.view", "competency.set_target", "competency.assess", "gaps.view", // assessments and reassessments
  ],
  Employee: ["self.view"],
};

const app = createApp();
const tokens: Record<string, string> = {};

beforeAll(async () => {
  await setupTestDatabase();
});
beforeEach(async () => {
  await cleanTestData();
  await testPrisma.role.createMany({ data: [{ roleName: "Administrator" }, { roleName: "Supervisor" }, { roleName: "Employee" }] });
  await ensurePermissions();
  for (const role of Object.keys(POLICY)) {
    const r = await testPrisma.role.findFirstOrThrow({ where: { roleName: role } });
    const u = await testPrisma.appUser.create({ data: { roleId: r.roleId, loginIdentifier: `rbac-${role.toLowerCase()}`, passwordHash: "x", accountStatus: "active" } });
    tokens[role] = await issueTestToken(u.userId, u.sessionVersion);
  }
});
afterAll(async () => {
  await testPrisma.$disconnect();
});

const grants = async (roleName: string) =>
  (await testPrisma.rolePermission.findMany({ where: { role: { roleName } }, select: { permissionKey: true } })).map((r) => r.permissionKey).sort();

describe("default grants on a fresh setup", () => {
  it.each(Object.keys(POLICY))("%s receives exactly the approved permissions", async (role) => {
    expect(await grants(role)).toEqual([...POLICY[role]].sort());
  });

  it("covers the whole catalogue: every permission key is assigned to someone, and the policy names no unknown key", () => {
    const assigned = new Set(Object.values(POLICY).flat());
    expect([...PERMISSION_KEYS].filter((k) => !assigned.has(k))).toEqual([]);
    expect([...assigned].filter((k) => !(PERMISSION_KEYS as string[]).includes(k))).toEqual([]);
  });

  it("keeps the separation of duties", async () => {
    const admin = await grants("Administrator");
    for (const k of ["execution.manage", "competency.assess", "competency.view", "competency.set_target", "planning.generate", "planning.decide", "gaps.view", "self.view"]) expect(admin, k).not.toContain(k);
    const sup = await grants("Supervisor");
    for (const k of ["users.view", "users.manage", "roles.manage", "settings.view", "settings.manage", "master_data.manage", "self.view", "privacy.manage"]) expect(sup, k).not.toContain(k);
    expect(await grants("Employee")).toEqual(["self.view"]);
  });

  it("does not overwrite an organisation's customised grants on later start-ups", async () => {
    const [admin, sup] = await Promise.all([testPrisma.role.findFirstOrThrow({ where: { roleName: "Administrator" } }), testPrisma.role.findFirstOrThrow({ where: { roleName: "Supervisor" } })]);
    await testPrisma.rolePermission.deleteMany({ where: { roleId: sup.roleId, permissionKey: "execution.manage" } });
    await testPrisma.rolePermission.create({ data: { roleId: admin.roleId, permissionKey: "gaps.view" } });
    await ensurePermissions();
    await ensurePermissions();
    expect(await grants("Supervisor")).not.toContain("execution.manage");
    expect(await grants("Administrator")).toContain("gaps.view");
  });

  it("restores only the locked administrator permissions if they were removed directly in the database", async () => {
    await testPrisma.rolePermission.deleteMany({ where: { role: { roleName: "Administrator" }, permissionKey: { in: ["roles.manage", "settings.manage"] } } });
    await ensurePermissions();
    const admin = await grants("Administrator");
    expect(admin).toContain("roles.manage");
    expect(admin).not.toContain("settings.manage");
  });
});

describe("the server enforces the policy under the default grants", () => {
  const as = (role: string) => ({
    get: (url: string) => request(app).get(url).set("Cookie", `jrp_session=${tokens[role]}`),
    post: (url: string, body: object = {}) => request(app).post(url).set("Cookie", `jrp_session=${tokens[role]}`).send(body),
    put: (url: string, body: object = {}) => request(app).put(url).set("Cookie", `jrp_session=${tokens[role]}`).send(body),
  });

  it("Administrator cannot manage execution, reassess, generate or decide plans, or read competency history", async () => {
    const a = as("Administrator");
    expect((await a.get("/api/execution?period=2027-01")).status).toBe(403);
    expect((await a.post("/api/execution-records", { planItemId: 1 })).status).toBe(403);
    expect((await a.post("/api/execution-records/1/reassessment", { assessedLevel: 3, assessedDate: "2026-01-01", expectedVersion: 1 })).status).toBe(403);
    expect((await a.post("/api/assessments", { employeeId: 1, processId: 1, assessedLevel: 3, assessedDate: "2026-01-01" })).status).toBe(403);
    expect((await a.post("/api/monthly-plans", { period: "2027-01" })).status).toBe(403);
    expect((await a.get("/api/competencies/snapshot?asOf=2026-01-01")).status).toBe(403);
    expect((await a.get("/api/monthly-plans?period=2027-01")).status).not.toBe(403); // may view planning results
    expect((await a.get("/api/users")).status).toBe(200); // manages accounts
    expect((await a.get("/api/permissions")).status).toBe(200); // and role assignments
  });

  it("Supervisor can run planning and execution but cannot manage accounts or roles", async () => {
    const s = as("Supervisor");
    expect((await s.get("/api/execution?period=2027-01")).status).not.toBe(403);
    expect((await s.get("/api/monthly-plans?period=2027-01")).status).not.toBe(403);
    expect((await s.get("/api/competencies/snapshot?asOf=2026-01-01")).status).toBe(200);
    expect((await s.get("/api/users")).status).toBe(403);
    expect((await s.post("/api/users", { loginIdentifier: "x", password: "Abcdef12", roleId: 1 })).status).toBe(403);
    expect((await s.get("/api/permissions")).status).toBe(403);
    expect((await s.put("/api/roles/1/permissions", { permissions: ["users.manage"] })).status).toBe(403);
    expect((await s.get("/api/me/competencies")).status).toBe(403); // own-record pages are the Employee's
  });

  it("Employee reaches only their own pages", async () => {
    const e = as("Employee");
    for (const url of ["/api/execution?period=2027-01", "/api/monthly-plans?period=2027-01", "/api/competencies/snapshot?asOf=2026-01-01", "/api/users", "/api/permissions", "/api/analytics/overview?period=2027-01", "/api/analytics/progress"])
      expect((await e.get(url)).status, url).toBe(403);
    expect((await e.post("/api/monthly-plans", { period: "2027-01" })).status).toBe(403);
    expect((await e.get("/api/me/competencies")).status).toBe(404); // allowed; this test account is not linked to an employee record
  });
});
