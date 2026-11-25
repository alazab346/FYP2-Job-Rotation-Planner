import { createElement, type ReactNode } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import type { AnalyticsOverview, Competency, Employee, Process, ProgressReport } from "@job-planner/shared";
import type { ReportCoverage, ReportPlan } from "@/api/reports";
import { REPORT_DISCLAIMER, formatGeneratedAt, reportDateFacts } from "./report-dates";
import { buildBackupRisk, buildExecution, buildProgress, buildRecommendations, buildSummary, buildTrainingGaps, latestSnapshot, qualifiedPairs } from "./sections";

const html = (n: ReactNode) => renderToStaticMarkup(createElement("div", null, n));
const text = (n: ReactNode) => html(n).replace(/<[^>]+>/g, " ").replace(/\s+/g, " ");

const month = (period: string, totalGap: number, qualified: Record<number, number>): ProgressReport["months"][number] => ({
  period,
  avgLevel: 1.2,
  totalGap,
  qualified,
  assessments: 0,
  improvements: 0,
  actionsCompleted: 0,
});
const progress = (months: ProgressReport["months"]): ProgressReport => ({
  threshold: 3,
  processes: [{ processId: 1, name: "Mechanical assembly and long process name", minQualifiedOperators: 2 }],
  months,
  limitations: [],
});
const coverage = { threshold: 3, basis: "basis", processes: [] } as unknown as ReportCoverage;

// Real shape of the January 2027 report: month-end gap 54, latest snapshot 53 after a reassessment on 2027-02-15.
const trend = progress([month("2026-12", 54, { 1: 17, 2: 17 }), month("2027-01", 54, { 1: 17, 2: 17 })]);
const emp = (id: number, isActive = true) => ({ employeeId: id, name: `E${id}`, isActive }) as Employee;
const proc = (id: number, name = `P${id}`, isActive = true) => ({ processId: id, name, isActive, criticalityRating: 3 }) as Process;
const comp = (employeeId: number, processId: number, currentLevel: number, targetLevel: number) =>
  ({ competencyId: employeeId * 100 + processId, employeeId, processId, currentLevel, targetLevel }) as Competency;

describe("qualification count semantics", () => {
  it("sums employee–process pairs, not distinct employees", () => {
    expect(qualifiedPairs({ 1: 17, 2: 17 })).toBe(34);
  });
  it("is labelled as employee–process qualifications with an explanation, never as 'qualified operators'", () => {
    const t = text(buildSummary({ progress: trend, coverage, plan: null, period: "2027-01" }).intro);
    expect(t).toContain("Employee–process qualifications (L3+)");
    expect(t).toContain("One employee can qualify for several processes");
    expect(t).not.toMatch(/Qualified operators \(L3/);
    expect(t).toContain("34");
  });
});

describe("historical month-end versus latest snapshot", () => {
  const employees = [emp(1), emp(2), emp(3, false)];
  const processes = [proc(1), proc(2, "Old", false)];
  const competencies = [comp(1, 1, 1, 3), comp(2, 1, 3, 3), comp(3, 1, 0, 4), comp(1, 2, 0, 4)];

  it("latest snapshot counts only active employees and processes", () => {
    const l = latestSnapshot(employees, processes, competencies, "2027-02-15");
    expect(l).toEqual({ asOf: "2027-02-15", totalGap: 2, avgLevel: 2, employeeCount: 2 });
  });
  it("labels month-end KPIs and explains a different latest snapshot", () => {
    const latest = { asOf: "2027-02-15", totalGap: 53, avgLevel: 1.21, employeeCount: 19 };
    const spec = buildSummary({ progress: trend, coverage, plan: null, period: "2027-01", latest });
    const t = text(spec.intro);
    expect(t).toContain("Total skill gap, end of Jan 2027");
    expect(t).toContain("54 levels");
    expect(t).toContain("Latest competency snapshot (as of 2027-02-15, 19 active employees): total skill gap 53 levels");
    expect(t).toContain("differs from the end of January 2027 (54)");
    expect(spec.subtitle).toContain("Selected planning period January 2027");
  });
  it("does not claim a difference when the values agree", () => {
    const latest = { asOf: "2027-02-15", totalGap: 54, avgLevel: 1.2, employeeCount: 19 };
    expect(text(buildSummary({ progress: trend, coverage, plan: null, period: "2027-01", latest }).intro)).not.toContain("differs");
  });
  it("labels snapshot sections and the trend", () => {
    expect(buildTrainingGaps({ asOf: "2027-02-15", employees, processes, competencies, coverage }).subtitle).toContain("Latest competency snapshot (as of 2027-02-15)");
    const p = buildProgress({ progress: trend, period: "2027-01" });
    expect(p.subtitle).toContain("Historical month-end values up to the selected planning month (January 2027)");
    expect(text(p.intro)).toContain("at month end");
  });
});

describe("zero-data reporting", () => {
  it("summary stays honest without any history", () => {
    const spec = buildSummary({ progress: progress([]), coverage, plan: null, period: "2030-05" });
    const t = text(spec.intro);
    expect(t).toContain("No assessment history");
    expect(t).toContain("No competency assessment history is recorded");
    expect(t).toContain("No monthly plan has been generated for May 2030");
    expect(t).not.toContain("NaN");
  });
  it("progress, recommendations and execution explain empty data", () => {
    expect(buildProgress({ progress: progress([]) }).subtitle).toMatch(/No competency assessment history/);
    expect(buildRecommendations({ plan: null, period: "2030-05" }).subtitle).toBe("No plan generated for May 2030.");
    const o = {
      execution: { executable: 0 },
      reassessment: {},
      notes: ["No monthly plan has been saved for 2030-05."],
    } as unknown as AnalyticsOverview;
    expect(buildExecution({ overview: o, period: "2030-05" }).subtitle).toContain("no finalised plan actions");
  });
});

describe("date labels", () => {
  const generatedAt = new Date(2026, 10, 24, 17, 5);
  it("normal mode shows the period and the actual time, no simulated date", () => {
    const f = reportDateFacts({ period: "2027-01", businessDate: "2026-11-24", demonstrationMode: false, generatedAt });
    expect(f.map((x) => x.label)).toEqual(["Selected planning period", "Report generated (actual time)"]);
    expect(f[1].value).toBe("2026-11-24 17:05");
  });
  it("demonstration mode adds a clearly simulated business date and keeps the real generation time", () => {
    const f = reportDateFacts({ period: "2027-01", businessDate: "2027-02-15", demonstrationMode: true, generatedAt });
    expect(f.map((x) => x.label)).toEqual(["Selected planning period", "Simulated business reference date", "Report generated (actual time)"]);
    expect(f[1].value).toBe("2027-02-15 (demonstration mode)");
    expect(f[2].value).toBe("2026-11-24 17:05");
    expect(formatGeneratedAt(generatedAt)).not.toContain("2027");
  });
  it("disclaimer drops the provisional-planner wording but keeps the synthetic data and provisional rules warning", () => {
    expect(REPORT_DISCLAIMER).not.toMatch(/provisional planner|until the tested/i);
    expect(REPORT_DISCLAIMER).toMatch(/rule-based planning engine/);
    expect(REPORT_DISCLAIMER).toMatch(/Synthetic demonstration data/);
    expect(REPORT_DISCLAIMER).toMatch(/provisional business rules/);
  });
});

describe("tables stay readable with long names", () => {
  const long = "Mechanical assembly of the very long process name that must wrap";
  it("backup risk keeps full names and wrapping headings", () => {
    const cov = {
      threshold: 3,
      basis: "b",
      processes: [{ processId: 1, name: long, criticalityRating: 5, minQualifiedOperators: 2, qualifiedCount: 3, availableQualifiedCount: 1, coverageDeficit: 1, atRisk: true, nearlyQualified: [{ name: "Operator 04" }] }],
    } as unknown as ReportCoverage;
    const spec = buildBackupRisk({ coverage: cov, period: "2027-01" });
    const markup = html(createElement("table", null, spec.table!.head, ...spec.table!.rows.map((r) => r.node)));
    expect(markup).toContain(long);
    expect(markup).not.toContain("truncate");
    expect(markup).toContain("whitespace-normal");
    expect(spec.subtitle).toContain("latest competency levels");
  });
  it("progress mini-charts do not truncate process names", () => {
    const spec = buildProgress({ progress: trend, period: "2027-01" });
    const markup = html(spec.intro);
    expect(markup).toContain("Mechanical assembly and long process name");
    expect(markup).not.toContain("truncate");
  });
  it("recommendations show full process names", () => {
    const plan = {
      status: "finalized",
      generatedDate: "2026-12-31",
      excludedCount: 1,
      items: [
        {
          planItemId: 1,
          rank: 1,
          status: "approved",
          effectiveActionType: "job_rotation",
          decisionNote: null,
          candidate: { employeeId: 15, employeeName: "Operator 15", processName: long, actionType: "job_rotation", currentLevel: 2, targetLevel: 3, priorityScore: 0.5, trainerName: null },
        },
      ],
    } as unknown as ReportPlan;
    const spec = buildRecommendations({ plan, period: "2027-01" });
    expect(html(createElement("table", null, ...spec.table!.rows.map((r) => r.node)))).toContain(long);
  });
});

describe("existing planning and execution results are reported unchanged", () => {
  it("shows 3 recommendations: 2 approved, 1 rejected; and 1 completed, 1 reassessed, 1 improved, 1 untracked", () => {
    const item = (status: string) => ({ status }) as ReportPlan["items"][number];
    const plan = { status: "finalized", generatedDate: "x", excludedCount: 0, items: [item("approved"), item("approved"), item("rejected")] } as ReportPlan;
    expect(text(buildSummary({ progress: trend, coverage, plan, period: "2027-01" }).intro)).toContain("recommends 3 actions: 2 approved, 0 modified, 1 rejected, 0 awaiting decision");
    const o = {
      execution: { executable: 2, completed: 1, completionRate: 0.5, notTracked: 1, in_progress: 0, scheduled: 0, not_completed: 0, byActionType: { training: { executable: 1, completed: 0, reassessed: 0, improved: 0 }, job_rotation: { executable: 1, completed: 1, reassessed: 1, improved: 1 } } },
      reassessment: { reassessed: 1, improved: 1, unchanged: 0, declined: 0 },
      notes: [],
    } as unknown as AnalyticsOverview;
    const spec = buildExecution({ overview: o, period: "2027-01" });
    const t = text(spec.intro);
    expect(t).toContain("Accepted actions 2 1 not yet tracked");
    expect(t).toContain("Completed 1 50% of accepted actions");
    expect(t).toContain("Verified improvements 1 1 reassessed");
    expect(spec.subtitle).toContain("dated after the planning month");
  });
});
