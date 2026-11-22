// Default permissions per role (D-34), mirroring apps/api/src/lib/permissions.ts.
// Used only by the in-browser mock (VITE_AUTH_MODE=mock); with the real API the
// signed-in user's permissions come from the server.
import type { PermissionKey, RoleName } from "@job-planner/shared";

export const DEFAULT_ROLE_PERMISSIONS: Record<RoleName, PermissionKey[]> = {
  Administrator: [
    "users.view",
    "users.manage",
    "roles.manage",
    "master_data.view",
    "master_data.manage",
    "settings.view",
    "settings.manage",
    "dashboard.view",
    "planning.view",
    "reports.view",
  ],
  Supervisor: [
    "master_data.view",
    "dashboard.view",
    "competency.view",
    "competency.set_target",
    "competency.assess",
    "gaps.view",
    "planning.view",
    "planning.generate",
    "planning.decide",
    "execution.manage",
    "reports.view",
  ],
  Employee: ["self.view"],
};

/** Catalogue for the mock only (the real list comes from GET /api/permissions). */
export const MOCK_PERMISSION_CATALOGUE: { permissionKey: PermissionKey; category: string; description: string }[] = [
  { permissionKey: "users.view", category: "Administration", description: "View user accounts" },
  { permissionKey: "users.manage", category: "Administration", description: "Create, edit and deactivate user accounts; reset passwords" },
  { permissionKey: "roles.manage", category: "Administration", description: "Change the permissions of each role" },
  { permissionKey: "master_data.view", category: "Administration", description: "View departments, employees, processes and workstations" },
  { permissionKey: "master_data.manage", category: "Administration", description: "Create, edit and deactivate master data" },
  { permissionKey: "settings.view", category: "Administration", description: "View operational need, scoring weights and constraint rules" },
  { permissionKey: "settings.manage", category: "Administration", description: "Change operational need, scoring weights, constraint rules, availability and eligibility" },
  { permissionKey: "dashboard.view", category: "Workforce development", description: "View the operational overview dashboard" },
  { permissionKey: "competency.view", category: "Workforce development", description: "View every employee's competency levels and assessments" },
  { permissionKey: "competency.set_target", category: "Workforce development", description: "Set target competency levels" },
  { permissionKey: "competency.assess", category: "Workforce development", description: "Record competency assessments" },
  { permissionKey: "gaps.view", category: "Workforce development", description: "View skill gaps and backup risk" },
  { permissionKey: "planning.view", category: "Workforce development", description: "View monthly training and job-rotation recommendations" },
  { permissionKey: "planning.generate", category: "Workforce development", description: "Generate monthly recommendations" },
  { permissionKey: "planning.decide", category: "Workforce development", description: "Approve, modify or reject recommendations" },
  { permissionKey: "execution.manage", category: "Workforce development", description: "Record execution status and reassessments" },
  { permissionKey: "reports.view", category: "Workforce development", description: "View and print progress reports" },
  { permissionKey: "self.view", category: "Self-service", description: "Use the self-service pages for one's own records" },
];
