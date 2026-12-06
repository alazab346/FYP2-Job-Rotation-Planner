import { describe, expect, it } from "vitest";
import { REPORT_TAB_PERMISSIONS } from "./report-permissions";

describe("REPORT_TAB_PERMISSIONS", () => {
  it("progress requires no extra permission (reports.view is the page gate)", () => {
    expect(REPORT_TAB_PERMISSIONS["progress"]).toBeUndefined();
  });

  it("heatmap requires competency.view", () => {
    expect(REPORT_TAB_PERMISSIONS["heatmap"]).toBe("competency.view");
  });

  it("gaps requires gaps.view", () => {
    expect(REPORT_TAB_PERMISSIONS["gaps"]).toBe("gaps.view");
  });

  it("risk requires gaps.view", () => {
    expect(REPORT_TAB_PERMISSIONS["risk"]).toBe("gaps.view");
  });

  it("recommendations requires planning.view", () => {
    expect(REPORT_TAB_PERMISSIONS["recommendations"]).toBe("planning.view");
  });
});

describe("tab permission logic (pure simulation)", () => {
  function tabAllowed(tab: keyof typeof REPORT_TAB_PERMISSIONS, permissions: string[]): boolean {
    const perm = REPORT_TAB_PERMISSIONS[tab];
    return !perm || permissions.includes(perm);
  }

  it("Supervisor with all permissions can view every tab", () => {
    const supervisorPerms = ["competency.view", "gaps.view", "planning.view", "reports.view"];
    expect(tabAllowed("heatmap", supervisorPerms)).toBe(true);
    expect(tabAllowed("gaps", supervisorPerms)).toBe(true);
    expect(tabAllowed("risk", supervisorPerms)).toBe(true);
    expect(tabAllowed("recommendations", supervisorPerms)).toBe(true);
  });

  it("role without competency.view cannot view heatmap", () => {
    const perms = ["gaps.view", "planning.view", "reports.view"];
    expect(tabAllowed("heatmap", perms)).toBe(false);
    // other tabs unaffected
    expect(tabAllowed("gaps", perms)).toBe(true);
    expect(tabAllowed("risk", perms)).toBe(true);
    expect(tabAllowed("recommendations", perms)).toBe(true);
  });

  it("role without gaps.view cannot view gaps or risk", () => {
    const perms = ["competency.view", "planning.view", "reports.view"];
    expect(tabAllowed("gaps", perms)).toBe(false);
    expect(tabAllowed("risk", perms)).toBe(false);
    // heatmap is unaffected
    expect(tabAllowed("heatmap", perms)).toBe(true);
  });

  it("role without planning.view cannot view recommendations", () => {
    const perms = ["competency.view", "gaps.view", "reports.view"];
    expect(tabAllowed("recommendations", perms)).toBe(false);
    // other tabs unaffected
    expect(tabAllowed("heatmap", perms)).toBe(true);
    expect(tabAllowed("gaps", perms)).toBe(true);
  });

  it("progress tab is always allowed (no extra permission needed)", () => {
    expect(tabAllowed("progress", [])).toBe(true);
    expect(tabAllowed("progress", ["reports.view"])).toBe(true);
  });
});
