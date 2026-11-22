// Integration tests for the read-only planning-engine endpoints. Runs only against planner_test
// (test-setup.ts refuses any other database).
import { afterAll, beforeAll, beforeEach, describe, expect, it } from "vitest";
import request from "supertest";
import { createApp } from "../app.js";
import { cleanTestData, seedTestData, setupTestDatabase, testPrisma, type TestSeed } from "../test-setup.js";

const app = createApp();
let seed: TestSeed;
let employee3: { employeeId: number };

const get = (url: string, token: string) => request(app).get(url).set("Cookie", `jrp_session=${token}`);

/** The documented CONSTRAINT_RULE set (mapping §9.5) without certification-required processes. */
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

/**
 * Alpha (min 2, crit 3) and Beta (min 1, crit 4); levels follow the first two columns of FYP1 Table 3.1.
 * E1: Alpha 3/4, Beta 2/3 · E2: Alpha 4/4, Beta 1/3 · E3: Alpha 2/3, Beta 3/3 · inactive: Alpha 3/3.
 */
async function seedPlanningData() {
  await testPrisma.permission.createMany({
    data: [
      { permissionKey: "gaps.view", category: "Workforce development", description: "View gaps", sortOrder: 2 },
      { permissionKey: "planning.view", category: "Workforce development", description: "View plans", sortOrder: 3 },
    ],
  });
  await testPrisma.rolePermission.createMany({
    data: [
      { roleId: seed.viewerRole.roleId, permissionKey: "gaps.view" },
      { roleId: seed.viewerRole.roleId, permissionKey: "planning.view" },
      { roleId: seed.adminRole.roleId, permissionKey: "gaps.view" },
    ],
  });
  employee3 = await testPrisma.employee.create({ data: { departmentId: seed.dept.departmentId, name: "Dana Test", isActive: true } });
  const [a, b] = [seed.process1.processId, seed.process2.processId];
  const [e1, e2, e3, ex] = [seed.employee1.employeeId, seed.employee2.employeeId, employee3.employeeId, seed.inactiveEmployee.employeeId];
  const levels: [number, number, number, number][] = [
    [e1, a, 3, 4], [e1, b, 2, 3],
    [e2, a, 4, 4], [e2, b, 1, 3],
    [e3, a, 2, 3], [e3, b, 3, 3],
    [ex, a, 3, 3],
  ];
  for (const [employeeId, processId, currentLevel, targetLevel] of levels) {
    const c = await testPrisma.competency.create({ data: { employeeId, processId, currentLevel, targetLevel } });
    await testPrisma.competencyAssessment.create({
      data: { competencyId: c.competencyId, assessedByUserId: seed.admin.userId, assessedLevel: currentLevel, assessedDate: new Date("2026-12-31") },
    });
  }
  await testPrisma.employeeAvailability.createMany({
    data: [e1, e2, e3].map((employeeId) => ({ employeeId, planningPeriod: "2027-01", shiftIdentifier: "A", availabilityStatus: "available" })),
  });
  await testPrisma.operationalNeed.createMany({
    data: [
      { processId: a, planningPeriod: "2027-01", needLevel: 3 },
      { processId: b, planningPeriod: "2027-01", needLevel: 4 },
    ],
  });
  await testPrisma.constraintRule.createMany({ data: RULES.map((r) => ({ ...r, isActive: true })) });
  await testPrisma.scoringConfiguration.create({
    data: { weightGap: 0.35, weightBackupRisk: 0.3, weightCriticality: 0.2, weightNeed: 0.15, normalizationMethod: "min_max", effectiveDate: new Date("2027-01-01") },
  });
}

async function workflowCounts() {
  return Promise.all([
    testPrisma.candidateAction.count(),
    testPrisma.actionConstraintCheck.count(),
    testPrisma.monthlyPlan.count(),
    testPrisma.monthlyPlanItem.count(),
    testPrisma.supervisorDecision.count(),
    testPrisma.executionRecord.count(),
    testPrisma.competency.count(),
    testPrisma.competencyAssessment.count(),
  ]);
}

beforeAll(async () => {
  await setupTestDatabase();
});

beforeEach(async () => {
  await cleanTestData();
  seed = await seedTestData();
  await seedPlanningData();
});

afterAll(async () => {
  await testPrisma.$disconnect();
});

const ENDPOINTS = ["/api/analysis/skill-gaps", "/api/analysis/coverage/2027-01", "/api/planning/preview/2027-01"];

describe("authentication and RBAC", () => {
  it.each(ENDPOINTS)("%s rejects unauthenticated requests", async (url) => {
    expect((await request(app).get(url)).status).toBe(401);
  });

  it.each(ENDPOINTS)("%s rejects a role without the permission", async (url) => {
    expect((await get(url, seed.noPermsToken)).status).toBe(403);
  });

  it("allows gaps.view to read analysis but not the planning preview", async () => {
    expect((await get("/api/analysis/skill-gaps", seed.adminToken)).status).toBe(200);
    expect((await get("/api/analysis/coverage/2027-01", seed.adminToken)).status).toBe(200);
    expect((await get("/api/planning/preview/2027-01", seed.adminToken)).status).toBe(403);
  });

  it("validates the period parameter", async () => {
    expect((await get("/api/analysis/coverage/2027-13", seed.viewerToken)).status).toBe(400);
    expect((await get("/api/planning/preview/January", seed.viewerToken)).status).toBe(400);
  });
});

describe("GET /api/analysis/skill-gaps", () => {
  it("returns gaps for active employees only, with the report contract", async () => {
    const res = await get("/api/analysis/skill-gaps", seed.viewerToken);
    expect(res.status).toBe(200);
    expect(Object.keys(res.body).sort()).toEqual(["level0Policy", "qualifiedThreshold", "rows", "summary", "warnings"]);
    expect(res.body.rows).toHaveLength(6);
    expect(res.body.rows.some((r: { employeeId: number }) => r.employeeId === seed.inactiveEmployee.employeeId)).toBe(false);
    expect(res.body.summary).toMatchObject({ openGaps: 4, totalGapLevels: 5, plannableGaps: 4, inactiveSkipped: 1 });
    expect(Object.keys(res.body.rows[0]).sort()).toEqual(
      ["assessed", "assessmentCount", "criticalityRating", "currentLevel", "employeeId", "employeeName", "explanation", "flags", "gap", "latestAssessmentDate", "plannable", "processBelowMinimum", "processId", "processName", "targetLevel"].sort(),
    );
    expect(res.body.rows[0]).toMatchObject({ employeeName: "Alice Test", latestAssessmentDate: "2026-12-31", assessed: true });
  });

  it("does not plan a never-assessed level-0 pair (U-01)", async () => {
    const extra = await testPrisma.process.create({
      data: { departmentId: seed.dept.departmentId, name: "Process Delta", minQualifiedOperators: 1, criticalityRating: 2, isActive: true },
    });
    await testPrisma.competency.create({ data: { employeeId: seed.employee1.employeeId, processId: extra.processId, currentLevel: 0, targetLevel: 2 } });
    const res = await get("/api/analysis/skill-gaps", seed.viewerToken);
    const row = res.body.rows.find((r: { processId: number }) => r.processId === extra.processId);
    expect(row).toMatchObject({ gap: 2, plannable: false, assessed: false, flags: ["not_assessed", "level0_policy_unresolved"] });
    expect(res.body.warnings.map((w: { code: string }) => w.code)).toContain("level0_policy_unresolved");
  });

  it("uses the provisional threshold, with a warning, when no rule is configured", async () => {
    await testPrisma.constraintRule.deleteMany({ where: { constraintType: "qualified_threshold" } });
    const res = await get("/api/analysis/skill-gaps", seed.viewerToken);
    expect(res.body.qualifiedThreshold).toBe(3);
    expect(res.body.warnings.map((w: { code: string }) => w.code)).toContain("provisional_threshold");
  });
});

describe("GET /api/analysis/coverage/:period", () => {
  it("returns baseline and monthly coverage per active process", async () => {
    const res = await get("/api/analysis/coverage/2027-01", seed.viewerToken);
    expect(res.status).toBe(200);
    const [alpha, beta] = res.body.processes;
    expect(res.body.processes).toHaveLength(2);
    expect(alpha.baseline).toEqual({ qualifiedCount: 2, deficit: 0, surplus: 0, status: "at_minimum", atBackupRisk: false });
    expect(beta.baseline.qualifiedCount).toBe(1);
    expect(alpha.monthly).toMatchObject({ period: "2027-01", qualifiedCount: 2, missingCount: 0 });
    expect(alpha.qualified.map((m: { employeeId: number }) => m.employeeId)).toEqual([seed.employee2.employeeId, seed.employee1.employeeId]);
  });

  it("counts nobody as available in a month without availability", async () => {
    const res = await get("/api/analysis/coverage/2027-02", seed.viewerToken);
    expect(res.body.processes.every((p: { monthly: { qualifiedCount: number } }) => p.monthly.qualifiedCount === 0)).toBe(true);
    expect(res.body.processes[0].baseline.qualifiedCount).toBe(2);
    expect(res.body.warnings.map((w: { code: string }) => w.code)).toContain("no_availability_data");
  });
});

describe("GET /api/planning/preview/:period", () => {
  it("returns the ranked, constraint-checked recommendations", async () => {
    const res = await get("/api/planning/preview/2027-01", seed.viewerToken);
    expect(res.status).toBe(200);
    expect(res.body.provisional).toBe(true);
    expect(res.body.summary).toEqual({
      openGaps: 4,
      plannableGaps: 4,
      candidates: 8,
      feasible: 3,
      selected: 2,
      rejectedAtFeasibility: 5,
      rejectedAtSelection: 1,
      actionLimit: 3,
      limitReached: false,
    });
    const [e1, e2, e3, a] = [seed.employee1.employeeId, seed.employee2.employeeId, employee3.employeeId, seed.process1.processId];
    expect(res.body.recommendations.map((r: { candidateId: string; trainer: { employeeId: number } | null }) => [r.candidateId, r.trainer?.employeeId ?? null])).toEqual([
      [`${e1}-${a}-job_rotation`, null],
      [`${e3}-${a}-training`, e2],
    ]);
    expect(res.body.config).toMatchObject({ scoringConfigId: expect.any(Number), normalizationMethod: "min_max", weights: { skillGap: 0.35 } });
  });

  it("keeps the candidate contract with score breakdown, H1–H7 checks and explanation", async () => {
    const res = await get("/api/planning/preview/2027-01", seed.viewerToken);
    const top = res.body.recommendations[0];
    expect(Object.keys(top).sort()).toEqual(
      ["actionType", "candidateId", "checks", "currentLevel", "decision", "employeeId", "employeeName", "explanation", "feasible", "gap", "priorityRank", "priorityScore", "processId", "processName", "score", "targetLevel", "trainer"].sort(),
    );
    expect(top.checks.map((c: { ruleId: string }) => c.ruleId)).toEqual(["H1", "H2", "H3", "H4", "H5", "H6", "H7"]);
    expect(Object.keys(top.score).sort()).toEqual(["backupRisk", "configId", "criticality", "normalizationMethod", "operationalNeed", "skillGap", "total"]);
    expect(top.explanation.length).toBeGreaterThanOrEqual(5);
    const rejected = res.body.rejected.find((r: { decision: { stage: string } }) => r.decision.stage === "feasibility");
    expect(rejected.decision.reasons[0]).toMatch(/^H\d: /);
  });

  it("is read-only and deterministic", async () => {
    const before = await workflowCounts();
    const first = await get("/api/planning/preview/2027-01", seed.viewerToken);
    const second = await get("/api/planning/preview/2027-01", seed.viewerToken);
    expect(second.body).toEqual(first.body);
    expect(await workflowCounts()).toEqual(before);
  });

  it("answers 422 when no scoring configuration is in force", async () => {
    const res = await get("/api/planning/preview/2026-12", seed.viewerToken);
    expect(res.status).toBe(422);
    expect(res.body.error).toContain("No scoring configuration is in force for 2026-12");
  });

  it("answers 422 for invalid stored weights", async () => {
    await testPrisma.scoringConfiguration.create({
      data: { weightGap: 0.4, weightBackupRisk: 0.3, weightCriticality: 0.2, weightNeed: 0.15, normalizationMethod: "min_max", effectiveDate: new Date("2027-01-01") },
    });
    const res = await get("/api/planning/preview/2027-01", seed.viewerToken);
    expect(res.status).toBe(422);
    expect(res.body.error).toBe("Scoring weights must sum to 1.");
  });

  it("answers 422 for a malformed rule parameter but keeps gap analysis available", async () => {
    await testPrisma.constraintRule.updateMany({ where: { constraintType: "prerequisite_level" }, data: { parameterValue: "two" } });
    const preview = await get("/api/planning/preview/2027-01", seed.viewerToken);
    expect(preview.status).toBe(422);
    expect(preview.body.error).toContain("Prerequisite level");
    expect((await get("/api/analysis/skill-gaps", seed.viewerToken)).status).toBe(200);
  });

  it.each(["process_restriction", "availability", "minimum_coverage", "shift_compatibility", "mentor_level", "prerequisite_level"])(
    "fails closed (422) when the essential %s rule is switched off, and gap and coverage analysis stay available",
    async (type) => {
      await testPrisma.constraintRule.updateMany({ where: { constraintType: type }, data: { isActive: false } });
      const res = await get("/api/planning/preview/2027-01", seed.viewerToken);
      expect(res.status).toBe(422);
      expect(res.body.error).toContain("Planning configuration needs attention");
      expect(res.body.error).toContain("is switched off");
      expect(res.body.error).toContain(type);
      expect(res.body.recommendations).toBeUndefined();
      expect((await get("/api/analysis/skill-gaps", seed.viewerToken)).status).toBe(200);
      expect((await get("/api/analysis/coverage/2027-01", seed.viewerToken)).status).toBe(200);
    },
  );

  it("fails closed (422) when an essential rule is missing, listing every problem without internal detail", async () => {
    await testPrisma.constraintRule.deleteMany({ where: { constraintType: { in: ["availability", "shift_compatibility"] } } });
    const res = await get("/api/planning/preview/2027-01", seed.viewerToken);
    expect(res.status).toBe(422);
    expect(res.body.error).toContain("H3");
    expect(res.body.error).toContain("H5");
    expect(res.body.error).toContain("is missing");
    expect(res.body.error).not.toMatch(/prisma|postgres|password|secret|stack/i);
  });

  it("fails closed (422) for an invalid availability policy parameter", async () => {
    await testPrisma.constraintRule.updateMany({ where: { constraintType: "availability" }, data: { parameterValue: "partial:maybe" } });
    const res = await get("/api/planning/preview/2027-01", seed.viewerToken);
    expect(res.status).toBe(422);
    expect(res.body.error).toContain("partial:training_only");
  });

  it("does not refuse the preview when no process-specific certification rule exists", async () => {
    await testPrisma.constraintRule.deleteMany({ where: { constraintType: "safety_certification" } });
    const res = await get("/api/planning/preview/2027-01", seed.viewerToken);
    expect(res.status).toBe(200);
    expect(res.body.warnings.map((w: { code: string }) => w.code)).toContain("rule_not_configured");
  });

  it("refuses when a process-specific certification rule has been switched off", async () => {
    await testPrisma.constraintRule.create({
      data: { constraintType: "safety_certification", description: "cert", parameterValue: String(seed.process1.processId), isActive: false },
    });
    const res = await get("/api/planning/preview/2027-01", seed.viewerToken);
    expect(res.status).toBe(422);
    expect(res.body.error).toContain("certification rule");
    expect(res.body.error).toContain("switched off");
  });

  it("applies the provisional trainer capacity of 2 and says so when no mentor_capacity rule exists", async () => {
    const res = await get("/api/planning/preview/2027-01", seed.viewerToken);
    expect(res.status).toBe(200);
    expect(res.body.config.rules.trainer.maxLearnersPerTrainer).toBe(2);
    const warning = res.body.warnings.find((w: { code: string }) => w.code === "provisional_mentor_capacity");
    expect(warning.message).toContain("2 learners per trainer per planning month");
    expect(warning.message).toContain("pending HICOM");
  });

  it.each([1, 2, 3])("reads a configured trainer capacity of %i from the mentor_capacity rule", async (capacity) => {
    await testPrisma.constraintRule.create({ data: { constraintType: "mentor_capacity", description: "capacity", parameterValue: String(capacity), isActive: true } });
    const res = await get("/api/planning/preview/2027-01", seed.viewerToken);
    expect(res.status).toBe(200);
    expect(res.body.config.rules.trainer.maxLearnersPerTrainer).toBe(capacity);
    expect(res.body.warnings.map((w: { code: string }) => w.code)).not.toContain("provisional_mentor_capacity");
  });

  it.each(["0", "1001", "1.5", "many"])("answers 422 for the invalid stored trainer capacity %j", async (value) => {
    await testPrisma.constraintRule.create({ data: { constraintType: "mentor_capacity", description: "capacity", parameterValue: value, isActive: true } });
    const res = await get("/api/planning/preview/2027-01", seed.viewerToken);
    expect(res.status).toBe(422);
    expect(res.body.error).toContain("Trainer capacity");
  });

  it("returns identical preview output on repeated requests", async () => {
    const [x, y] = [await get("/api/planning/preview/2027-01", seed.viewerToken), await get("/api/planning/preview/2027-01", seed.viewerToken)];
    expect(JSON.stringify(x.body)).toBe(JSON.stringify(y.body));
  });
});
