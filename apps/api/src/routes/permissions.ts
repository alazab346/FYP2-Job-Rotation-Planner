// Roles & permissions (D-34): the Administrator decides what each role may do.
import { Router } from "express";
import { z } from "zod";
import { HttpError } from "../lib/http-error.js";
import { LOCKED_FOR_ADMIN, PERMISSION_KEYS, type PermissionKey } from "../lib/permissions.js";
import { prisma } from "../lib/prisma.js";
import { idParam } from "../lib/validation.js";
import { requireAuth, requirePermission } from "../middleware/auth.js";

export const permissionsRouter = Router();
const canManage = [requireAuth, requirePermission("roles.manage")];

/** GET /api/permissions: the catalogue plus each role's grants. */
permissionsRouter.get("/permissions", ...canManage, async (_req, res) => {
  const [permissions, roles] = await Promise.all([
    prisma.permission.findMany({ orderBy: { sortOrder: "asc" } }),
    prisma.role.findMany({ orderBy: { roleId: "asc" }, include: { permissions: { select: { permissionKey: true } } } }),
  ]);
  res.json({
    permissions: permissions.map((p) => ({
      permissionKey: p.permissionKey,
      category: p.category,
      description: p.description,
    })),
    roles: roles.map((r) => ({
      roleId: r.roleId,
      roleName: r.roleName,
      permissionKeys: r.permissions.map((p) => p.permissionKey).sort(),
      lockedKeys: r.roleName === "Administrator" ? LOCKED_FOR_ADMIN : [],
    })),
  });
});

const grantsInput = z.object({
  permissionKeys: z.array(z.enum(PERMISSION_KEYS as [PermissionKey, ...PermissionKey[]])).max(PERMISSION_KEYS.length),
});

/** PUT /api/roles/:roleId/permissions: replaces the role's grants. Takes effect on the next request. */
permissionsRouter.put("/roles/:roleId/permissions", ...canManage, async (req, res) => {
  const roleId = idParam(req.params.roleId);
  const keys = [...new Set(grantsInput.parse(req.body).permissionKeys)];
  const role = await prisma.role.findUnique({ where: { roleId } });
  if (!role) throw new HttpError(404, "Role not found.");

  if (role.roleName === "Administrator") {
    const missing = LOCKED_FOR_ADMIN.filter((k) => !keys.includes(k));
    if (missing.length)
      throw new HttpError(409, `The Administrator role must keep: ${missing.join(", ")} (so nobody is locked out).`);
  }

  await prisma.$transaction([
    prisma.rolePermission.deleteMany({ where: { roleId } }),
    prisma.rolePermission.createMany({ data: keys.map((permissionKey) => ({ roleId, permissionKey })) }),
  ]);
  res.json({ roleId, roleName: role.roleName, permissionKeys: keys.sort() });
});
