// First-Administrator bootstrap on an empty database (planner_test only).
import { spawnSync } from "node:child_process";
import { resolve } from "node:path";
import request from "supertest";
import { afterAll, beforeAll, beforeEach, describe, expect, it } from "vitest";
import { createApp } from "../app.js";
import { cleanTestData, setupTestDatabase, testPrisma } from "../test-setup.js";
import { bootstrapAdministrator } from "./bootstrap-admin.js";

const app = createApp();
const PASSWORD = "Bootstrap-Passw0rd-2026";

beforeAll(async () => {
  await setupTestDatabase();
});
beforeEach(async () => {
  await cleanTestData(); // no roles, no users, no permissions: like a freshly migrated staging database
});
afterAll(async () => {
  await testPrisma.$disconnect();
});

describe("bootstrapAdministrator", () => {
  it("creates the roles, the default grants and one Administrator who must change the password", async () => {
    const r = await bootstrapAdministrator({ loginIdentifier: "Admin.Jane", password: PASSWORD, fullName: "Jane Doe" });
    expect(r.rolesCreated).toBe(3);
    const u = await testPrisma.appUser.findUniqueOrThrow({ where: { loginIdentifier: "admin.jane" }, include: { role: { include: { permissions: true } } } });
    expect(u.role.roleName).toBe("Administrator");
    expect(u.mustChangePassword).toBe(true);
    expect(u.passwordHash).toMatch(/^\$2[aby]\$/);
    expect(u.passwordHash).not.toContain(PASSWORD);
    expect(u.role.permissions.map((p) => p.permissionKey)).toContain("users.manage");
    expect(await testPrisma.role.count()).toBe(3);
  });

  it("the new Administrator signs in and can only change the password until it is changed", async () => {
    await bootstrapAdministrator({ loginIdentifier: "admin.jane", password: PASSWORD });
    const login = await request(app).post("/api/auth/login").send({ loginIdentifier: "admin.jane", password: PASSWORD });
    expect(login.status).toBe(200);
    expect(login.body.mustChangePassword).toBe(true);
    const cookie = String(login.headers["set-cookie"]).split(";")[0];
    expect((await request(app).get("/api/users").set("Cookie", cookie)).status).toBe(403);
    const changed = await request(app).post("/api/account/password").set("Cookie", cookie).send({ currentPassword: PASSWORD, newPassword: "Chosen-Passw0rd-2026" });
    expect(changed.status).toBe(200);
    const fresh = String(changed.headers["set-cookie"]).split(";")[0];
    expect((await request(app).get("/api/users").set("Cookie", fresh)).status).toBe(200);
  });

  it("refuses to run when an active Administrator exists (no takeover of a live system)", async () => {
    await bootstrapAdministrator({ loginIdentifier: "admin.jane", password: PASSWORD });
    await expect(bootstrapAdministrator({ loginIdentifier: "admin.other", password: PASSWORD })).rejects.toThrow(/already exists/);
    expect(await testPrisma.appUser.count()).toBe(1);
  });

  it("serialises concurrent attempts: exactly one Administrator is created", async () => {
    const results = await Promise.allSettled([
      bootstrapAdministrator({ loginIdentifier: "admin.a", password: PASSWORD }),
      bootstrapAdministrator({ loginIdentifier: "admin.b", password: PASSWORD }),
    ]);
    expect(results.filter((r) => r.status === "fulfilled")).toHaveLength(1);
    expect(await testPrisma.appUser.count()).toBe(1);
    expect(await testPrisma.role.count()).toBe(3); // roles are not duplicated by the losing run
    expect(await testPrisma.rolePermission.count()).toBeGreaterThan(0);
  });

  it.each([
    ["a weak password", { loginIdentifier: "admin.jane", password: "short" }],
    ["an invalid login ID", { loginIdentifier: "a b", password: PASSWORD }],
    ["a missing login ID", { password: PASSWORD }],
  ])("rejects %s and creates nothing", async (_n, input) => {
    await expect(bootstrapAdministrator(input)).rejects.toThrow();
    expect(await testPrisma.appUser.count()).toBe(0);
    expect(await testPrisma.role.count()).toBe(0); // validation happens before anything is written
  });
});

describe("bootstrap CLI", () => {
  const cli = (password: string, login = "admin.cli") =>
    spawnSync(process.execPath, ["--import", "tsx", resolve(import.meta.dirname, "../scripts/bootstrap-admin.ts")], {
      input: `${password}\n`,
      env: { ...process.env, BOOTSTRAP_ADMIN_LOGIN: login },
      encoding: "utf8",
      timeout: 60_000,
    });

  it("reads the password from stdin, creates the account and never prints the password", async () => {
    const out = cli(PASSWORD);
    expect(out.status).toBe(0);
    expect(out.stdout).toContain('Administrator "admin.cli" created');
    expect(out.stdout + out.stderr).not.toContain(PASSWORD);
    expect(await testPrisma.appUser.count()).toBe(1);
  });

  it("exits non-zero with a reason (and still no password in the output) when refused", async () => {
    const weak = cli("weak");
    expect(weak.status).toBe(1);
    expect(weak.stderr).toMatch(/Bootstrap refused: password/);
    expect(weak.stdout + weak.stderr).not.toContain("weak\n");
  });
});
