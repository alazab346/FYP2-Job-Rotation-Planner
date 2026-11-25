// Integration tests for the dashboard overview, the progress report, employee self-service, planning settings and
// the same-origin write guard (Phase 3). Runs only against planner_test.
import { afterAll, beforeAll, beforeEach, describe, expect, it } from "vitest";
import request from "supertest";
import { createApp } from "../app.js";
import { config } from "../config.js";
import { cleanTestData, seedTestData, setupTestDatabase, testPrisma, type TestSeed } from "../test-setup.js";
import { BASELINE_DATE, PERIOD, client, finalizedPlan, seedWorkflow, today, type WorkflowIds } from "../test-workflow-fixture.js";

const app = createApp();
let seed: TestSeed;
let ids: WorkflowIds;
let api: ReturnType<typeof client>;

/** Finalised January plan; #1 (E1 rotation) completed and reassessed at level 4; #2 (E3 training) only scheduled. */
async function fullCycle() {
  const { planItemIds } = await finalizedPlan(app, seed.viewerToken);
  let item = (await api.post("/api/execution-records", { planItemId: planItemIds[0] })).body;
  item = (await api.patch(`/api/execution-records/${item.execution.executionRecordId}/status`, { status: "completed", expectedVersion: 1 })).body;
  const r = await api.post(`/api/execution-records/${item.execution.executionRecordId}/reassessment`, { assessedLevel: 4, assessedDate: today(), expectedVersion: item.execution.version });
  expect(r.status).toBe(201);
  await api.post("/api/execution-records", { planItemId: planItemIds[1] });
  return planItemIds;
}

beforeAll(async () => {
  await setupTestDatabase();
});

beforeEach(async () => {
  await cleanTestData();
  seed = await seedTestData();
  ids = await seedWorkflow(seed);
  api = client(app, seed.viewerToken);
});

afterAll(async () => {
  await testPrisma.$disconnect();
});

describe("GET /api/analytics/overview", () => {
  it("requires dashboard.view (Administrator and Supervisor yes, Employee no)", async () => {
    expect((await request(app).get(`/api/analytics/overview?period=${PERIOD}`)).status).toBe(401);
    expect((await api.get(`/api/analytics/overview?period=${PERIOD}`, seed.noPermsToken)).status).toBe(403);
    expect((await api.get(`/api/analytics/overview?period=${PERIOD}`, seed.adminToken)).status).toBe(200);
    expect((await api.get("/api/analytics/overview?period=Jan")).status).toBe(400);
  });

  it("returns honest empty-state figures before any plan exists", async () => {
    const body = (await api.get(`/api/analytics/overview?period=${PERIOD}`)).body;
    expect(body).toMatchObject({
      workforce: { activeEmployees: 3, activeProcesses: 2 },
      plan: null,
      execution: { executable: 0, completed: 0, completionRate: null },
      reassessment: { reassessed: 0, improved: 0 },
    });
    expect(body.notes).toContain(`No monthly plan has been saved for ${PERIOD}.`);
  });

  it("uses the engine for gaps and coverage (identical to the analysis endpoints)", async () => {
    const overview = (await api.get(`/api/analytics/overview?period=${PERIOD}`)).body;
    const gaps = (await api.get("/api/analysis/skill-gaps")).body.summary;
    const coverage = (await api.get(`/api/analysis/coverage/${PERIOD}`)).body.summary;
    expect(overview.gaps).toMatchObject({ openGaps: gaps.openGaps, totalGapLevels: gaps.totalGapLevels });
    expect(overview.coverage).toMatchObject({ belowMinimum: coverage.belowMinimum, atMinimum: coverage.atMinimum, aboveMinimum: coverage.aboveMinimum });
  });

  it("counts the plan, execution and verified improvements after a full cycle, without naming employees", async () => {
    await fullCycle();
    const body = (await api.get(`/api/analytics/overview?period=${PERIOD}`)).body;
    expect(body.plan).toMatchObject({ status: "finalized", counts: { total: 2, approved: 2 } });
    expect(body.execution).toMatchObject({ executable: 2, notTracked: 0, scheduled: 1, completed: 1, reassessed: 1, completionRate: 0.5 });
    expect(body.execution.byActionType).toEqual({
      job_rotation: { executable: 1, completed: 1, reassessed: 1, improved: 1 },
      training: { executable: 1, completed: 0, reassessed: 0, improved: 0 },
    });
    expect(body.reassessment).toEqual({ reassessed: 1, improved: 1, unchanged: 0, declined: 0 });
    expect(JSON.stringify(body)).not.toMatch(/Alice|Bob|Dana/);
  });

  it("reports configuration problems instead of failing", async () => {
    await testPrisma.constraintRule.updateMany({ where: { constraintType: "qualified_threshold" }, data: { parameterValue: "nine" } });
    const body = (await api.get(`/api/analytics/overview?period=${PERIOD}`)).body;
    expect(body.gaps).toBeNull();
    expect(body.coverage).toBeNull();
    expect(body.notes[0]).toContain("Gap and coverage figures are unavailable");
  });
});

describe("GET /api/analytics/progress", () => {
  it("requires reports.view", async () => {
    expect((await api.get("/api/analytics/progress", seed.noPermsToken)).status).toBe(403);
    expect((await api.get("/api/analytics/progress", seed.adminToken)).status).toBe(200);
  });

  it("validates the range", async () => {
    expect((await api.get("/api/analytics/progress?from=2027-13")).status).toBe(400);
    expect((await api.get("/api/analytics/progress?from=2027-05&to=2027-01")).status).toBe(400);
    expect((await api.get("/api/analytics/progress?from=2024-01&to=2027-01")).status).toBe(400);
  });

  it("reconstructs month-end levels from the assessment history, starting at the first assessed month, and states its limits", async () => {
    const baselineMonth = BASELINE_DATE.slice(0, 7);
    const before = (await api.get(`/api/analytics/progress?from=2025-10&to=${today().slice(0, 7)}`)).body;
    expect(before.months[0].period).toBe(baselineMonth);
    expect(before.months[0]).toMatchObject({ assessments: 6, improvements: 0, totalGap: 5 });
    expect(before.limitations.join(" ")).toMatch(/today's values/);
    expect(before.threshold).toBe(3);
    expect(before.processes.map((p: { name: string }) => p.name)).toEqual(["Process Alpha", "Process Beta"]);

    await fullCycle();
    const after = (await api.get(`/api/analytics/progress?from=2025-10&to=${today().slice(0, 7)}`)).body;
    const last = after.months.at(-1);
    expect(last.period).toBe(today().slice(0, 7));
    expect(last).toMatchObject({ assessments: 1, improvements: 1, actionsCompleted: 1, totalGap: 4 });
    // E1 was already a qualified backup at level 3, so reaching level 4 closes a gap but adds no qualified operator.
    expect(last.qualified[ids.a]).toBe(before.months.at(-1).qualified[ids.a]);
    expect(last.avgLevel).toBeGreaterThan(before.months.at(-1).avgLevel);
    // Earlier months are reconstructed, not rewritten by today's reassessment.
    expect(after.months[0]).toEqual(before.months[0]);
  });

  it("a range ending at the selected month excludes reassessments recorded after it (month-end vs latest values)", async () => {
    const baselineMonth = BASELINE_DATE.slice(0, 7);
    await fullCycle();
    const monthEnd = (await api.get(`/api/analytics/progress?from=${baselineMonth}&to=${baselineMonth}`)).body;
    expect(monthEnd.months).toHaveLength(1);
    expect(monthEnd.months[0]).toMatchObject({ period: baselineMonth, totalGap: 5, assessments: 6, improvements: 0, actionsCompleted: 0 });
    const latest = (await api.get(`/api/analytics/progress?from=${baselineMonth}&to=${today().slice(0, 7)}`)).body;
    expect(latest.months.at(-1).totalGap).toBe(4);
    expect(latest.limitations.join(" ")).toMatch(/Months after the current business month are not shown/);
  });

  it("returns no months when there is no assessment history", async () => {
    await testPrisma.competencyAssessment.deleteMany({});
    const body = (await api.get("/api/analytics/progress")).body;
    expect(body.months).toEqual([]);
  });
});

describe("employee self-service", () => {
  it("shows only the employee's own accepted actions, and only once the plan is finalised", async () => {
    const saved = await api.post("/api/monthly-plans", { period: PERIOD });
    await api.post(`/api/monthly-plans/${saved.body.monthlyPlanId}/items/${saved.body.items[0].planItemId}/decisions`, { decision: "approve", expectedVersion: 1 });
    expect((await api.get("/api/me/actions", seed.noPermsToken)).body).toEqual([]);
    await api.post(`/api/monthly-plans/${saved.body.monthlyPlanId}/items/${saved.body.items[1].planItemId}/decisions`, { decision: "approve", expectedVersion: 1 });
    const version = (await api.get(`/api/monthly-plans/${saved.body.monthlyPlanId}`)).body.version;
    await api.post(`/api/monthly-plans/${saved.body.monthlyPlanId}/finalize`, { expectedVersion: version });
    const mine = (await api.get("/api/me/actions", seed.noPermsToken)).body;
    expect(mine).toHaveLength(1);
    expect(mine[0]).toMatchObject({ period: PERIOD, processName: "Process Alpha", actionType: "job_rotation", outcome: "approved", executionStatus: null, reassessedLevel: null, levelAtPlan: 3 });
  });

  it("includes execution status and the reassessed level", async () => {
    await fullCycle();
    const mine = (await api.get("/api/me/actions", seed.noPermsToken)).body;
    expect(mine).toEqual([expect.objectContaining({ executionStatus: "completed", executionDate: today(), reassessedLevel: 4 })]);
    expect(JSON.stringify(mine)).not.toContain("Dana");
  });

  it("refuses other roles and unlinked accounts", async () => {
    expect((await api.get("/api/me/actions")).status).toBe(403);
    expect((await request(app).get("/api/me/actions")).status).toBe(401);
    await testPrisma.employee.update({ where: { employeeId: ids.e1 }, data: { userId: null } });
    expect((await api.get("/api/me/actions", seed.noPermsToken)).status).toBe(404);
    expect((await api.get("/api/me/profile", seed.noPermsToken)).status).toBe(404);
  });

  it("shows and updates the employee's own profile contact details (stored on the own account)", async () => {
    const profile = await api.get("/api/me/profile", seed.noPermsToken);
    expect(profile.body).toEqual({ employeeId: ids.e1, name: "Alice Test", departmentName: "Test Department", loginIdentifier: "test-employee", contactPhone: "", contactEmail: "" });
    const updated = await api.patch("/api/me/profile", { contactPhone: "+60 12-345 6789", contactEmail: "Alice@Example.com" }, seed.noPermsToken);
    expect(updated.status).toBe(200);
    expect(updated.body).toMatchObject({ contactPhone: "+60 12-345 6789", contactEmail: "alice@example.com" });
    expect((await testPrisma.appUser.findUniqueOrThrow({ where: { userId: seed.noPerms.userId } })).email).toBe("alice@example.com");
    expect((await api.patch("/api/me/profile", { contactPhone: "call me", contactEmail: "" }, seed.noPermsToken)).status).toBe(400);
    expect((await api.patch("/api/me/profile", { contactPhone: "", contactEmail: "", employeeId: ids.e3 }, seed.noPermsToken)).status).toBe(400);
    await testPrisma.appUser.update({ where: { userId: seed.viewer.userId }, data: { email: "taken@example.com" } });
    expect((await api.patch("/api/me/profile", { contactPhone: "", contactEmail: "taken@example.com" }, seed.noPermsToken)).status).toBe(409);
  });

  it("serves the qualified-backup level to any signed-in user", async () => {
    expect((await api.get("/api/planning-settings", seed.noPermsToken)).body).toEqual({ qualifiedBackupLevel: 3, businessDate: today(), demonstrationMode: false });
    expect((await request(app).get("/api/planning-settings")).status).toBe(401);
  });
});

describe("same-origin guard for cookie-authenticated writes (CSRF defence in depth)", () => {
  const write = () => request(app).post("/api/execution-records").set("Cookie", `jrp_session=${seed.viewerToken}`).send({ planItemId: 999999 });

  it("refuses writes from another origin or marked cross-site", async () => {
    expect((await write().set("Origin", "https://evil.example")).status).toBe(403);
    expect((await write().set("Sec-Fetch-Site", "cross-site")).body.error).toBe("Cross-site request refused.");
  });

  it("lets the configured web origin and non-browser clients through to the normal checks", async () => {
    expect((await write().set("Origin", config.webOrigin)).status).toBe(404);
    expect((await write()).status).toBe(404);
  });

  it("does not affect reads", async () => {
    const res = await request(app).get(`/api/execution?period=${PERIOD}`).set("Cookie", `jrp_session=${seed.viewerToken}`).set("Origin", "https://evil.example");
    expect(res.status).toBe(200);
  });
});
