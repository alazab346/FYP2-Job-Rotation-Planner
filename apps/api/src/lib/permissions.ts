// Permission catalogue (D-34). The single source of truth for what each key
// means and which roles get it by default. On start-up the API writes the
// catalogue to the `permission` table and, the first time only, the default
// grants to `role_permission`. After that the Administrator edits the grants
// on the Roles & permissions page.
import { logger } from "./logger.js";
import type { Prisma } from "@prisma/client";
import { prisma } from "./prisma.js";
import type { RoleName } from "./session.js";

export const PERMISSIONS = [
  // Administration
  { key: "users.view", category: "Administration", description: "View user accounts", roles: ["Administrator"] },
  { key: "users.manage", category: "Administration", description: "Create, edit and deactivate user accounts; reset passwords", roles: ["Administrator"] },
  { key: "roles.manage", category: "Administration", description: "Change the permissions of each role", roles: ["Administrator"] },
  { key: "master_data.view", category: "Administration", description: "View departments, employees, processes and workstations", roles: ["Administrator", "Supervisor"] },
  { key: "master_data.manage", category: "Administration", description: "Create, edit and deactivate master data", roles: ["Administrator"] },
  { key: "settings.view", category: "Administration", description: "View operational need, scoring weights and constraint rules", roles: ["Administrator"] },
  { key: "settings.manage", category: "Administration", description: "Change operational need, scoring weights, constraint rules, availability and eligibility", roles: ["Administrator"] },
  // Workforce development
  { key: "dashboard.view", category: "Workforce development", description: "View the operational overview dashboard", roles: ["Administrator", "Supervisor"] },
  { key: "competency.view", category: "Workforce development", description: "View every employee's competency levels and assessments", roles: ["Supervisor"] },
  { key: "competency.set_target", category: "Workforce development", description: "Set target competency levels", roles: ["Supervisor"] },
  { key: "competency.assess", category: "Workforce development", description: "Record competency assessments", roles: ["Supervisor"] },
  { key: "gaps.view", category: "Workforce development", description: "View skill gaps and backup risk", roles: ["Supervisor"] },
  { key: "planning.view", category: "Workforce development", description: "View monthly training and job-rotation recommendations", roles: ["Administrator", "Supervisor"] },
  { key: "planning.generate", category: "Workforce development", description: "Generate monthly recommendations", roles: ["Supervisor"] },
  { key: "planning.decide", category: "Workforce development", description: "Approve, modify or reject recommendations", roles: ["Supervisor"] },
  { key: "execution.manage", category: "Workforce development", description: "Record execution status and reassessments", roles: ["Supervisor"] },
  { key: "reports.view", category: "Workforce development", description: "View and print progress reports", roles: ["Administrator", "Supervisor"] },
  // Self-service
  { key: "self.view", category: "Self-service", description: "Use the self-service pages for one's own records", roles: ["Employee"] },
  // Privacy & compliance
  { key: "privacy.manage", category: "Administration", description: "Review and process data-deletion and privacy requests", roles: ["Administrator"] },
] as const satisfies readonly { key: string; category: string; description: string; roles: readonly RoleName[] }[];

export type PermissionKey = (typeof PERMISSIONS)[number]["key"];
export const PERMISSION_KEYS = PERMISSIONS.map((p) => p.key) as PermissionKey[];

/** Permissions the Administrator role can never lose, so nobody can be locked out. */
export const LOCKED_FOR_ADMIN: PermissionKey[] = ["users.view", "users.manage", "roles.manage"];

/**
 * Writes the catalogue and, if no grants exist yet, the default grants. Safe to run on every start. Runs in its own
 * transaction, or inside the caller's (`tx`, used by the first-Administrator bootstrap).
 */
export async function ensurePermissions(tx?: Prisma.TransactionClient): Promise<void> {
  if (!tx) return prisma.$transaction((t: Prisma.TransactionClient): Promise<void> => ensurePermissions(t));
  const db = tx;
  for (const [i, p] of PERMISSIONS.entries())
    await db.permission.upsert({
      where: { permissionKey: p.key },
      update: { category: p.category, description: p.description, sortOrder: i },
      create: { permissionKey: p.key, category: p.category, description: p.description, sortOrder: i },
    });
  await db.permission.deleteMany({ where: { permissionKey: { notIn: PERMISSION_KEYS } } });

  const roles = await db.role.findMany();
  if (roles.length === 0) return; // database not seeded yet

  if ((await db.rolePermission.count()) === 0) {
    const data = roles.flatMap((role) =>
      PERMISSIONS.filter((p) => (p.roles as readonly string[]).includes(role.roleName)).map((p) => ({
        roleId: role.roleId,
        permissionKey: p.key,
      })),
    );
    await db.rolePermission.createMany({ data });
    logger.info("default permission grants created", { roles: roles.length });
  }

  // Re-apply the locked Administrator permissions in case they were removed directly in the database.
  const admin = roles.find((r) => r.roleName === "Administrator");
  if (admin) {
    await db.rolePermission.createMany({
      data: LOCKED_FOR_ADMIN.map((permissionKey) => ({ roleId: admin.roleId, permissionKey })),
      skipDuplicates: true,
    });
  }
}
