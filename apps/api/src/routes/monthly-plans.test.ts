// Integration tests for saved monthly plans and Supervisor decisions (Phase 2). Runs only against planner_test
// (test-setup.ts refuses any other database).
import { afterAll, beforeAll, beforeEach, describe, expect, it } from "vitest";
import request from "supertest";
import { createApp } from "../app.js";
import { cleanTestData, seedTestData, setupTestDatabase, testPrisma, type TestSeed } from "../test-setup.js";

const app = createApp();
let seed: TestSeed;
let ids: { e1: number; e2: number; e3: number; a: number; b: number };

const auth = (r: request.Test, token: string) => r.set("Cookie", `jrp_session=${token}`);
const get = (url: string, token = seed.viewerToken) => auth(request(app).get(url), token);
const post = (url: string, body: object, token = seed.viewerToken) => auth(request(app).post(url).send(body), token);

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
 * Alpha (min 2, crit 3) and Beta (min 1, crit 4), as in the Phase 1 tests. The engine selects
 * #1 E1 → Alpha job rotation and #2 E3 → Alpha training with E2 (the only Alpha trainer).
 * E3 is Beta's only qualified backup, so releasing E3 for rotation fails H4.
 */
async function seedPlanningData() {
  await testPrisma.permission.createMany({
    data: [
      { permissionKey: "planning.view", category: "Workforce development", description: "View plans", sortOrder: 3 },
      { permissionKey: "planning.generate", category: "Workforce development", description: "Generate", sortOrder: 4 },
      { permissionKey: "planning.decide", category: "Workforce development", description: "Decide", sortOrder: 5 },
    ],
  });
  await testPrisma.rolePermission.createMany({
    data: [
      { roleId: seed.viewerRole.roleId, permissionKey: "planning.view" },
      { roleId: seed.viewerRole.roleId, permissionKey: "planning.generate" },
      { roleId: seed.viewerRole.roleId, permissionKey: "planning.decide" },
      { roleId: seed.adminRole.roleId, permissionKey: "planning.view" },
    ],
  });
  const employee3 = await testPrisma.employee.create({ data: { departmentId: seed.dept.departmentId, name: "Dana Test", isActive: true } });
  ids = { e1: seed.employee1.employeeId, e2: seed.employee2.employeeId, e3: employee3.employeeId, a: seed.process1.processId, b: seed.process2.processId };
  const { e1, e2, e3, a, b } = ids;
  const levels: [number, number, number, number][] = [
    [e1, a, 3, 4], [e1, b, 2, 3],
    [e2, a, 4, 4], [e2, b, 1, 3],
    [e3, a, 2, 3], [e3, b, 3, 3],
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

interface Item {
  planItemId: number;
  version: number;
  status: string;
  effectiveActionType: string;
  effectiveTrainer: { employeeId: number } | null;
  decisionCount: number;
  candidate: { candidateActionId: number; actionType: string; employeeId: number; trainer: { employeeId: number } | null; checks: { ruleId: string }[]; explanation: string[] };
  latestDecision: { decision: string; justification: string | null; revalidation: { feasible: boolean; reasons: string[] } | null } | null;
}
interface Detail {
  monthlyPlanId: number;
  version: number;
  status: string;
  items: Item[];
}

async function generate(body: object = { period: "2027-01" }): Promise<Detail> {
  const res = await post("/api/monthly-plans", body);
  expect(res.status).toBe(201);
  return res.body;
}
const decide = (planId: number, item: { planItemId: number; version: number }, body: object, token = seed.viewerToken) =>
  post(`/api/monthly-plans/${planId}/items/${item.planItemId}/decisions`, { expectedVersion: item.version, ...body }, token);
const detail = async (planId: number): Promise<Detail> => (await get(`/api/monthly-plans/${planId}`)).body;
const finalize = (planId: number, expectedVersion: number) => post(`/api/monthly-plans/${planId}/finalize`, { expectedVersion });
/** #1 rotation (E1 → Alpha), #2 training (E3 → Alpha with E2). */
const itemsOf = (plan: Detail) => ({ rotation: plan.items[0], training: plan.items[1] });
const counts = () =>
  Promise.all([
    testPrisma.monthlyPlan.count(),
    testPrisma.candidateAction.count(),
    testPrisma.actionConstraintCheck.count(),
    testPrisma.monthlyPlanItem.count(),
    testPrisma.supervisorDecision.count(),
  ]);
const capacityOne = () => testPrisma.constraintRule.create({ data: { constraintType: "mentor_capacity", description: "capacity", parameterValue: "1", isActive: true } });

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

describe("authentication, RBAC and validation", () => {
  it("rejects unauthenticated requests on every route", async () => {
    const calls = [
      request(app).get("/api/monthly-plans"),
      request(app).post("/api/monthly-plans").send({ period: "2027-01" }),
      request(app).get("/api/monthly-plans/1"),
      request(app).post("/api/monthly-plans/1/items/1/decisions").send({ decision: "approve", expectedVersion: 1 }),
      request(app).post("/api/monthly-plans/1/finalize").send({ expectedVersion: 1 }),
    ];
    for (const call of calls) expect((await call).status).toBe(401);
  });

  it("enforces planning.view, planning.generate and planning.decide separately", async () => {
    expect((await get("/api/monthly-plans", seed.noPermsToken)).status).toBe(403);
    expect((await post("/api/monthly-plans", { period: "2027-01" }, seed.adminToken)).status).toBe(403);
    const plan = await generate();
    expect((await get(`/api/monthly-plans/${plan.monthlyPlanId}`, seed.adminToken)).status).toBe(200);
    expect((await decide(plan.monthlyPlanId, plan.items[0], { decision: "approve" }, seed.adminToken)).status).toBe(403);
    expect((await post(`/api/monthly-plans/${plan.monthlyPlanId}/finalize`, { expectedVersion: 1 }, seed.adminToken)).status).toBe(403);
    expect((await counts())[4]).toBe(0);
  });

  it.each([[{}], [{ period: "2027-13" }], [{ period: "2027-01", extra: true }], [{ period: "2027-01", replaceDraft: "yes" }]])(
    "rejects the invalid generation body %j",
    async (body) => {
      expect((await post("/api/monthly-plans", body)).status).toBe(400);
    },
  );

  it("validates decision bodies before touching the plan", async () => {
    const plan = await generate();
    const url = `/api/monthly-plans/${plan.monthlyPlanId}/items/${plan.items[0].planItemId}/decisions`;
    const bad = [
      { decision: "approve" },
      { decision: "reject", expectedVersion: 1 },
      { decision: "reject", reason: "too short", expectedVersion: 1 },
      { decision: "modify", reason: "Needs a different action", expectedVersion: 1 },
      { decision: "approve", actionType: "training", expectedVersion: 1 },
      { decision: "modify", reason: "Rotate without a trainer", actionType: "job_rotation", trainerEmployeeId: ids.e2, expectedVersion: 1 },
      { decision: "delete", expectedVersion: 1 },
      { decision: "approve", expectedVersion: 0 },
      { decision: "approve", expectedVersion: 1, extra: 1 },
    ];
    for (const body of bad) expect((await post(url, body)).status).toBe(400);
    const tooShort = await post(url, { decision: "reject", reason: "short", expectedVersion: 1 });
    expect(tooShort.body.issues[0]).toMatchObject({ path: "reason", message: "Give a reason of at least 10 characters." });
    expect((await get("/api/monthly-plans/abc")).status).toBe(400);
    expect((await get("/api/monthly-plans/999999")).status).toBe(404);
    expect((await decide(999999, plan.items[0], { decision: "approve" })).status).toBe(404);
    expect((await get("/api/monthly-plans?limit=0")).status).toBe(400);
    expect((await get("/api/monthly-plans?status=approved")).status).toBe(400);
    expect((await counts())[4]).toBe(0);
  });

  it("refuses a decision on an item that belongs to another plan", async () => {
    const plan = await generate();
    await testPrisma.employeeAvailability.createMany({
      data: [ids.e1, ids.e2, ids.e3].map((employeeId) => ({ employeeId, planningPeriod: "2027-02", shiftIdentifier: "A", availabilityStatus: "available" })),
    });
    const other = await generate({ period: "2027-02" });
    expect((await decide(other.monthlyPlanId, plan.items[0], { decision: "approve" })).status).toBe(404);
  });
});

describe("draft generation and persistence (FR-34)", () => {
  it("saves the engine's recommendations as a draft with evidence, checks, scoring version and creator", async () => {
    const preview = (await get("/api/planning/preview/2027-01")).body;
    const plan = await generate();
    expect(plan).toMatchObject({ planningPeriod: "2027-01", status: "draft", version: 1, generatedBy: { userId: seed.viewer.userId, name: "Test Supervisor" } });
    expect(plan.items.map((i) => [i.candidate.employeeId, i.candidate.actionType, i.status, i.candidate.trainer?.employeeId ?? null])).toEqual([
      [ids.e1, "job_rotation", "pending", null],
      [ids.e3, "training", "pending", ids.e2],
    ]);
    expect((plan as unknown as { counts: object }).counts).toEqual({ total: 2, pending: 2, approved: 0, modified: 0, rejected: 0, needs_review: 0 });
    const top = plan.items[0].candidate as unknown as Record<string, unknown>;
    expect(Object.keys(top).sort()).toEqual(
      ["actionType", "candidateActionId", "checks", "currentLevel", "employeeId", "employeeName", "explanation", "feasible", "priorityRank", "priorityScore", "processId", "processName", "score", "selection", "targetLevel", "trainer"].sort(),
    );
    // Explanations, scores and checks are exactly the engine's (NFR-2).
    expect(plan.items[0].candidate.explanation).toEqual(preview.recommendations[0].explanation);
    expect(top.score).toEqual(preview.recommendations[0].score);
    expect(plan.items[0].candidate.checks).toEqual(preview.recommendations[0].checks);
    const body = (await get(`/api/monthly-plans/${plan.monthlyPlanId}`)).body;
    expect(body.notSelected).toHaveLength(preview.rejected.length);
    expect(body.notSelected[0].selection).toMatchObject({ status: "rejected", reasons: preview.rejected[0].decision.reasons });

    const [plans, candidates, checks, planItems, decisions] = await counts();
    expect([plans, candidates, planItems, decisions]).toEqual([1, preview.summary.candidates, 2, 0]);
    expect(checks).toBeGreaterThan(0);
    const row = await testPrisma.candidateAction.findUniqueOrThrow({ where: { candidateActionId: plan.items[0].candidate.candidateActionId } });
    expect(row.monthlyPlanId).toBe(plan.monthlyPlanId);
    expect(row).toMatchObject({ planningPeriod: "2027-01", currentLevel: 3, targetLevel: 4, actionType: "job_rotation" });
    expect(row.gapComponent).toBeCloseTo(preview.recommendations[0].score.skillGap.contribution);
    const check = await testPrisma.actionConstraintCheck.findFirstOrThrow({ where: { candidateActionId: row.candidateActionId } });
    expect(check.details).toMatch(/^H\d: /);
    expect((await testPrisma.monthlyPlan.findUniqueOrThrow({ where: { monthlyPlanId: plan.monthlyPlanId } })).configId).toBe(preview.config.scoringConfigId);
  });

  it("refuses a second draft for the same period unless asked to replace it, and keeps the replaced draft", async () => {
    const first = await generate();
    const again = await post("/api/monthly-plans", { period: "2027-01" });
    expect(again.status).toBe(409);
    expect(again.body.error).toContain("draft plan for 2027-01 already exists");
    const second = await generate({ period: "2027-01", replaceDraft: true });
    expect(second.monthlyPlanId).not.toBe(first.monthlyPlanId);
    const old = await testPrisma.monthlyPlan.findUniqueOrThrow({ where: { monthlyPlanId: first.monthlyPlanId } });
    expect(old).toMatchObject({ status: "superseded", activePeriod: null });
    expect(await testPrisma.candidateAction.count({ where: { monthlyPlanId: first.monthlyPlanId } })).toBeGreaterThan(0);
    const list = (await get("/api/monthly-plans?period=2027-01")).body;
    expect(list.items.map((p: { status: string }) => p.status)).toEqual(["draft", "superseded"]);
  });

  it("never regenerates a plan under review", async () => {
    const plan = await generate();
    await decide(plan.monthlyPlanId, plan.items[0], { decision: "reject", reason: "Not needed this month" });
    const res = await post("/api/monthly-plans", { period: "2027-01", replaceDraft: true });
    expect(res.status).toBe(409);
    expect(res.body.error).toContain("under review");
  });

  it("allows only one of two simultaneous generations for a period", async () => {
    const [x, y] = await Promise.all([post("/api/monthly-plans", { period: "2027-01" }), post("/api/monthly-plans", { period: "2027-01" })]);
    expect([x.status, y.status].sort()).toEqual([201, 409]);
    expect(await testPrisma.monthlyPlan.count()).toBe(1);
  });

  it("rolls back completely when saving fails part-way", async () => {
    await testPrisma.$executeRawUnsafe(`CREATE OR REPLACE FUNCTION fail_item_insert() RETURNS trigger AS $$ BEGIN RAISE EXCEPTION 'forced failure'; END $$ LANGUAGE plpgsql`);
    await testPrisma.$executeRawUnsafe(`CREATE TRIGGER fail_item_insert BEFORE INSERT ON monthly_plan_item FOR EACH ROW EXECUTE FUNCTION fail_item_insert()`);
    try {
      const res = await post("/api/monthly-plans", { period: "2027-01" });
      expect(res.status).toBe(500);
      expect(res.body.error).toBe("Something went wrong on the server.");
      expect(await counts()).toEqual([0, 0, 0, 0, 0]);
    } finally {
      await testPrisma.$executeRawUnsafe(`DROP TRIGGER IF EXISTS fail_item_insert ON monthly_plan_item`);
      await testPrisma.$executeRawUnsafe(`DROP FUNCTION IF EXISTS fail_item_insert()`);
    }
  });

  it("fails closed (422) on missing configuration and saves nothing", async () => {
    await testPrisma.constraintRule.updateMany({ where: { constraintType: "availability" }, data: { isActive: false } });
    const res = await post("/api/monthly-plans", { period: "2027-01" });
    expect(res.status).toBe(422);
    expect(res.body.error).toContain("H3");
    expect((await post("/api/monthly-plans", { period: "2026-12" })).status).toBe(422);
    expect(await counts()).toEqual([0, 0, 0, 0, 0]);
  });

  it("keeps the preview read-only and GET requests free of side effects", async () => {
    await get("/api/planning/preview/2027-01");
    expect(await counts()).toEqual([0, 0, 0, 0, 0]);
    const plan = await generate();
    const before = await counts();
    const version = (await detail(plan.monthlyPlanId)).version;
    await get("/api/monthly-plans");
    await get(`/api/monthly-plans/${plan.monthlyPlanId}/decisions`);
    await get(`/api/monthly-plans/${plan.monthlyPlanId}/items/${plan.items[0].planItemId}/decisions`);
    expect(await counts()).toEqual(before);
    expect((await detail(plan.monthlyPlanId)).version).toBe(version);
  });

  it("returns the same saved plan on repeated reads (stable ordering)", async () => {
    const plan = await generate();
    expect(JSON.stringify(await detail(plan.monthlyPlanId))).toBe(JSON.stringify(await detail(plan.monthlyPlanId)));
  });
});

describe("supervisor decisions (FR-35, FR-38)", () => {
  it("approves after revalidation, records who and when, and moves the plan into review", async () => {
    const plan = await generate();
    const res = await decide(plan.monthlyPlanId, plan.items[0], { decision: "approve" });
    expect(res.status).toBe(200);
    expect(res.body).toMatchObject({ outcome: "approved", planStatus: "in_review", planVersion: 2, item: { status: "approved", version: 2 } });
    expect(res.body.item.latestDecision).toMatchObject({ decision: "approved", decidedBy: { userId: seed.viewer.userId }, revalidation: { feasible: true, reasons: [] } });
    expect(res.body.item.latestDecision.revalidation.checks).toHaveLength(7);
    expect(Date.parse(res.body.item.latestDecision.decidedAt)).not.toBeNaN();
  });

  it("rejects with a reason and keeps the original recommendation", async () => {
    const plan = await generate();
    const res = await decide(plan.monthlyPlanId, plan.items[1], { decision: "reject", reason: "Trainer is needed on the line this month" });
    expect(res.body).toMatchObject({ outcome: "rejected", item: { status: "rejected", effectiveActionType: "training" } });
    expect(res.body.item.latestDecision).toMatchObject({ justification: "Trainer is needed on the line this month", revalidation: null });
  });

  it("prevents duplicate and stale decisions", async () => {
    const plan = await generate();
    const first = await decide(plan.monthlyPlanId, plan.items[0], { decision: "approve" });
    const stale = await decide(plan.monthlyPlanId, plan.items[0], { decision: "reject", reason: "Changed my mind about it" });
    expect(stale.status).toBe(409);
    expect(stale.body.error).toContain("changed by someone else");
    const duplicate = await decide(plan.monthlyPlanId, first.body.item, { decision: "approve" });
    expect(duplicate.status).toBe(409);
    expect(duplicate.body.error).toBe("This action is already approved.");
    expect(await testPrisma.supervisorDecision.count()).toBe(1);
  });

  it("serialises concurrent decisions on the same item: one wins, the other is told to reload", async () => {
    const plan = await generate();
    const [x, y] = await Promise.all([
      decide(plan.monthlyPlanId, plan.items[0], { decision: "approve" }),
      decide(plan.monthlyPlanId, plan.items[0], { decision: "reject", reason: "Rotation not possible now" }),
    ]);
    expect([x.status, y.status].sort()).toEqual([200, 409]);
    expect(await testPrisma.supervisorDecision.count()).toBe(1);
    expect((await detail(plan.monthlyPlanId)).items[0].version).toBe(2);
  });

  it("keeps every decision in an append-only history while the plan is under review", async () => {
    const plan = await generate();
    let item = (await decide(plan.monthlyPlanId, plan.items[0], { decision: "approve" })).body.item;
    item = (await decide(plan.monthlyPlanId, item, { decision: "reject", reason: "Production peak in January" })).body.item;
    item = (await decide(plan.monthlyPlanId, item, { decision: "approve" })).body.item;
    const history = (await get(`/api/monthly-plans/${plan.monthlyPlanId}/items/${item.planItemId}/decisions`)).body;
    expect(history.map((d: { decision: string }) => d.decision)).toEqual(["approved", "rejected", "approved"]);
    expect(history[1].justification).toBe("Production peak in January");
    expect(item.decisionCount).toBe(3);
    expect((await get(`/api/monthly-plans/${plan.monthlyPlanId}/decisions`)).body).toHaveLength(3);
  });
});

describe("modifications and revalidation (FR-36, FR-37)", () => {
  it("applies a feasible modification separately from the original candidate", async () => {
    const plan = await generate();
    const { rotation } = itemsOf(plan);
    const res = await decide(plan.monthlyPlanId, rotation, { decision: "modify", actionType: "training", trainerEmployeeId: ids.e2, reason: "Supervised training first, then rotation" });
    expect(res.body).toMatchObject({
      outcome: "modified",
      item: { status: "modified", effectiveActionType: "training", effectiveTrainer: { employeeId: ids.e2 }, modificationNotes: "Supervised training first, then rotation" },
    });
    expect(res.body.item.candidate).toMatchObject({ actionType: "job_rotation", trainer: null });
    const original = await testPrisma.candidateAction.findUniqueOrThrow({ where: { candidateActionId: rotation.candidate.candidateActionId } });
    expect(original).toMatchObject({ actionType: "job_rotation", trainerEmployeeId: null });
    expect(res.body.item.latestDecision).toMatchObject({ decision: "modified", actionType: "training", trainer: { employeeId: ids.e2 } });
  });

  it("lets the engine choose the trainer when none is given", async () => {
    const plan = await generate();
    const res = await decide(plan.monthlyPlanId, itemsOf(plan).rotation, { decision: "modify", actionType: "training", reason: "Train with any qualified trainer" });
    expect(res.body.item).toMatchObject({ status: "modified", effectiveTrainer: { employeeId: ids.e2 } });
  });

  it("returns a modification that breaks minimum coverage to review, and records the attempt (H4)", async () => {
    const plan = await generate();
    const res = await decide(plan.monthlyPlanId, itemsOf(plan).training, { decision: "modify", actionType: "job_rotation", reason: "Rotation gives faster exposure" });
    expect(res.status).toBe(200);
    expect(res.body).toMatchObject({ outcome: "returned_for_review", item: { status: "needs_review", effectiveActionType: "training" } });
    expect(res.body.item.latestDecision.revalidation.feasible).toBe(false);
    expect(res.body.item.latestDecision.revalidation.reasons.join(" ")).toMatch(/H4: Releasing Dana Test would leave Process Beta 0 of 1/);
    expect(res.body.item.latestDecision.justification).toBe("Rotation gives faster exposure");
  });

  it("rejects a trainer who does not qualify (H6)", async () => {
    const plan = await generate();
    const res = await decide(plan.monthlyPlanId, itemsOf(plan).training, { decision: "modify", actionType: "training", trainerEmployeeId: ids.e1, reason: "Alice can coach this one" });
    expect(res.body.outcome).toBe("returned_for_review");
    expect(res.body.item.latestDecision.revalidation.reasons[0]).toContain("is not a qualifying trainer");
  });

  it("refuses a 'modification' identical to the original recommendation", async () => {
    const plan = await generate();
    const res = await decide(plan.monthlyPlanId, itemsOf(plan).training, { decision: "modify", actionType: "training", trainerEmployeeId: ids.e2, reason: "Same as before really" });
    expect(res.status).toBe(400);
  });

  it("counts trainer capacity across the accepted items of the plan", async () => {
    await capacityOne();
    const plan = await generate();
    const { rotation, training } = itemsOf(plan);
    expect((await decide(plan.monthlyPlanId, training, { decision: "approve" })).body.outcome).toBe("approved");
    const res = await decide(plan.monthlyPlanId, rotation, { decision: "modify", actionType: "training", trainerEmployeeId: ids.e2, reason: "Pair with the same trainer" });
    expect(res.body.outcome).toBe("returned_for_review");
    expect(res.body.item.latestDecision.revalidation.reasons[0]).toMatch(/already assigned 1 learner\(s\) this month \(trainer capacity 1\)/);
  });

  it("serialises concurrent decisions that compete for one trainer's capacity", async () => {
    await capacityOne();
    const plan = await generate();
    const { rotation, training } = itemsOf(plan);
    const [x, y] = await Promise.all([
      decide(plan.monthlyPlanId, training, { decision: "approve" }),
      decide(plan.monthlyPlanId, rotation, { decision: "modify", actionType: "training", trainerEmployeeId: ids.e2, reason: "Pair with the same trainer" }),
    ]);
    expect([x.status, y.status]).toEqual([200, 200]);
    expect([x.body.outcome, y.body.outcome].filter((o: string) => o === "returned_for_review")).toHaveLength(1);
    const final = await detail(plan.monthlyPlanId);
    expect(final.items.filter((i) => ["approved", "modified"].includes(i.status) && i.effectiveTrainer?.employeeId === ids.e2)).toHaveLength(1);
  });

  it("detects availability that changed after the draft was saved (H3)", async () => {
    const plan = await generate();
    await testPrisma.employeeAvailability.updateMany({ where: { employeeId: ids.e1, planningPeriod: "2027-01" }, data: { availabilityStatus: "unavailable" } });
    const res = await decide(plan.monthlyPlanId, plan.items[0], { decision: "approve" });
    expect(res.body).toMatchObject({ outcome: "returned_for_review", item: { status: "needs_review" } });
    expect(res.body.item.latestDecision.revalidation.reasons.join(" ")).toContain("H3");
  });

  it("applies a restriction recorded after the draft (H1)", async () => {
    const plan = await generate();
    await testPrisma.employeeProcessEligibility.create({ data: { employeeId: ids.e3, processId: ids.a, eligibilityType: "process_restriction", status: "active" } });
    const res = await decide(plan.monthlyPlanId, plan.items[1], { decision: "approve" });
    expect(res.body.outcome).toBe("returned_for_review");
    expect(res.body.item.latestDecision.revalidation.reasons[0]).toMatch(/^H1: .*active process restriction/);
  });

  it("applies a certification requirement added after the draft, and passes once certified (H1)", async () => {
    const plan = await generate();
    await testPrisma.constraintRule.create({ data: { constraintType: "safety_certification", description: "cert", parameterValue: String(ids.a), isActive: true } });
    const blocked = await decide(plan.monthlyPlanId, plan.items[1], { decision: "approve" });
    expect(blocked.body.item.latestDecision.revalidation.reasons[0]).toMatch(/^H1: .*requires certification/);
    await testPrisma.employeeProcessEligibility.createMany({
      data: [ids.e3, ids.e2].map((employeeId) => ({ employeeId, processId: ids.a, eligibilityType: "certification", status: "certified" })),
    });
    const ok = await decide(plan.monthlyPlanId, blocked.body.item, { decision: "approve" });
    expect(ok.body.outcome).toBe("approved");
  });

  it("fails closed (422) when an essential rule was switched off after the draft, and changes nothing", async () => {
    const plan = await generate();
    await testPrisma.constraintRule.updateMany({ where: { constraintType: "minimum_coverage" }, data: { isActive: false } });
    const res = await decide(plan.monthlyPlanId, plan.items[0], { decision: "approve" });
    expect(res.status).toBe(422);
    expect(res.body.error).toContain("H4");
    expect(await testPrisma.supervisorDecision.count()).toBe(0);
    const after = await detail(plan.monthlyPlanId);
    expect(after.items[0]).toMatchObject({ status: "pending", version: 1 });
    expect(after).toMatchObject({ status: "draft", version: 1 });
  });
});

describe("failed modification of an approved action (browser-test regression)", () => {
  /** E2 is Alpha's only trainer. Dropping E2 to level 3 after the draft leaves Alpha with no internal trainer (U-13). */
  const noAlphaTrainer = () => testPrisma.competency.updateMany({ where: { employeeId: ids.e2, processId: ids.a }, data: { currentLevel: 3 } });

  it("applies H6 to the requested training, not to the approved job rotation, and keeps every decision in the history", async () => {
    const plan = await generate();
    const { rotation, training } = itemsOf(plan);
    const approved = await decide(plan.monthlyPlanId, rotation, { decision: "approve" });
    expect(approved.body).toMatchObject({ outcome: "approved", item: { status: "approved" } });

    await noAlphaTrainer();
    // Job rotation needs no trainer (H6 not applicable), so the existing approval is still sound.
    const retry = await decide(plan.monthlyPlanId, approved.body.item, { decision: "approve" });
    expect(retry.status).toBe(409);
    expect(retry.body.error).toContain("already approved");

    const modify = await decide(plan.monthlyPlanId, approved.body.item, { decision: "modify", actionType: "training", reason: "Try supervised training instead" });
    expect(modify.status).toBe(200);
    expect(modify.body.outcome).toBe("returned_for_review");
    const reval = modify.body.item.latestDecision.revalidation;
    expect(reval.feasible).toBe(false);
    expect(reval.reasons).toEqual([expect.stringMatching(/^H6: No internal trainer at level 4\+ in Process Alpha .*\(U-13\)/)]);
    expect(reval.checks.find((c: { ruleId: string }) => c.ruleId === "H6").result).toBe("fail");
    // The attempted action is what was checked; the effective action is unchanged and still a job rotation.
    expect(modify.body.item).toMatchObject({ status: "needs_review", effectiveActionType: "job_rotation", effectiveTrainer: null, decisionCount: 2 });
    expect(modify.body.item.latestDecision).toMatchObject({ decision: "returned_for_review", actionType: "training" });

    // The earlier approval is preserved in the append-only history.
    const history = (await get(`/api/monthly-plans/${plan.monthlyPlanId}/items/${rotation.planItemId}/decisions`)).body;
    expect(history.map((d: { decision: string; actionType: string | null }) => [d.decision, d.actionType])).toEqual([["approved", "job_rotation"], ["returned_for_review", "training"]]);
    expect(history[0].revalidation.feasible).toBe(true);

    // The other action was not touched.
    const after = await detail(plan.monthlyPlanId);
    expect(after.items[1]).toMatchObject({ planItemId: training.planItemId, status: "pending", version: 1 });
  });

  it("re-approving a returned action restores it, and the whole path stays in the history", async () => {
    const plan = await generate();
    const { rotation } = itemsOf(plan);
    const approved = await decide(plan.monthlyPlanId, rotation, { decision: "approve" });
    await noAlphaTrainer();
    const failed = await decide(plan.monthlyPlanId, approved.body.item, { decision: "modify", actionType: "training", reason: "Try supervised training instead" });
    const again = await decide(plan.monthlyPlanId, failed.body.item, { decision: "approve" });
    expect(again.body).toMatchObject({ outcome: "approved", item: { status: "approved", effectiveActionType: "job_rotation", decisionCount: 3 } });
    const history = (await get(`/api/monthly-plans/${plan.monthlyPlanId}/decisions`)).body;
    expect(history.map((d: { decision: string }) => d.decision)).toEqual(["approved", "returned_for_review", "approved"]);
  });

  it("repeating the failed modification adds history rows but never changes other actions", async () => {
    const plan = await generate();
    const { rotation, training } = itemsOf(plan);
    let item = (await decide(plan.monthlyPlanId, rotation, { decision: "approve" })).body.item;
    await noAlphaTrainer();
    for (let i = 0; i < 3; i++) {
      const r = await decide(plan.monthlyPlanId, item, { decision: "modify", actionType: "training", reason: "Try supervised training instead" });
      expect(r.body.outcome).toBe("returned_for_review");
      item = r.body.item;
    }
    expect(item.decisionCount).toBe(4);
    expect((await detail(plan.monthlyPlanId)).items[1]).toMatchObject({ planItemId: training.planItemId, status: "pending", version: 1 });
  });

  it("neither a failed modification nor a rejection of other actions changes an approved action", async () => {
    const plan = await generate();
    const { rotation, training } = itemsOf(plan);
    const approved = (await decide(plan.monthlyPlanId, rotation, { decision: "approve" })).body.item;
    const failed = await decide(plan.monthlyPlanId, training, { decision: "modify", actionType: "job_rotation", reason: "Rotation gives faster exposure" });
    expect(failed.body.outcome).toBe("returned_for_review");
    await decide(plan.monthlyPlanId, failed.body.item, { decision: "reject", reason: "Rejected for testing the workflow" });
    const after = (await detail(plan.monthlyPlanId)).items[0];
    expect(after).toMatchObject({ status: "approved", version: approved.version, decisionCount: 1 });
    expect(await testPrisma.supervisorDecision.count()).toBe(3);
  });
});

describe("finalisation and plan states", () => {
  async function decidedPlan() {
    const plan = await generate();
    await decide(plan.monthlyPlanId, plan.items[0], { decision: "approve" });
    await decide(plan.monthlyPlanId, plan.items[1], { decision: "approve" });
    return detail(plan.monthlyPlanId);
  }

  it("finalises when every item is decided and the accepted set still passes together", async () => {
    const plan = await decidedPlan();
    const res = await finalize(plan.monthlyPlanId, plan.version);
    expect(res.status).toBe(200);
    expect(res.body).toMatchObject({ status: "finalized", finalizedBy: { userId: seed.viewer.userId }, counts: { approved: 2 } });
    expect(Date.parse(res.body.finalizedAt)).not.toBeNaN();
  });

  it("refuses to finalise a draft, a plan with open items, a stale version or twice", async () => {
    const plan = await generate();
    expect((await finalize(plan.monthlyPlanId, 1)).status).toBe(409);
    await decide(plan.monthlyPlanId, plan.items[0], { decision: "approve" });
    const open = await finalize(plan.monthlyPlanId, 2);
    expect(open.status).toBe(409);
    expect(open.body.error).toContain("1 recommended action(s) still need a decision");
    await decide(plan.monthlyPlanId, plan.items[1], { decision: "reject", reason: "Trainer not released this month" });
    expect((await finalize(plan.monthlyPlanId, 2)).body.error).toContain("changed after you loaded it");
    expect((await finalize(plan.monthlyPlanId, 3)).status).toBe(200);
    expect((await finalize(plan.monthlyPlanId, 4)).body.error).toBe("This plan is already finalised.");
  });

  it("refuses to finalise while an item is back in review", async () => {
    const plan = await generate();
    await decide(plan.monthlyPlanId, plan.items[0], { decision: "approve" });
    await decide(plan.monthlyPlanId, plan.items[1], { decision: "modify", actionType: "job_rotation", reason: "Rotation gives faster exposure" });
    const res = await finalize(plan.monthlyPlanId, 3);
    expect(res.status).toBe(409);
    expect(res.body.error).toContain("returned for review");
  });

  it("revalidates the accepted set at finalisation and names actions that no longer pass", async () => {
    const plan = await decidedPlan();
    await testPrisma.employeeAvailability.updateMany({ where: { employeeId: ids.e1, planningPeriod: "2027-01" }, data: { availabilityStatus: "on_leave" } });
    const res = await finalize(plan.monthlyPlanId, plan.version);
    expect(res.status).toBe(409);
    expect(res.body.error).toMatch(/#1 Alice Test · Process Alpha: H3: /);
    expect(await detail(plan.monthlyPlanId)).toMatchObject({ status: "in_review", version: plan.version });
  });

  it("locks a finalised plan against further decisions and regeneration", async () => {
    const plan = await decidedPlan();
    await finalize(plan.monthlyPlanId, plan.version);
    const after = await detail(plan.monthlyPlanId);
    const res = await decide(plan.monthlyPlanId, after.items[0], { decision: "reject", reason: "Too late to change anything" });
    expect(res.status).toBe(409);
    expect(res.body.error).toContain("finalised");
    expect((await post("/api/monthly-plans", { period: "2027-01", replaceDraft: true })).status).toBe(409);
  });
});

describe("listing for the period selectors", () => {
  it("lists the months of finalised plans only when asked, without a period filter", async () => {
    const plan = await generate();
    for (const item of plan.items) await decide(plan.monthlyPlanId, item, { decision: "approve" });
    const before = (await get("/api/monthly-plans?status=finalized&limit=100")).body;
    expect(before).toEqual({ total: 0, items: [] });
    const version = (await detail(plan.monthlyPlanId)).version;
    expect((await finalize(plan.monthlyPlanId, version)).status).toBe(200);
    const after = (await get("/api/monthly-plans?status=finalized&limit=100")).body;
    expect(after.items.map((p: { planningPeriod: string; status: string }) => [p.planningPeriod, p.status])).toEqual([["2027-01", "finalized"]]);
    expect((await get("/api/monthly-plans?limit=100")).body.total).toBe(1);
  });
});

describe("listing", () => {
  it("lists plans newest first with filters, counts and pagination", async () => {
    const first = await generate();
    await generate({ period: "2027-01", replaceDraft: true });
    const all = (await get("/api/monthly-plans")).body;
    expect(all.total).toBe(2);
    expect(all.items[0]).toMatchObject({ status: "draft", counts: { total: 2, pending: 2 } });
    const superseded = (await get("/api/monthly-plans?status=superseded")).body;
    expect(superseded.items.map((p: { monthlyPlanId: number }) => p.monthlyPlanId)).toEqual([first.monthlyPlanId]);
    expect((await get("/api/monthly-plans?limit=1&offset=1")).body).toMatchObject({ total: 2, items: [{ monthlyPlanId: first.monthlyPlanId }] });
    expect((await get("/api/monthly-plans?period=2027-02")).body).toEqual({ total: 0, items: [] });
  });
});
