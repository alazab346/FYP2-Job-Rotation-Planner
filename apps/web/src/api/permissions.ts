// Roles & permissions (D-34) through the real API, or an in-memory mock when
// VITE_AUTH_MODE=mock (mock changes reset on reload).
import type { PermissionInfo, PermissionKey, RoleName, RolePermissions } from "@job-planner/shared";
import { authMode } from "./auth";
import { apiRequest } from "./http";
import { DEFAULT_ROLE_PERMISSIONS, MOCK_PERMISSION_CATALOGUE } from "@/lib/permissions";

export interface PermissionsOverview {
  permissions: PermissionInfo[];
  roles: RolePermissions[];
}

const real = authMode === "api";
const LOCKED: PermissionKey[] = ["users.view", "users.manage", "roles.manage"];
const mockRoles: RolePermissions[] = (["Administrator", "Supervisor", "Employee"] as RoleName[]).map((roleName, i) => ({
  roleId: i + 1,
  roleName,
  permissionKeys: [...DEFAULT_ROLE_PERMISSIONS[roleName]],
  lockedKeys: roleName === "Administrator" ? LOCKED : [],
}));

export const getPermissions = (): Promise<PermissionsOverview> =>
  real
    ? apiRequest<PermissionsOverview>("/permissions")
    : Promise.resolve(structuredClone({ permissions: MOCK_PERMISSION_CATALOGUE, roles: mockRoles }));

export function saveRolePermissions(roleId: number, permissionKeys: PermissionKey[]) {
  if (real) return apiRequest<RolePermissions>(`/roles/${roleId}/permissions`, { method: "PUT", body: { permissionKeys } });
  const role = mockRoles.find((r) => r.roleId === roleId);
  if (!role) return Promise.reject(new Error("Role not found."));
  const missing = role.lockedKeys.filter((k) => !permissionKeys.includes(k));
  if (missing.length) return Promise.reject(new Error(`The Administrator role must keep: ${missing.join(", ")}.`));
  role.permissionKeys = [...permissionKeys];
  return Promise.resolve(structuredClone(role));
}
