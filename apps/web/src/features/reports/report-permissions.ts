import type { PermissionKey } from "@job-planner/shared";

/** Extra permission each report tab requires beyond the page-level reports.view gate. */
export const REPORT_TAB_PERMISSIONS: Partial<Record<string, PermissionKey>> = {
  heatmap: "competency.view",
  gaps: "gaps.view",
  risk: "gaps.view",
  recommendations: "planning.view",
};
