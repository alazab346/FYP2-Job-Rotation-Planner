// Test infrastructure for API integration tests.
// Uses the isolated planner_test database — vitest.config.ts sets DATABASE_URL
// before this module loads, so the shared Prisma client connects to planner_test.
import { execSync } from "node:child_process";
import { readdirSync } from "node:fs";
import { resolve } from "node:path";
import { PrismaClient } from "@prisma/client";
import { signSession } from "./lib/session.js";
import { sessionStore } from "./lib/session-store.js";

/**
 * A session token for tests: backed by a real user_session row once migration 0012 is applied (database mode), a
 * legacy token without a session before that.
 */
export async function issueTestToken(userId: number, sessionVersion: number): Promise<string> {
  return signSession(userId, sessionVersion, await sessionStore.create(userId));
}

const REPO_ROOT = resolve(import.meta.dirname, "..", "..", "..");

function ensureTestDatabase(): string {
  const url = process.env.DATABASE_URL ?? "";
  // Parse the actual database name from the URL path, not a substring match.
  const dbName = new URL(url).pathname.replace(/^\//, "");
  if (dbName !== "planner_test") {
    throw new Error(
      `Safety check failed: DATABASE_URL targets database "${dbName}", not "planner_test". ` +
      "Never run tests against the development database.",
    );
  }
  return url;
}

const TEST_DATABASE_URL = ensureTestDatabase();

/** Shared Prisma client pointing at the test database. */
export const testPrisma = new PrismaClient();

/**
 * Apply all migrations to the test database. Every test file calls this in its beforeAll hook; spawning
 * `prisma migrate deploy` (a pnpm and Prisma start-up of several seconds) 20+ times made a slow or busy machine exceed
 * the 30 s hook timeout (observed once, a pure resource-contention failure: the same file passed alone). When every
 * migration folder is already recorded as finished, the spawn is skipped: a cheap query decides, and a missing or
 * partial migration still triggers the real deploy.
 */
export async function setupTestDatabase() {
  const wanted = readdirSync(resolve(REPO_ROOT, "prisma", "migrations"), { withFileTypes: true }).filter((d) => d.isDirectory()).map((d) => d.name);
  try {
    const done = await testPrisma.$queryRaw<{ migration_name: string }[]>`SELECT migration_name FROM _prisma_migrations WHERE finished_at IS NOT NULL AND rolled_back_at IS NULL`;
    const have = new Set(done.map((r) => r.migration_name));
    if (wanted.every((m) => have.has(m))) return;
  } catch {
    // no migrations table yet: deploy below
  }
  execSync("pnpm prisma migrate deploy", {
    cwd: REPO_ROOT,
    env: { ...process.env, DATABASE_URL: TEST_DATABASE_URL },
    stdio: "pipe",
  });
}

/** Remove all data from the test database (preserves schema). */
export async function cleanTestData() {
  await testPrisma.$executeRawUnsafe(`
    TRUNCATE TABLE
      operational_need,
      competency_assessment,
      competency,
      employee_process_eligibility,
      employee_availability,
      action_constraint_check,
      monthly_plan_item,
      execution_event,
      execution_record,
      supervisor_decision,
      candidate_action,
      monthly_plan,
      workstation,
      process,
      employee,
      department,
      scoring_configuration,
      constraint_rule,
      privacy_request,
      password_reset_token,
      user_session,
      role_permission,
      app_user,
      permission,
      role
    CASCADE
  `);
}

/** Seed the minimum data needed for operational-needs tests. */
export async function seedTestData() {
  const adminRole = await testPrisma.role.create({ data: { roleName: "Administrator" } });
  const viewerRole = await testPrisma.role.create({ data: { roleName: "Supervisor" } });
  const employeeRole = await testPrisma.role.create({ data: { roleName: "Employee" } });

  // Permissions
  const perms = [
    { permissionKey: "settings.view", category: "Administration", description: "View settings", sortOrder: 0 },
    { permissionKey: "settings.manage", category: "Administration", description: "Manage settings", sortOrder: 1 },
  ];
  for (const p of perms) {
    await testPrisma.permission.upsert({ where: { permissionKey: p.permissionKey }, create: p, update: {} });
  }
  await testPrisma.rolePermission.createMany({
    data: [
      { roleId: adminRole.roleId, permissionKey: "settings.view" },
      { roleId: adminRole.roleId, permissionKey: "settings.manage" },
      { roleId: viewerRole.roleId, permissionKey: "settings.view" },
    ],
  });

  // Admin user (password: "TestPass1")
  const bcrypt = await import("bcrypt");
  const hash = await bcrypt.hash("TestPass1", 10);
  const admin = await testPrisma.appUser.create({
    data: {
      roleId: adminRole.roleId,
      loginIdentifier: "test-admin",
      passwordHash: hash,
      accountStatus: "active",
    },
  });
  const viewer = await testPrisma.appUser.create({
    data: {
      roleId: viewerRole.roleId,
      loginIdentifier: "test-supervisor",
      passwordHash: hash,
      accountStatus: "active",
    },
  });
  const noPerms = await testPrisma.appUser.create({
    data: {
      roleId: employeeRole.roleId,
      loginIdentifier: "test-employee",
      passwordHash: hash,
      accountStatus: "active",
    },
  });

  // Department and processes
  const dept = await testPrisma.department.create({ data: { name: "Test Department", isActive: true } });
  const process1 = await testPrisma.process.create({
    data: { departmentId: dept.departmentId, name: "Process Alpha", minQualifiedOperators: 2, criticalityRating: 3, isActive: true },
  });
  const process2 = await testPrisma.process.create({
    data: { departmentId: dept.departmentId, name: "Process Beta", minQualifiedOperators: 1, criticalityRating: 4, isActive: true },
  });
  const inactiveProcess = await testPrisma.process.create({
    data: { departmentId: dept.departmentId, name: "Process Gamma (inactive)", minQualifiedOperators: 1, criticalityRating: 1, isActive: false },
  });

  // Employees for availability/eligibility tests
  const employee1 = await testPrisma.employee.create({
    data: { departmentId: dept.departmentId, name: "Alice Test", isActive: true },
  });
  const employee2 = await testPrisma.employee.create({
    data: { departmentId: dept.departmentId, name: "Bob Test", isActive: true },
  });
  const inactiveEmployee = await testPrisma.employee.create({
    data: { departmentId: dept.departmentId, name: "Charlie Inactive", isActive: false },
  });

  return {
    adminRole, viewerRole, employeeRole,
    admin, viewer, noPerms,
    dept, process1, process2, inactiveProcess,
    employee1, employee2, inactiveEmployee,
    adminToken: await issueTestToken(admin.userId, admin.sessionVersion),
    viewerToken: await issueTestToken(viewer.userId, viewer.sessionVersion),
    noPermsToken: await issueTestToken(noPerms.userId, noPerms.sessionVersion),
  };
}

export type TestSeed = Awaited<ReturnType<typeof seedTestData>>;
