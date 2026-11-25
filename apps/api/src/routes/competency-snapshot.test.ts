// Historical competency snapshot ("as of" a date): reconstructed from the assessment history, read-only, scoped like the
// matrix. Runs only against planner_test (test-setup.ts refuses any other database).
import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, it } from "vitest";
import { createApp } from "../app.js";
import { cleanTestData, seedTestData, setupTestDatabase, testPrisma, type TestSeed } from "../test-setup.js";
import { BASELINE_DATE, client, seedWorkflow, today, type WorkflowIds } from "../test-workflow-fixture.js";

const app = createApp();
let seed: TestSeed;
let ids: WorkflowIds;
let api: ReturnType<typeof client>;

beforeAll(async () => {
  await setupTestDatabase();
});
beforeEach(async () => {
  delete process.env.APP_REFERENCE_DATE;
  await cleanTestData();
  seed = await seedTestData();
  ids = await seedWorkflow(seed);
  api = client(app, seed.viewerToken);
});
afterEach(() => {
  delete process.env.APP_REFERENCE_DATE;
});
afterAll(async () => {
  await testPrisma.$disconnect();
});

type Row = { employeeId: number; processId: number; level: number | null; assessedDate: string | null; targetLevel: number };
const snapshot = async (asOf: string, query = "", token?: string) => api.get(`/api/competencies/snapshot?asOf=${asOf}${query}`, token);
const levelOf = (rows: Row[], employeeId: number, processId: number) => rows.find((r) => r.employeeId === employeeId && r.processId === processId)?.level;

/** E1 / process A: baseline level 3 (BASELINE_DATE), then 4 on 2026-06-10 (and the current level follows). */
async function laterAssessment(level = 4, date = "2026-06-10", employeeId = ids.e1, processId = ids.a) {
  const c = await testPrisma.competency.findUniqueOrThrow({ where: { employeeId_processId: { employeeId, processId } } });
  await testPrisma.competencyAssessment.create({ data: { competencyId: c.competencyId, assessedByUserId: seed.viewer.userId, assessedLevel: level, assessedDate: new Date(`${date}T00:00:00Z`) } });
  await testPrisma.competency.update({ where: { competencyId: c.competencyId }, data: { currentLevel: level } });
}

describe("GET /api/competencies/snapshot", () => {
  it("returns the newest assessment on or before the date, including the date itself", async () => {
    await laterAssessment();
    const at = async (d: string) => (await snapshot(d)).body.items as Row[];
    expect(levelOf(await at(BASELINE_DATE), ids.e1, ids.a)).toBe(3); // baseline day is included
    expect(levelOf(await at("2026-06-09"), ids.e1, ids.a)).toBe(3); // the day before the reassessment
    expect(levelOf(await at("2026-06-10"), ids.e1, ids.a)).toBe(4); // the reassessment day is included
    expect(levelOf(await at(today()), ids.e1, ids.a)).toBe(4);
    // Other competencies keep their baseline level.
    expect(levelOf(await at(today()), ids.e2, ids.b)).toBe(1);
  });

  it("reports 'no assessment yet' (null) before the first assessment, never today's level", async () => {
    const day = (await snapshot("2026-01-14")).body;
    expect(day.items).toHaveLength(6);
    expect((day.items as Row[]).every((r) => r.level === null && r.assessedDate === null)).toBe(true);
    expect((await snapshot("2024-02-29")).status).toBe(200); // a leap day is a real date
  });

  it("uses the highest assessment id when two assessments share a date", async () => {
    await laterAssessment(2, "2026-06-10");
    await laterAssessment(4, "2026-06-10");
    expect(levelOf((await snapshot("2026-06-10")).body.items, ids.e1, ids.a)).toBe(4);
  });

  it("matches the current matrix for today and carries the assessment date", async () => {
    await laterAssessment();
    const current = (await api.get("/api/competencies")).body as { employeeId: number; processId: number; currentLevel: number }[];
    const snap = (await snapshot(today())).body.items as Row[];
    for (const c of current) expect(levelOf(snap, c.employeeId, c.processId)).toBe(c.currentLevel);
    expect(snap.find((r) => r.employeeId === ids.e1 && r.processId === ids.a)?.assessedDate).toBe("2026-06-10");
  });

  it("states what it cannot reconstruct, and reports today's targets as such", async () => {
    const body = (await snapshot(today())).body;
    expect(body.asOf).toBe(today());
    expect(body.limitations.join(" ")).toMatch(/Targets are today's values/);
    expect(body.limitations.join(" ")).toMatch(/not reconstructed/);
    expect((body.items as Row[]).find((r) => r.employeeId === ids.e1 && r.processId === ids.a)?.targetLevel).toBe(4);
  });

  it("filters by process and employee", async () => {
    const byProcess = (await snapshot(today(), `&processId=${ids.b}`)).body.items as Row[];
    expect(byProcess).toHaveLength(3);
    expect(byProcess.every((r) => r.processId === ids.b)).toBe(true);
    expect(((await snapshot(today(), `&employeeId=${ids.e2}`)).body.items as Row[]).every((r) => r.employeeId === ids.e2)).toBe(true);
  });

  it.each([
    ["missing date", ""],
    ["garbage", "garbage"],
    ["impossible day", "2026-02-30"],
    ["29 February in a non-leap year", "2027-02-29"],
    ["wrong format", "2026-6-1"],
    ["a month, not a date", "2026-06"],
    ["before 2000", "1999-12-31"],
  ])("rejects %s with 400", async (_name, value) => {
    const res = await api.get(`/api/competencies/snapshot${value === "" ? "" : `?asOf=${value}`}`);
    expect(res.status).toBe(400);
  });

  it("rejects a future date with a clear message, and never writes", async () => {
    const before = { a: await testPrisma.competencyAssessment.count(), c: await testPrisma.competency.findMany({ orderBy: { competencyId: "asc" } }) };
    const res = await snapshot("2100-01-01");
    expect(res.status).toBe(400);
    expect(res.body.error).toMatch(/cannot be in the future/);
    await snapshot(today());
    expect(await testPrisma.competencyAssessment.count()).toBe(before.a);
    expect(await testPrisma.competency.findMany({ orderBy: { competencyId: "asc" } })).toEqual(before.c);
  });

  it("follows the demonstration business date for the future limit (and nothing else)", async () => {
    process.env.APP_REFERENCE_DATE = "2027-02-15";
    expect((await snapshot("2027-02-15")).status).toBe(200);
    expect((await snapshot("2027-02-16")).status).toBe(400);
    delete process.env.APP_REFERENCE_DATE;
    expect((await snapshot("2027-02-15")).status).toBe(400); // normal mode: that date is in the future
  });

  it("is refused without the competency or self-service permission", async () => {
    expect((await snapshot(today(), "", seed.adminToken)).status).toBe(403);
    expect((await api.get(`/api/competencies/snapshot?asOf=${today()}`, "not-a-session")).status).toBe(401);
  });

  it("shows an employee only their own competencies, whatever employee id is requested", async () => {
    const res = await snapshot(today(), `&employeeId=${ids.e3}`, seed.noPermsToken);
    expect(res.status).toBe(200);
    const rows = res.body.items as Row[];
    expect(rows).toHaveLength(2);
    expect(rows.every((r) => r.employeeId === ids.e1)).toBe(true);
    const all = (await snapshot(today(), `&employeeId=${ids.e2}`, seed.noPermsToken)).body.items as Row[];
    expect(all.every((r) => r.employeeId === ids.e1)).toBe(true);
  });
});
