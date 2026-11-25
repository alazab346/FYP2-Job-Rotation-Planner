// Flexible month and date selection (Phase 3): any valid month, historical or future, with or without records; strict
// validation; role-based access on every date-driven endpoint; employee isolation; the progress reporting window.
// Runs only against planner_test (test-setup.ts refuses any other database).
import request from "supertest";
import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, it } from "vitest";
import { createApp } from "../app.js";
import { cleanTestData, seedTestData, setupTestDatabase, testPrisma, type TestSeed } from "../test-setup.js";
import { BASELINE_DATE, PERIOD, client, finalizedPlan, seedWorkflow, today, type WorkflowIds } from "../test-workflow-fixture.js";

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

const IN_BOUNDS = ["2027-01", "2027-08", "2028-12", "2000-01", "2100-12", "2025-06"];
const OUT_OF_BOUNDS = ["1999-12", "2101-01", "2027-00", "2027-13", "2027-1", "27-01", "2027-01-01", "garbage"];

describe("period validation (every route that takes a month)", () => {
  const readRoutes = (p: string) => [`/api/planning/preview/${p}`, `/api/analysis/coverage/${p}`, `/api/execution?period=${p}`, `/api/analytics/overview?period=${p}`, `/api/monthly-plans?period=${p}`];

  it.each(OUT_OF_BOUNDS)("rejects %j with 400 on every month-driven read", async (p) => {
    for (const url of readRoutes(p)) expect((await api.get(url)).status, url).toBe(400);
  });

  it("rejects months outside the bounds when saving a plan, with a message that states them", async () => {
    for (const p of ["2101-01", "1999-12", "2027-13"]) {
      const res = await api.post("/api/monthly-plans", { period: p });
      expect(res.status, p).toBe(400);
    }
    const res = await api.get("/api/planning/preview/2101-01");
    expect(res.body.error).toBe("Invalid planning period. Use YYYY-MM format (2000-01 to 2100-12).");
    expect(await testPrisma.monthlyPlan.count()).toBe(0);
  });

  it("applies the same bounds to the admin month routes", async () => {
    for (const url of ["/api/availability/2101-01", "/api/operational-needs/1999-12"]) expect((await api.get(url, seed.adminToken)).status, url).toBe(400);
  });

  it("rejects impossible calendar dates in every date field", async () => {
    const { planItemIds } = await finalizedPlan(app, seed.viewerToken);
    expect((await api.post("/api/execution-records", { planItemId: planItemIds[0], scheduledDate: "2027-02-30" })).status).toBe(400);
    expect((await api.post("/api/execution-records", { planItemId: planItemIds[0], scheduledDate: "2027-2-5" })).status).toBe(400);
    expect((await api.post("/api/assessments", { employeeId: ids.e1, processId: ids.a, assessedLevel: 3, assessedDate: "2026-02-30" })).status).toBe(400);
    const weights = { skillGapWeight: 0.35, backupRiskWeight: 0.3, criticalityWeight: 0.2, operationalNeedWeight: 0.15, normalizationMethod: "min_max" };
    expect((await api.post("/api/scoring-configurations", { ...weights, effectiveDate: "2027-02-30" }, seed.adminToken)).status).toBe(400);
    expect((await api.post("/api/scoring-configurations", { ...weights, effectiveDate: "2028-02-29" }, seed.adminToken)).status).toBe(201);
    expect((await api.post("/api/scoring-configurations", { ...weights, effectiveDate: "2027-02-29" }, seed.adminToken)).status).toBe(400);
  });
});

describe("any month can be chosen, with or without records", () => {
  it.each(["2027-08", "2028-12", "2025-06", "2100-12"])("returns an honest empty result for %s, echoing the requested month", async (p) => {
    const execution = (await api.get(`/api/execution?period=${p}`)).body;
    expect(execution).toMatchObject({ period: p, plan: null, items: [] });
    const plans = (await api.get(`/api/monthly-plans?period=${p}`)).body;
    expect(plans).toEqual({ total: 0, items: [] });
    const overview = (await api.get(`/api/analytics/overview?period=${p}`)).body;
    expect(overview.period).toBe(p);
    expect(overview.plan).toBeNull();
    expect(overview.notes).toContain(`No monthly plan has been saved for ${p}.`);
    const coverage = (await api.get(`/api/analysis/coverage/${p}`)).body;
    expect(coverage.period).toBe(p);
    expect(coverage.warnings.map((w: { code: string }) => w.code)).toContain("no_availability_data");
  });

  it("explains a month that cannot be planned instead of substituting another one", async () => {
    // No scoring version is in force before 2027-01-01.
    const early = await api.get("/api/planning/preview/2026-08");
    expect(early.status).toBe(422);
    expect(early.body.error).toContain("No scoring configuration is in force for 2026-08");
    const late = await api.get("/api/planning/preview/2028-12");
    expect(late.status).toBe(200);
    expect(late.body.period).toBe("2028-12");
    expect(late.body.summary.selected).toBe(0);
    expect(late.body.warnings.map((w: { code: string }) => w.code)).toContain("no_availability_data");
  });

  it("lists saved plans for a past month while a later business month is selected", async () => {
    await finalizedPlan(app, seed.viewerToken);
    const later = (await api.get("/api/monthly-plans?period=2027-02")).body;
    expect(later.total).toBe(0);
    const jan = (await api.get(`/api/monthly-plans?period=${PERIOD}`)).body;
    expect(jan.items.map((p: { planningPeriod: string; status: string }) => [p.planningPeriod, p.status])).toEqual([[PERIOD, "finalized"]]);
    expect((await api.get(`/api/execution?period=${PERIOD}`)).body.items).toHaveLength(2);
  });

  it("keeps January 2027 reachable in demonstration mode, whose business month is February", async () => {
    await finalizedPlan(app, seed.viewerToken);
    process.env.APP_REFERENCE_DATE = "2027-02-15";
    expect((await api.get("/api/planning-settings")).body).toMatchObject({ businessDate: "2027-02-15", demonstrationMode: true });
    const execution = (await api.get(`/api/execution?period=${PERIOD}`)).body;
    expect(execution.plan.status).toBe("finalized");
    expect(execution.items.map((i: { employeeName: string }) => i.employeeName)).toEqual(["Alice Test", "Dana Test"]);
    expect((await api.get("/api/monthly-plans?status=finalized&limit=100")).body.items.map((p: { planningPeriod: string }) => p.planningPeriod)).toEqual([PERIOD]);
    expect((await api.get(`/api/analytics/overview?period=${PERIOD}`)).body.plan.status).toBe("finalized");
  });
});

describe("role access on date-driven endpoints (historical and far-future months)", () => {
  const MONTHS = ["2025-06", "2027-01", "2028-12"];
  const matrix: { name: string; url: (p: string) => string; admin: number; supervisor: number; employee: number }[] = [
    { name: "execution", url: (p) => `/api/execution?period=${p}`, admin: 403, supervisor: 200, employee: 403 },
    { name: "monthly plans", url: (p) => `/api/monthly-plans?period=${p}`, admin: 200, supervisor: 200, employee: 403 },
    { name: "dashboard overview", url: (p) => `/api/analytics/overview?period=${p}`, admin: 200, supervisor: 200, employee: 403 },
    { name: "coverage", url: (p) => `/api/analysis/coverage/${p}`, admin: 403, supervisor: 200, employee: 403 },
  ];

  it.each(MONTHS)("enforces the same permissions for %s as for any other month", async (month) => {
    for (const row of matrix) {
      const url = row.url(month);
      expect((await api.get(url, seed.adminToken)).status, `admin ${url}`).toBe(row.admin);
      expect((await api.get(url, seed.viewerToken)).status, `supervisor ${url}`).toBe(row.supervisor);
      expect((await api.get(url, seed.noPermsToken)).status, `employee ${url}`).toBe(row.employee);
      expect((await request(app).get(url)).status, `anonymous ${url}`).toBe(401);
    }
    // The preview also depends on the month's scoring version: 422 (nothing in force yet) is an answer, 403 is not.
    const preview = `/api/planning/preview/${month}`;
    expect((await api.get(preview, seed.noPermsToken)).status).toBe(403);
    expect((await request(app).get(preview)).status).toBe(401);
    for (const token of [seed.viewerToken, seed.adminToken]) expect([200, 422]).toContain((await api.get(preview, token)).status);
  });

  it("gives the Administrator no planning or execution write access through any month", async () => {
    const { planItemIds } = await finalizedPlan(app, seed.viewerToken);
    expect((await api.post("/api/monthly-plans", { period: "2028-12" }, seed.adminToken)).status).toBe(403);
    expect((await api.post("/api/execution-records", { planItemId: planItemIds[0] }, seed.adminToken)).status).toBe(403);
    expect((await api.get("/api/analytics/progress?from=2026-01&to=2026-06", seed.adminToken)).status).toBe(200);
    expect((await api.get("/api/analytics/progress?from=2026-01&to=2026-06", seed.noPermsToken)).status).toBe(403);
  });
});

describe("employee own-record access", () => {
  it("lists only the signed-in employee's actions, whatever dates or ids the request carries", async () => {
    await finalizedPlan(app, seed.viewerToken);
    const own = (await api.get("/api/me/actions", seed.noPermsToken)).body;
    expect(own).toHaveLength(1);
    expect(own[0]).toMatchObject({ processName: "Process Alpha", actionType: "job_rotation", period: PERIOD });
    for (const query of [`?period=${PERIOD}`, `?employeeId=${ids.e3}`, `?employeeId=${ids.e3}&from=2025-01&to=2028-12`, `?period=2028-12`]) {
      const res = await api.get(`/api/me/actions${query}`, seed.noPermsToken);
      expect(res.status, query).toBe(200);
      expect(res.body, query).toEqual(own);
    }
    expect(JSON.stringify(own)).not.toMatch(/Dana|Bob|Process Beta/);
  });

  it("refuses the employee every other date-driven view", async () => {
    for (const url of ["/api/execution?period=2027-01", "/api/analytics/overview?period=2027-01", "/api/analytics/progress?from=2026-01&to=2026-12", "/api/monthly-plans?period=2027-01"]) {
      expect((await api.get(url, seed.noPermsToken)).status, url).toBe(403);
    }
    // The assessment list is scoped to the signed-in employee (FR-17): asking for someone else's id changes nothing.
    const ownCompetencies = new Set((await testPrisma.competency.findMany({ where: { employeeId: ids.e1 }, select: { competencyId: true } })).map((c) => c.competencyId));
    for (const query of ["", `?employeeId=${ids.e3}`, `?employeeId=${ids.e2}&processId=${ids.a}`]) {
      const res = await api.get(`/api/assessments${query}`, seed.noPermsToken);
      expect(res.status, query).toBe(200);
      expect(res.body.length, query).toBeGreaterThan(0);
      expect(res.body.every((a: { competencyId: number }) => ownCompetencies.has(a.competencyId)), query).toBe(true);
    }
    expect((await api.get("/api/me/assessments", seed.noPermsToken)).status).toBe(200);
    expect((await api.get("/api/planning-settings", seed.noPermsToken)).status).toBe(200);
  });

  it("returns only the employee's own assessments", async () => {
    const rows = (await api.get("/api/me/assessments", seed.noPermsToken)).body as { processName: string; assessedDate: string }[];
    expect(rows).toHaveLength(2);
    expect(rows.every((r) => r.assessedDate === BASELINE_DATE)).toBe(true);
    const other = (await api.get(`/api/me/assessments?employeeId=${ids.e3}`, seed.noPermsToken)).body;
    expect(other).toEqual(rows);
  });
});

describe("progress report window", () => {
  const months = async (query: string) => (await api.get(`/api/analytics/progress${query}`)).body.months.map((m: { period: string }) => m.period);
  const thisMonth = () => today().slice(0, 7);

  it("shows months from the first assessment to the business month, never beyond", async () => {
    expect((await api.get("/api/analytics/progress?from=2026-01&to=2028-12")).status).toBe(400); // 36 months
    const ok = await months(`?from=2026-01&to=2027-12`);
    expect(ok[0]).toBe("2026-01");
    expect(ok.at(-1)).toBe(thisMonth());
    expect(ok.every((p: string) => p <= thisMonth())).toBe(true);
  });

  it("returns no months for a range wholly in the future or before any history", async () => {
    expect(await months("?from=2028-01&to=2028-03")).toEqual([]);
    expect(await months("?from=2024-01&to=2024-06")).toEqual([]);
    expect((await api.get("/api/analytics/progress?from=2028-01&to=2028-03")).body.limitations.join(" ")).toMatch(/not shown/);
  });

  it("limits the window to 24 months and rejects reversed or invalid ranges", async () => {
    expect((await api.get("/api/analytics/progress?from=2025-01&to=2026-12")).status).toBe(200);
    expect((await api.get("/api/analytics/progress?from=2025-01&to=2027-01")).status).toBe(400);
    expect((await api.get("/api/analytics/progress?from=2027-05&to=2027-01")).status).toBe(400);
    for (const q of ["?from=2027-13", "?to=1999-12", "?from=2101-01&to=2101-02", "?from=garbage"]) expect((await api.get(`/api/analytics/progress${q}`)).status, q).toBe(400);
  });

  it("follows the demonstration business month and still never projects beyond it", async () => {
    process.env.APP_REFERENCE_DATE = "2027-02-15";
    await testPrisma.competencyAssessment.updateMany({ data: { assessedDate: new Date("2026-12-31T00:00:00Z") } });
    expect(await months("?from=2026-10&to=2027-06")).toEqual(["2026-12", "2027-01", "2027-02"]);
    expect(await months("?from=2027-03&to=2027-06")).toEqual([]);
  });
});
