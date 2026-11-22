// Default role grants (D-34 as amended for Phase 2). Runs only against planner_test (test-setup.ts refuses any
// other database).
import { afterAll, beforeAll, beforeEach, describe, expect, it } from "vitest";
import { cleanTestData, setupTestDatabase, testPrisma } from "../test-setup.js";
import { ensurePermissions } from "./permissions.js";

const PLANNING = ["planning.view", "planning.generate", "planning.decide"];

async function grantsOf(roleName: string) {
  const rows = await testPrisma.rolePermission.findMany({ where: { role: { roleName }, permissionKey: { in: PLANNING } }, select: { permissionKey: true } });
  return rows.map((r) => r.permissionKey).sort();
}

beforeAll(async () => {
  await setupTestDatabase();
});

beforeEach(async () => {
  await cleanTestData();
  await testPrisma.role.createMany({ data: [{ roleName: "Administrator" }, { roleName: "Supervisor" }, { roleName: "Employee" }] });
});

afterAll(async () => {
  await testPrisma.$disconnect();
});

describe("default planning permissions on a fresh setup", () => {
  it("lets the Administrator view plans, and only the Supervisor generate and decide", async () => {
    await ensurePermissions();
    expect(await grantsOf("Administrator")).toEqual(["planning.view"]);
    expect(await grantsOf("Supervisor")).toEqual(["planning.decide", "planning.generate", "planning.view"]);
    expect(await grantsOf("Employee")).toEqual([]);
  });

  it("never gives the Administrator generate or decide, even after repeated start-ups", async () => {
    await ensurePermissions();
    await ensurePermissions();
    const admin = await grantsOf("Administrator");
    expect(admin).not.toContain("planning.generate");
    expect(admin).not.toContain("planning.decide");
  });

  it("does not change grants that already exist (an existing database keeps its configuration)", async () => {
    const admin = await testPrisma.role.findFirstOrThrow({ where: { roleName: "Administrator" } });
    await ensurePermissions(); // writes the catalogue and the default grants
    await testPrisma.rolePermission.deleteMany({ where: { roleId: admin.roleId, permissionKey: "planning.view" } });
    await ensurePermissions(); // grants already exist: must not be re-applied
    expect(await grantsOf("Administrator")).toEqual([]);
  });
});
