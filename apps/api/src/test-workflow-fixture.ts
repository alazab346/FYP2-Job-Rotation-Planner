// Shared fixture for the Phase 3 integration tests (execution, analytics, self-service). Runs only against
// planner_test through test-setup.ts. Same synthetic data as the Phase 2 workflow tests: the engine selects
// #1 E1 → Alpha job rotation and #2 E3 → Alpha training with E2. Baseline assessments are dated in the past so a
// reassessment can be dated today.
import request from "supertest";
import { expect } from "vitest";
import type { createApp } from "./app.js";
import { testPrisma, type TestSeed } from "./test-setup.js";
import { todayIso } from "./lib/dates.js";

export const BASELINE_DATE = "2026-01-15";
export const PERIOD = "2027-01";
export const today = () => todayIso();
export const daysAgo = (n: number) => {
  const d = new Date(`${today()}T00:00:00Z`);
  d.setUTCDate(d.getUTCDate() - n);
  return d.toISOString().slice(0, 10);
};

const RULES = [
  { constraintType: "qualified_threshold", description: "θ", parameterValue: "3" },
  { constraintType: "process_restriction", description: "restriction", parameterValue: null },
  { constraintType: "prerequisite_level", description: "prerequisite", parameterValue: "2" },
  { constraintType: "availability", description: "availability", parameterValue: "partial:training_only" },
  { constraintType: "minimum_coverage", description: "coverage", parameterValue: null },
  { constraintType: "shift_compatibility", description: "shift", parameterValue: null },
  { constraintType: "mentor_level", description: "mentor", parameterValue: "4" },
  { constraintType: "action_count_limit", description: "limit", parameterValue: "3" },
];

const PERMISSIONS = [
  "planning.view",
  "planning.generate",
  "planning.decide",
  "execution.manage",
  "competency.assess",
  "competency.view",
  "gaps.view",
  "dashboard.view",
  "reports.view",
  "self.view",
];

export interface WorkflowIds {
  e1: number;
  e2: number;
  e3: number;
  a: number;
  b: number;
}

/**
 * Supervisor (viewer): planning, execution, assessment and reporting. Administrator: planning.view, dashboard.view,
 * reports.view only. Employee (noPerms user): self.view, linked to E1.
 */
export async function seedWorkflow(seed: TestSeed): Promise<WorkflowIds> {
  await testPrisma.permission.createMany({
    data: PERMISSIONS.map((permissionKey, i) => ({ permissionKey, category: "Workforce development", description: permissionKey, sortOrder: 10 + i })),
  });
  const grant = (roleId: number, keys: string[]) => keys.map((permissionKey) => ({ roleId, permissionKey }));
  await testPrisma.rolePermission.createMany({
    data: [
      ...grant(seed.viewerRole.roleId, PERMISSIONS.filter((k) => k !== "self.view")),
      ...grant(seed.adminRole.roleId, ["planning.view", "dashboard.view", "reports.view"]),
      ...grant(seed.employeeRole.roleId, ["self.view"]),
    ],
  });
  const employee3 = await testPrisma.employee.create({ data: { departmentId: seed.dept.departmentId, name: "Dana Test", isActive: true } });
  const ids = { e1: seed.employee1.employeeId, e2: seed.employee2.employeeId, e3: employee3.employeeId, a: seed.process1.processId, b: seed.process2.processId };
  await testPrisma.employee.update({ where: { employeeId: ids.e1 }, data: { userId: seed.noPerms.userId } });
  const levels: [number, number, number, number][] = [
    [ids.e1, ids.a, 3, 4], [ids.e1, ids.b, 2, 3],
    [ids.e2, ids.a, 4, 4], [ids.e2, ids.b, 1, 3],
    [ids.e3, ids.a, 2, 3], [ids.e3, ids.b, 3, 3],
  ];
  for (const [employeeId, processId, currentLevel, targetLevel] of levels) {
    const c = await testPrisma.competency.create({ data: { employeeId, processId, currentLevel, targetLevel } });
    await testPrisma.competencyAssessment.create({
      data: { competencyId: c.competencyId, assessedByUserId: seed.viewer.userId, assessedLevel: currentLevel, assessedDate: new Date(`${BASELINE_DATE}T00:00:00Z`) },
    });
  }
  await testPrisma.employeeAvailability.createMany({
    data: [ids.e1, ids.e2, ids.e3].map((employeeId) => ({ employeeId, planningPeriod: PERIOD, shiftIdentifier: "A", availabilityStatus: "available" })),
  });
  await testPrisma.operationalNeed.createMany({
    data: [
      { processId: ids.a, planningPeriod: PERIOD, needLevel: 3 },
      { processId: ids.b, planningPeriod: PERIOD, needLevel: 4 },
    ],
  });
  await testPrisma.constraintRule.createMany({ data: RULES.map((r) => ({ ...r, isActive: true })) });
  await testPrisma.scoringConfiguration.create({
    data: { weightGap: 0.35, weightBackupRisk: 0.3, weightCriticality: 0.2, weightNeed: 0.15, normalizationMethod: "min_max", effectiveDate: new Date("2027-01-01") },
  });
  return ids;
}

type App = ReturnType<typeof createApp>;

export function client(app: App, defaultToken: string) {
  const auth = (r: request.Test, token: string) => r.set("Cookie", `jrp_session=${token}`);
  return {
    get: (url: string, token = defaultToken) => auth(request(app).get(url), token),
    post: (url: string, body: object, token = defaultToken) => auth(request(app).post(url).send(body), token),
    patch: (url: string, body: object, token = defaultToken) => auth(request(app).patch(url).send(body), token),
  };
}

export interface PlanItemRef {
  planItemId: number;
  version: number;
}

/** Saves the January draft, decides both actions (approve or reject) and finalises it. Returns the plan id and items. */
export async function finalizedPlan(app: App, token: string, decisions: ("approve" | "reject")[] = ["approve", "approve"]) {
  const c = client(app, token);
  const saved = await c.post("/api/monthly-plans", { period: PERIOD });
  expect(saved.status).toBe(201);
  const planId: number = saved.body.monthlyPlanId;
  const items: PlanItemRef[] = saved.body.items;
  for (const [i, d] of decisions.entries()) {
    const body = d === "approve" ? { decision: "approve" } : { decision: "reject", reason: "Rejected for the execution tests" };
    const res = await c.post(`/api/monthly-plans/${planId}/items/${items[i].planItemId}/decisions`, { ...body, expectedVersion: items[i].version });
    expect(res.status).toBe(200);
  }
  const version = (await c.get(`/api/monthly-plans/${planId}`)).body.version;
  const fin = await c.post(`/api/monthly-plans/${planId}/finalize`, { expectedVersion: version });
  expect(fin.status).toBe(200);
  return { planId, planItemIds: items.map((i) => i.planItemId) };
}
