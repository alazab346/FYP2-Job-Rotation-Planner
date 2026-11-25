// Integration tests for the demonstration reference date (docs/decisions.md X-15): the official synthetic timeline
// (baseline assessments dated 2026-12-31, a January 2027 plan) exercised with and without APP_REFERENCE_DATE.
// Runs only against planner_test (test-setup.ts refuses any other database).
import request from "supertest";
import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, it } from "vitest";
import { createApp } from "../app.js";
import { cleanTestData, seedTestData, setupTestDatabase, testPrisma, type TestSeed } from "../test-setup.js";
import { PERIOD, client, finalizedPlan, seedWorkflow, type WorkflowIds } from "../test-workflow-fixture.js";
import { todayIso } from "../lib/dates.js";

const app = createApp();
let seed: TestSeed;
let ids: WorkflowIds;
let api: ReturnType<typeof client>;
const OFFICIAL_BASELINE = "2026-12-31";
const DEMO_DATE = "2027-02-15";

interface Item {
  planItemId: number;
  currentLevel: number;
  levelAtPlan: number;
  execution: { executionRecordId: number; version: number; createdAt: string; updatedAt: string } | null;
}

const demo = (date: string | undefined) => {
  if (date) process.env.APP_REFERENCE_DATE = date;
  else delete process.env.APP_REFERENCE_DATE;
};
const start = (planItemId: number) => api.post("/api/execution-records", { planItemId });
const status = (item: Item, body: object) => api.patch(`/api/execution-records/${item.execution!.executionRecordId}/status`, { expectedVersion: item.execution!.version, ...body });
const reassess = (item: Item, body: object) =>
  api.post(`/api/execution-records/${item.execution!.executionRecordId}/reassessment`, { expectedVersion: item.execution!.version, ...body });
const levelOf = async (employeeId: number, processId: number) =>
  (await testPrisma.competency.findUniqueOrThrow({ where: { employeeId_processId: { employeeId, processId } } })).currentLevel;

/** Tracks #1 (E1 rotation into Alpha) and moves it in progress and completed on the given dates. */
async function completedOn(startDate: string, completeDate: string) {
  const { planItemIds } = await finalizedPlan(app, seed.viewerToken);
  let item: Item = (await start(planItemIds[0])).body;
  item = (await status(item, { status: "in_progress", effectiveDate: startDate })).body;
  const done = await status(item, { status: "completed", effectiveDate: completeDate });
  return { item: done.body as Item, res: done, planItemIds };
}

beforeAll(async () => {
  await setupTestDatabase();
});

beforeEach(async () => {
  demo(undefined);
  await cleanTestData();
  seed = await seedTestData();
  ids = await seedWorkflow(seed);
  // The official baseline is dated 2026-12-31 for every competency (test database only).
  await testPrisma.competencyAssessment.updateMany({ data: { assessedDate: new Date(`${OFFICIAL_BASELINE}T00:00:00Z`) } });
  api = client(app, seed.viewerToken);
});

afterEach(() => demo(undefined));

afterAll(async () => {
  demo(undefined);
  await testPrisma.$disconnect();
});

describe("normal mode (option off)", () => {
  it("reports the real date and no demonstration mode", async () => {
    const settings = (await api.get("/api/planning-settings")).body;
    expect(settings).toEqual({ qualifiedBackupLevel: 3, businessDate: todayIso(), demonstrationMode: false });
    expect(settings.businessDate).toBe(new Date().toLocaleDateString("en-CA"));
  });

  it("still cannot reassess before the baseline date: nothing can be dated in the future", async () => {
    const real = new Date().toLocaleDateString("en-CA");
    const { item } = await completedOn(real, real);
    const future = await reassess(item, { assessedLevel: 4, assessedDate: OFFICIAL_BASELINE });
    expect(future.status).toBe(400);
    expect(future.body.error).toBe("The assessment date cannot be in the future.");
    const older = await reassess(item, { assessedLevel: 4, assessedDate: real });
    expect(older.status).toBe(409);
    expect(older.body.error).toContain("A newer assessment is already recorded (2026-12-31)");
    expect(await levelOf(ids.e1, ids.a)).toBe(3);
  });

  it("refuses an execution date after today", async () => {
    const { planItemIds } = await finalizedPlan(app, seed.viewerToken);
    const item: Item = (await start(planItemIds[0])).body;
    const res = await status(item, { status: "completed", effectiveDate: "2027-01-29" });
    expect(res.status).toBe(400);
    expect(res.body.error).toBe("The completion date cannot be in the future.");
  });
});

describe("demonstration mode (APP_REFERENCE_DATE=2027-02-15)", () => {
  it("reports the demonstration date to the browser, and nothing secret", async () => {
    demo(DEMO_DATE);
    const res = await api.get("/api/planning-settings");
    expect(res.body).toEqual({ qualifiedBackupLevel: 3, businessDate: DEMO_DATE, demonstrationMode: true });
    expect(JSON.stringify(res.body)).not.toMatch(/secret|password|token/i);
  });

  it("runs the January 2027 execution and reassessment inside the demonstration timeline", async () => {
    demo(DEMO_DATE);
    const { item, res } = await completedOn("2027-01-11", "2027-01-29");
    expect(res.status).toBe(200);
    expect(item.execution).toMatchObject({ status: "completed", startedDate: "2027-01-11", completedDate: "2027-01-29" });
    // Completing never changes a level.
    expect(await levelOf(ids.e1, ids.a)).toBe(3);

    const reassessed = await reassess(item, { assessedLevel: 4, assessedDate: "2027-02-01", remarks: "Ran the cell alone" });
    expect(reassessed.status).toBe(201);
    expect(reassessed.body).toMatchObject({ previousLevel: 3, currentLevel: 4, item: { reassessment: { assessedDate: "2027-02-01", outcome: "improved" } } });
    expect(await levelOf(ids.e1, ids.a)).toBe(4);
    expect(await testPrisma.competencyAssessment.count()).toBe(7);
    expect(await testPrisma.competencyAssessment.count({ where: { assessedDate: new Date(`${OFFICIAL_BASELINE}T00:00:00Z`) } })).toBe(6);
  });

  it("keeps every rule: nothing after the reference date, nothing before completion, nothing before the baseline", async () => {
    demo(DEMO_DATE);
    const { planItemIds } = await finalizedPlan(app, seed.viewerToken);
    let item: Item = (await start(planItemIds[0])).body;
    const late = await status(item, { status: "completed", effectiveDate: "2027-02-16" });
    expect(late.status).toBe(400);
    expect(late.body.error).toBe("The completion date cannot be after the demonstration date (2027-02-15).");
    item = (await status(item, { status: "in_progress", effectiveDate: "2027-01-11" })).body;
    expect((await status(item, { status: "completed", effectiveDate: "2027-01-05" })).body.error).toContain("cannot be before the start date");
    item = (await status(item, { status: "completed", effectiveDate: "2027-01-29" })).body;
    expect((await reassess(item, { assessedLevel: 4, assessedDate: "2027-02-16" })).body.error).toBe("The assessment date cannot be after the demonstration date (2027-02-15).");
    expect((await reassess(item, { assessedLevel: 4, assessedDate: "2027-01-20" })).body.error).toContain("cannot be before the completion date");
    expect(await levelOf(ids.e1, ids.a)).toBe(3);
  });

  it("refuses a reassessment dated before the baseline, and accepts one dated on it", async () => {
    demo(DEMO_DATE);
    const { item } = await completedOn("2026-12-10", "2026-12-20");
    const before = await reassess(item, { assessedLevel: 4, assessedDate: "2026-12-25" });
    expect(before.status).toBe(409);
    expect(before.body.error).toContain("A newer assessment is already recorded (2026-12-31)");
    expect(await levelOf(ids.e1, ids.a)).toBe(3);
    expect((await reassess(item, { assessedLevel: 4, assessedDate: OFFICIAL_BASELINE })).status).toBe(201);
    expect(await levelOf(ids.e1, ids.a)).toBe(4);
  });

  it("applies the same limit to ordinary assessments", async () => {
    demo(DEMO_DATE);
    expect((await api.post("/api/assessments", { employeeId: ids.e3, processId: ids.a, assessedLevel: 3, assessedDate: "2027-02-15" })).status).toBe(201);
    expect((await api.post("/api/assessments", { employeeId: ids.e3, processId: ids.a, assessedLevel: 3, assessedDate: "2027-02-16" })).status).toBe(400);
  });

  it("ignores any reference date sent by a client (normal mode)", async () => {
    const future = "2027-02-01";
    const viaHeader = await request(app).post("/api/assessments").set("Cookie", `jrp_session=${seed.viewerToken}`).set("X-Reference-Date", DEMO_DATE).set("X-App-Reference-Date", DEMO_DATE)
      .send({ employeeId: ids.e3, processId: ids.a, assessedLevel: 3, assessedDate: future });
    const viaQuery = await request(app).post(`/api/assessments?APP_REFERENCE_DATE=${DEMO_DATE}&referenceDate=${DEMO_DATE}`).set("Cookie", `jrp_session=${seed.viewerToken}`)
      .send({ employeeId: ids.e3, processId: ids.a, assessedLevel: 3, assessedDate: future });
    const viaBody = await api.post("/api/assessments", { employeeId: ids.e3, processId: ids.a, assessedLevel: 3, assessedDate: future, referenceDate: DEMO_DATE, APP_REFERENCE_DATE: DEMO_DATE });
    for (const res of [viaHeader, viaQuery, viaBody]) {
      expect(res.status).toBe(400);
      expect(res.body.error).toBe("The assessment date cannot be in the future.");
    }
    expect((await api.get("/api/planning-settings")).body.demonstrationMode).toBe(false);
    expect(await testPrisma.competencyAssessment.count()).toBe(6);
  });

  it("keeps audit and creation timestamps on the real clock", async () => {
    demo(DEMO_DATE);
    const before = Date.now();
    const { item, planItemIds } = await completedOn("2027-01-11", "2027-01-29");
    const after = Date.now();
    const within = (iso: string | Date) => {
      const t = new Date(iso).getTime();
      return t >= before - 60_000 && t <= after + 60_000;
    };
    expect(within(item.execution!.createdAt)).toBe(true);
    expect(within(item.execution!.updatedAt)).toBe(true);
    expect(new Date(item.execution!.createdAt).getUTCFullYear()).toBe(new Date().getUTCFullYear());
    const events = await testPrisma.executionEvent.findMany();
    expect(events.length).toBeGreaterThanOrEqual(3);
    expect(events.every((e) => within(e.recordedAt))).toBe(true);
    // The business date of an event is the demonstration date; the time it was recorded is real.
    expect(events.find((e) => e.toStatus === "completed")?.effectiveDate?.toISOString().slice(0, 10)).toBe("2027-01-29");
    const plan = await testPrisma.monthlyPlan.findFirstOrThrow({ where: { monthlyPlanId: (await testPrisma.monthlyPlanItem.findUniqueOrThrow({ where: { planItemId: planItemIds[0] } })).monthlyPlanId } });
    expect(within(plan.finalizedAt!)).toBe(true);
    expect((await testPrisma.supervisorDecision.findMany()).every((d) => within(d.decidedAt))).toBe(true);
  });

  it("makes the progress report end at the demonstration month", async () => {
    demo(DEMO_DATE);
    const months = (await api.get("/api/analytics/progress")).body.months.map((m: { period: string }) => m.period);
    expect(months).toEqual(["2026-12", "2027-01", "2027-02"]);
  });
});

describe("planning scenarios do not depend on the business date", () => {
  async function addFebruary() {
    await testPrisma.employeeAvailability.createMany({
      data: [ids.e1, ids.e2, ids.e3].map((employeeId) => ({ employeeId, planningPeriod: "2027-02", shiftIdentifier: "A", availabilityStatus: "available" })),
    });
    await testPrisma.operationalNeed.createMany({
      data: [
        { processId: ids.a, planningPeriod: "2027-02", needLevel: 3 },
        { processId: ids.b, planningPeriod: "2027-02", needLevel: 4 },
      ],
    });
  }

  it("gives identical January and February previews and analyses with and without the reference date", async () => {
    await addFebruary();
    const read = async () =>
      JSON.stringify([
        (await api.get(`/api/planning/preview/${PERIOD}`)).body,
        (await api.get("/api/planning/preview/2027-02")).body,
        (await api.get("/api/analysis/skill-gaps")).body,
        (await api.get(`/api/analysis/coverage/${PERIOD}`)).body,
      ]);
    const normal = await read();
    demo(DEMO_DATE);
    expect(await read()).toBe(normal);
    expect(JSON.parse(normal)[0].summary.selected).toBe(2);
  });

  it("saves the same plan content in both modes", async () => {
    const evidence = async () => {
      const saved = (await api.post("/api/monthly-plans", { period: PERIOD, replaceDraft: true })).body;
      return JSON.stringify(saved.items.map((i: { candidate: { employeeId: number; actionType: string; score: unknown; checks: unknown } }) => [i.candidate.employeeId, i.candidate.actionType, i.candidate.score, i.candidate.checks]));
    };
    const normal = await evidence();
    demo(DEMO_DATE);
    expect(await evidence()).toBe(normal);
  });
});
