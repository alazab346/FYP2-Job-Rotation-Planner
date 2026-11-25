// Integration tests for execution tracking and post-execution reassessment (Phase 3). Runs only against
// planner_test (test-setup.ts refuses any other database).
import { afterAll, beforeAll, beforeEach, describe, expect, it } from "vitest";
import request from "supertest";
import { createApp } from "../app.js";
import { cleanTestData, seedTestData, setupTestDatabase, testPrisma, type TestSeed } from "../test-setup.js";
import { PERIOD, client, daysAgo, finalizedPlan, seedWorkflow, today, type WorkflowIds } from "../test-workflow-fixture.js";
import { signSession } from "../lib/session.js";

const app = createApp();
let seed: TestSeed;
let ids: WorkflowIds;
let api: ReturnType<typeof client>;

interface Item {
  planItemId: number;
  employeeId: number;
  processId: number;
  actionType: string;
  levelAtPlan: number;
  currentLevel: number;
  execution: { executionRecordId: number; status: string; version: number; startedDate: string | null; completedDate: string | null; evidenceNote: string | null; eventCount: number } | null;
  reassessment: { assessedLevel: number; outcome: string; remarks: string | null } | null;
  allowedTransitions: string[];
  canReassess: boolean;
}

const list = async (period = PERIOD) => (await api.get(`/api/execution?period=${period}`)).body as { plan: { status: string } | null; items: Item[]; counts: Record<string, number> };
const start = (planItemId: number, extra: object = {}, token?: string) => api.post("/api/execution-records", { planItemId, ...extra }, token);
const setStatus = (item: Item, body: object, token?: string) =>
  api.patch(`/api/execution-records/${item.execution!.executionRecordId}/status`, { expectedVersion: item.execution!.version, ...body }, token);
const reassess = (item: Item, body: object, token?: string) =>
  api.post(`/api/execution-records/${item.execution!.executionRecordId}/reassessment`, { expectedVersion: item.execution!.version, ...body }, token);
const levelOf = async (employeeId: number, processId: number) =>
  (await testPrisma.competency.findUniqueOrThrow({ where: { employeeId_processId: { employeeId, processId } } })).currentLevel;

/** Finalised plan, #1 tracked and completed (rotation E1 → Alpha). */
async function completedRotation(completedOn = today()) {
  const { planItemIds } = await finalizedPlan(app, seed.viewerToken);
  let item: Item = (await start(planItemIds[0])).body;
  item = (await setStatus(item, { status: "in_progress", effectiveDate: completedOn })).body;
  item = (await setStatus(item, { status: "completed", effectiveDate: completedOn, evidenceNote: "Worked the full rotation under the line leader." })).body;
  expect(item.execution!.status).toBe("completed");
  return { item, planItemIds };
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

describe("authentication and RBAC", () => {
  it("rejects unauthenticated requests on every execution route", async () => {
    const calls = [
      request(app).get(`/api/execution?period=${PERIOD}`),
      request(app).post("/api/execution-records").send({ planItemId: 1 }),
      request(app).patch("/api/execution-records/1/status").send({ status: "in_progress", expectedVersion: 1 }),
      request(app).patch("/api/execution-records/1").send({ remarks: "x", expectedVersion: 1 }),
      request(app).get("/api/execution-records/1/events"),
      request(app).post("/api/execution-records/1/reassessment").send({ assessedLevel: 3, assessedDate: today(), expectedVersion: 1 }),
    ];
    for (const call of calls) expect((await call).status).toBe(401);
  });

  it("requires execution.manage: the Administrator and the Employee are refused", async () => {
    const { planItemIds } = await finalizedPlan(app, seed.viewerToken);
    for (const token of [seed.adminToken, seed.noPermsToken]) {
      expect((await api.get(`/api/execution?period=${PERIOD}`, token)).status).toBe(403);
      expect((await start(planItemIds[0], {}, token)).status).toBe(403);
    }
    expect(await testPrisma.executionRecord.count()).toBe(0);
  });

  it("requires competency.assess in addition to execution.manage to reassess", async () => {
    const { item } = await completedRotation();
    await testPrisma.rolePermission.deleteMany({ where: { roleId: seed.viewerRole.roleId, permissionKey: "competency.assess" } });
    expect((await reassess(item, { assessedLevel: 4, assessedDate: today() })).status).toBe(403);
    expect(await testPrisma.competencyAssessment.count({ where: { executionRecordId: { not: null } } })).toBe(0);
  });
});

describe("history keeps its author", () => {
  it("an account that recorded execution changes cannot be deleted (D-36)", async () => {
    await testPrisma.permission.create({ data: { permissionKey: "users.manage", category: "Administration", description: "Manage users", sortOrder: 99 } });
    await testPrisma.rolePermission.create({ data: { roleId: seed.adminRole.roleId, permissionKey: "users.manage" } });
    const tracker = await testPrisma.appUser.create({ data: { roleId: seed.viewerRole.roleId, loginIdentifier: "second-supervisor", passwordHash: seed.admin.passwordHash, accountStatus: "active" } });
    const { planItemIds } = await finalizedPlan(app, seed.viewerToken);
    expect((await api.get(`/api/users/${tracker.userId}/deletion-check`, seed.adminToken)).body).toMatchObject({ decisions: 0, canDelete: true });
    expect((await start(planItemIds[0], {}, signSession(tracker.userId, tracker.sessionVersion))).status).toBe(201);
    expect((await api.get(`/api/users/${tracker.userId}/deletion-check`, seed.adminToken)).body).toMatchObject({ decisions: 1, canDelete: false });
    const del = await request(app).delete(`/api/users/${tracker.userId}`).set("Cookie", `jrp_session=${seed.adminToken}`);
    expect(del.status).toBe(409);
  });
});

describe("eligibility and creation (X-01)", () => {
  it("lists nothing to execute until the plan is finalised", async () => {
    const saved = await api.post("/api/monthly-plans", { period: PERIOD });
    const view = await list();
    expect(view.plan?.status).toBe("draft");
    expect(view.items).toEqual([]);
    expect((await start(saved.body.items[0].planItemId)).status).toBe(409);
  });

  it("lists the accepted actions of a finalised plan, untracked, and never creates records by itself", async () => {
    await finalizedPlan(app, seed.viewerToken);
    const view = await list();
    expect(view.items.map((i) => [i.employeeId, i.actionType, i.execution])).toEqual([
      [ids.e1, "job_rotation", null],
      [ids.e3, "training", null],
    ]);
    expect(view.counts).toMatchObject({ executable: 2, notTracked: 2, completed: 0 });
    expect(await testPrisma.executionRecord.count()).toBe(0);
  });

  it("refuses rejected actions", async () => {
    const { planItemIds } = await finalizedPlan(app, seed.viewerToken, ["approve", "reject"]);
    const res = await start(planItemIds[1]);
    expect(res.status).toBe(409);
    expect(res.body.error).toBe("Only approved or modified actions can be executed.");
    expect((await list()).items).toHaveLength(1);
  });

  it("creates one scheduled record linked to the item and its approving decision, with an event", async () => {
    const { planItemIds } = await finalizedPlan(app, seed.viewerToken);
    const res = await start(planItemIds[0], { scheduledDate: "2027-01-10", remarks: "Line leader informed" });
    expect(res.status).toBe(201);
    expect(res.body.execution).toMatchObject({ status: "scheduled", scheduledDate: "2027-01-10", version: 1, eventCount: 1, createdBy: { userId: seed.viewer.userId } });
    expect(res.body.allowedTransitions).toEqual(["in_progress", "completed", "not_completed"]);
    const record = await testPrisma.executionRecord.findUniqueOrThrow({ where: { monthlyPlanItemId: planItemIds[0] }, include: { supervisorDecision: true } });
    expect(record.supervisorDecision.decision).toBe("approved");
  });

  it("prevents duplicate records, including two simultaneous requests", async () => {
    const { planItemIds } = await finalizedPlan(app, seed.viewerToken);
    const [x, y] = await Promise.all([start(planItemIds[0]), start(planItemIds[0])]);
    expect([x.status, y.status].sort()).toEqual([201, 409]);
    expect((await start(planItemIds[0])).status).toBe(409);
    expect(await testPrisma.executionRecord.count()).toBe(1);
  });

  it("validates the request", async () => {
    const { planItemIds } = await finalizedPlan(app, seed.viewerToken);
    expect((await start(planItemIds[0], { scheduledDate: "2027-02-30" })).status).toBe(400);
    expect((await start(planItemIds[0], { extra: 1 })).status).toBe(400);
    expect((await api.post("/api/execution-records", {})).status).toBe(400);
    expect((await start(999999)).status).toBe(404);
    expect((await api.get("/api/execution?period=2027-13")).status).toBe(400);
  });

  it("rolls back completely when saving fails part-way", async () => {
    const { planItemIds } = await finalizedPlan(app, seed.viewerToken);
    await testPrisma.$executeRawUnsafe(`CREATE OR REPLACE FUNCTION fail_event_insert() RETURNS trigger AS $$ BEGIN RAISE EXCEPTION 'forced failure'; END $$ LANGUAGE plpgsql`);
    await testPrisma.$executeRawUnsafe(`CREATE TRIGGER fail_event_insert BEFORE INSERT ON execution_event FOR EACH ROW EXECUTE FUNCTION fail_event_insert()`);
    try {
      const res = await start(planItemIds[0]);
      expect(res.status).toBe(500);
      expect(res.body.error).toBe("Something went wrong on the server.");
      expect(await testPrisma.executionRecord.count()).toBe(0);
    } finally {
      await testPrisma.$executeRawUnsafe(`DROP TRIGGER IF EXISTS fail_event_insert ON execution_event`);
      await testPrisma.$executeRawUnsafe(`DROP FUNCTION IF EXISTS fail_event_insert()`);
    }
  });
});

describe("status transitions (X-02 to X-05)", () => {
  it("moves through scheduled → in progress → completed with dates, remarks and an append-only history", async () => {
    const { item } = await completedRotation(daysAgo(2));
    expect(item.execution).toMatchObject({ status: "completed", startedDate: daysAgo(2), completedDate: daysAgo(2), evidenceNote: "Worked the full rotation under the line leader.", version: 3 });
    const events = (await api.get(`/api/execution-records/${item.execution!.executionRecordId}/events`)).body;
    expect(events.map((e: { eventType: string; fromStatus: string | null; toStatus: string }) => [e.eventType, e.fromStatus, e.toStatus])).toEqual([
      ["created", null, "scheduled"],
      ["status_changed", "scheduled", "in_progress"],
      ["status_changed", "in_progress", "completed"],
    ]);
    expect(events[2]).toMatchObject({ effectiveDate: daysAgo(2), recordedBy: { userId: seed.viewer.userId } });
  });

  it("allows completing a scheduled action directly (start date = completion date)", async () => {
    const { planItemIds } = await finalizedPlan(app, seed.viewerToken);
    const item: Item = (await start(planItemIds[1])).body;
    const done = await setStatus(item, { status: "completed" });
    expect(done.body.execution).toMatchObject({ status: "completed", startedDate: today(), completedDate: today() });
  });

  it("refuses invalid transitions, missing reasons, bad dates and stale versions", async () => {
    const { planItemIds } = await finalizedPlan(app, seed.viewerToken);
    let item: Item = (await start(planItemIds[0])).body;
    expect((await setStatus(item, { status: "scheduled" })).status).toBe(409);
    expect((await setStatus(item, { status: "not_completed" })).status).toBe(400);
    expect((await setStatus(item, { status: "in_progress", effectiveDate: "2999-01-01" })).status).toBe(400);
    expect((await setStatus(item, { status: "in_progress", effectiveDate: "2026-02-30" })).status).toBe(400);
    expect((await setStatus(item, { status: "paused" })).status).toBe(400);
    item = (await setStatus(item, { status: "in_progress", effectiveDate: daysAgo(1) })).body;
    expect((await setStatus(item, { status: "scheduled" })).body.error).toBe("An action that is in progress cannot be set to scheduled.");
    expect((await setStatus(item, { status: "completed", effectiveDate: daysAgo(3) })).body.error).toContain("cannot be before the start date");
    const stale = await api.patch(`/api/execution-records/${item.execution!.executionRecordId}/status`, { status: "completed", expectedVersion: 1 });
    expect(stale.status).toBe(409);
    expect(stale.body.error).toContain("changed by someone else");
    item = (await setStatus(item, { status: "completed" })).body;
    expect((await setStatus(item, { status: "not_completed", remarks: "Too late to cancel" })).status).toBe(409);
  });

  it("records a not-completed action with its reason and allows re-opening it with a reason", async () => {
    const { planItemIds } = await finalizedPlan(app, seed.viewerToken);
    let item: Item = (await start(planItemIds[0])).body;
    item = (await setStatus(item, { status: "not_completed", remarks: "Cancelled: production peak in January" })).body;
    expect(item.execution).toMatchObject({ status: "not_completed" });
    expect(item.allowedTransitions).toEqual(["scheduled"]);
    expect((await setStatus(item, { status: "scheduled" })).status).toBe(400);
    item = (await setStatus(item, { status: "scheduled", remarks: "Rescheduled for the last week of January" })).body;
    expect(item.execution!.status).toBe("scheduled");
  });

  it("serialises concurrent status changes: one wins, the other must reload", async () => {
    const { planItemIds } = await finalizedPlan(app, seed.viewerToken);
    const item: Item = (await start(planItemIds[0])).body;
    const [x, y] = await Promise.all([setStatus(item, { status: "in_progress" }), setStatus(item, { status: "not_completed", remarks: "Cancelled at the same time" })]);
    expect([x.status, y.status].sort()).toEqual([200, 409]);
    expect(await testPrisma.executionEvent.count()).toBe(2);
  });

  it("updates the planned date and evidence note with a history entry", async () => {
    const { planItemIds } = await finalizedPlan(app, seed.viewerToken);
    const item: Item = (await start(planItemIds[0])).body;
    const res = await api.patch(`/api/execution-records/${item.execution!.executionRecordId}`, { scheduledDate: "2027-01-20", evidenceNote: "Briefing sheet signed", expectedVersion: 1 });
    expect(res.status).toBe(200);
    expect(res.body.execution).toMatchObject({ scheduledDate: "2027-01-20", evidenceNote: "Briefing sheet signed", version: 2, eventCount: 2 });
    expect((await api.patch(`/api/execution-records/${item.execution!.executionRecordId}`, { expectedVersion: 2 })).status).toBe(400);
  });
});

describe("reassessment (X-06 to X-09)", () => {
  it("never changes a level because an action was completed", async () => {
    await completedRotation();
    expect(await levelOf(ids.e1, ids.a)).toBe(3);
    expect(await testPrisma.competencyAssessment.count()).toBe(6);
  });

  it("records the reassessment, updates the current level, links it and keeps every earlier record", async () => {
    const decisionsBefore = await testPrisma.supervisorDecision.findMany({ orderBy: { decisionId: "asc" } });
    const { item } = await completedRotation();
    const candidate = await testPrisma.candidateAction.findFirstOrThrow({ where: { employeeId: ids.e1, processId: ids.a, actionType: "job_rotation" } });
    const res = await reassess(item, { assessedLevel: 4, assessedDate: today(), remarks: "Ran the cell alone for a full shift" });
    expect(res.status).toBe(201);
    expect(res.body).toMatchObject({ previousLevel: 3, currentLevel: 4 });
    expect(res.body.item).toMatchObject({ currentLevel: 4, levelAtPlan: 3, canReassess: false, allowedTransitions: [] });
    expect(res.body.item.reassessment).toMatchObject({ assessedLevel: 4, outcome: "improved", remarks: "Ran the cell alone for a full shift", assessedBy: { userId: seed.viewer.userId } });
    expect(await levelOf(ids.e1, ids.a)).toBe(4);
    const linked = await testPrisma.competencyAssessment.findFirstOrThrow({ where: { executionRecordId: item.execution!.executionRecordId } });
    expect(linked).toMatchObject({ assessedLevel: 4, assessedByUserId: seed.viewer.userId });
    // History preserved: baseline assessment, original candidate evidence and every decision are unchanged.
    expect(await testPrisma.competencyAssessment.count()).toBe(7);
    const after = await testPrisma.candidateAction.findUniqueOrThrow({ where: { candidateActionId: candidate.candidateActionId } });
    expect(after.currentLevel).toBe(3);
    expect(after.evidence).toEqual(candidate.evidence);
    expect((await testPrisma.supervisorDecision.findMany({ orderBy: { decisionId: "asc" } })).slice(0, decisionsBefore.length)).toEqual(decisionsBefore);
    const events = (await api.get(`/api/execution-records/${item.execution!.executionRecordId}/events`)).body;
    expect(events.at(-1)).toMatchObject({ eventType: "reassessed", remarks: expect.stringContaining("Reassessed at level 4 (was 3).") });
  });

  it("allows an unchanged or lower level and reports the outcome", async () => {
    const { item } = await completedRotation();
    const res = await reassess(item, { assessedLevel: 2, assessedDate: today() });
    expect(res.body).toMatchObject({ previousLevel: 3, currentLevel: 2, item: { reassessment: { outcome: "declined" } } });
  });

  it("refuses a reassessment before completion, a second one, and re-opening after it", async () => {
    const { planItemIds } = await finalizedPlan(app, seed.viewerToken);
    let item: Item = (await start(planItemIds[0])).body;
    item = (await setStatus(item, { status: "in_progress" })).body;
    const early = await reassess(item, { assessedLevel: 4, assessedDate: today() });
    expect(early.status).toBe(409);
    expect(early.body.error).toBe("Only a completed action can be reassessed.");
    item = (await setStatus(item, { status: "completed" })).body;
    item = (await reassess(item, { assessedLevel: 4, assessedDate: today() })).body.item;
    expect((await reassess(item, { assessedLevel: 3, assessedDate: today() })).body.error).toBe("This action has already been reassessed.");
    expect((await setStatus(item, { status: "in_progress", remarks: "Re-open after reassessment" })).status).toBe(409);
  });

  it("validates level, dates and chronological order", async () => {
    const { item } = await completedRotation(daysAgo(3));
    expect((await reassess(item, { assessedLevel: 5, assessedDate: today() })).status).toBe(400);
    expect((await reassess(item, { assessedLevel: -1, assessedDate: today() })).status).toBe(400);
    expect((await reassess(item, { assessedLevel: 4, assessedDate: "2999-01-01" })).status).toBe(400);
    expect((await reassess(item, { assessedLevel: 4, assessedDate: daysAgo(4) })).body.error).toContain("cannot be before the completion date");
    // A newer ordinary assessment exists: a back-dated reassessment would not decide the current level.
    const ordinary = await api.post("/api/assessments", { employeeId: ids.e1, processId: ids.a, assessedLevel: 3, assessedDate: daysAgo(1) });
    expect(ordinary.status).toBe(201);
    const backdated = await reassess(item, { assessedLevel: 4, assessedDate: daysAgo(2) });
    expect(backdated.status).toBe(409);
    expect(backdated.body.error).toContain("A newer assessment is already recorded");
    expect(await levelOf(ids.e1, ids.a)).toBe(3);
    expect((await reassess(item, { assessedLevel: 4, assessedDate: today() })).status).toBe(201);
  });

  it("refuses links to another employee's or an incomplete execution through the general assessment route (IDOR)", async () => {
    const { item, planItemIds } = await completedRotation();
    const id = item.execution!.executionRecordId;
    const other = await api.post("/api/assessments", { employeeId: ids.e3, processId: ids.a, assessedLevel: 3, assessedDate: today(), executionRecordId: id });
    expect(other.status).toBe(409);
    expect(other.body.error).toBe("This execution record belongs to a different employee or process.");
    const otherProcess = await api.post("/api/assessments", { employeeId: ids.e1, processId: ids.b, assessedLevel: 3, assessedDate: today(), executionRecordId: id });
    expect(otherProcess.status).toBe(409);
    const training: Item = (await start(planItemIds[1])).body;
    const incomplete = await api.post("/api/assessments", { employeeId: ids.e3, processId: ids.a, assessedLevel: 3, assessedDate: today(), executionRecordId: training.execution!.executionRecordId });
    expect(incomplete.body.error).toBe("Only a completed action can be reassessed.");
    expect(await levelOf(ids.e3, ids.a)).toBe(2);
    expect((await api.post("/api/assessments", { employeeId: ids.e1, processId: ids.a, assessedLevel: 3, assessedDate: today(), executionRecordId: 999999 })).status).toBe(404);
  });

  it("serialises concurrent reassessments: only one is recorded", async () => {
    const { item } = await completedRotation();
    const [x, y] = await Promise.all([reassess(item, { assessedLevel: 4, assessedDate: today() }), reassess(item, { assessedLevel: 2, assessedDate: today() })]);
    expect([x.status, y.status].sort()).toEqual([201, 409]);
    expect(await testPrisma.competencyAssessment.count({ where: { executionRecordId: item.execution!.executionRecordId } })).toBe(1);
  });

  it("feeds the reassessed level into the next planning analysis", async () => {
    const gapRow = async () =>
      ((await api.get("/api/analysis/skill-gaps")).body.rows as { employeeId: number; processId: number; gap: number }[]).find((r) => r.employeeId === ids.e1 && r.processId === ids.a);
    expect((await gapRow())?.gap).toBe(1);
    const { item } = await completedRotation();
    await reassess(item, { assessedLevel: 4, assessedDate: today() });
    expect((await gapRow())?.gap ?? 0).toBe(0);
    const preview = (await api.get(`/api/planning/preview/${PERIOD}`)).body;
    const all = [...preview.recommendations, ...preview.rejected] as { employeeId: number; processId: number }[];
    expect(all.some((c) => c.employeeId === ids.e1 && c.processId === ids.a)).toBe(false);
  });
});
