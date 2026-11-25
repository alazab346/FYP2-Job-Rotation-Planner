// Read-only workforce analytics for the dashboard and the progress report (FR-41 to FR-45; docs/decisions.md
// X-11). Gap and coverage figures always come from the planning engine (analyseSkillGaps, analyseCoverage); this
// module only prepares their input and counts workflow rows. Nothing is written.
import { analyseCoverage, analyseSkillGaps, type CompetencyInput } from "@job-planner/planner-engine";
import { HttpError } from "../lib/http-error.js";
import { prisma } from "../lib/prisma.js";
import { toIsoDate, todayIso } from "../lib/dates.js";
import { isPlanningPeriod } from "../lib/validation.js";
import { assertConfigured, runEngine } from "./engine-errors.js";
import { listExecution } from "./execution.js";
import { prepareAnalysis } from "./planning-input.js";
import type { ActionType, ActionTypeOutcome, AnalyticsOverview, PlanItemCounts, PlanItemStatus, ProgressPoint, ProgressReport, SavedPlanStatus } from "./monthly-plan-types.js";

/** Longest progress range in months (keeps the report readable and the calculation bounded). */
export const MAX_PROGRESS_MONTHS = 24;

const addMonths = (period: string, n: number) => {
  const [y, m] = period.split("-").map(Number);
  const d = new Date(Date.UTC(y, m - 1 + n, 1));
  return `${d.getUTCFullYear()}-${String(d.getUTCMonth() + 1).padStart(2, "0")}`;
};
const monthEnd = (period: string) => {
  const [y, m] = period.split("-").map(Number);
  return new Date(Date.UTC(y, m, 0)).toISOString().slice(0, 10);
};
const monthsBetween = (from: string, to: string) => {
  const out: string[] = [];
  for (let p = from; p <= to; p = addMonths(p, 1)) out.push(p);
  return out;
};

// ---------------------------------------------------------------- overview (dashboard)

const emptyItemCounts = (): PlanItemCounts => ({ total: 0, pending: 0, approved: 0, modified: 0, rejected: 0, needs_review: 0 });
const emptyOutcome = (): ActionTypeOutcome => ({ executable: 0, completed: 0, reassessed: 0, improved: 0 });

/** Dashboard figures for one planning period. Counts only; no employee is named. */
export async function overview(period: string): Promise<AnalyticsOverview> {
  const notes: string[] = [];
  const [activeEmployees, activeProcesses, activeWorkstations, prepared, plan, execution] = await Promise.all([
    prisma.employee.count({ where: { isActive: true } }),
    prisma.process.count({ where: { isActive: true } }),
    prisma.workstation.count({ where: { isActive: true } }),
    prepareAnalysis(period),
    prisma.monthlyPlan.findUnique({ where: { activePeriod: period }, select: { monthlyPlanId: true, status: true } }),
    listExecution(period),
  ]);

  let gaps: AnalyticsOverview["gaps"] = null;
  let coverage: AnalyticsOverview["coverage"] = null;
  if (prepared.issues.length) {
    notes.push(`Gap and coverage figures are unavailable: ${prepared.issues.join(" ")}`);
  } else {
    const g = runEngine(() => analyseSkillGaps(prepared.input, prepared.rules)).summary;
    gaps = { openGaps: g.openGaps, totalGapLevels: g.totalGapLevels, employeesWithGaps: g.employeesWithGaps, plannableGaps: g.plannableGaps };
    const c = runEngine(() => analyseCoverage({ ...prepared.input, rules: prepared.rules }));
    coverage = {
      qualifiedThreshold: c.qualifiedThreshold,
      belowMinimum: c.summary.belowMinimum,
      atMinimum: c.summary.atMinimum,
      aboveMinimum: c.summary.aboveMinimum,
      monthlyBelowMinimum: c.summary.monthlyBelowMinimum,
      processes: c.processes.map((p) => ({
        processId: p.processId,
        processName: p.processName,
        minQualifiedOperators: p.minQualifiedOperators,
        baselineQualified: p.baseline.qualifiedCount,
        monthlyQualified: p.monthly.qualifiedCount,
        status: p.baseline.status,
      })),
    };
    if (c.warnings.some((w) => w.code === "no_availability_data")) notes.push(`No availability is recorded for ${period}, so monthly coverage is zero.`);
  }

  let planSummary: AnalyticsOverview["plan"] = null;
  if (plan) {
    const grouped = await prisma.monthlyPlanItem.groupBy({ by: ["status"], where: { monthlyPlanId: plan.monthlyPlanId }, _count: { _all: true } });
    const counts = emptyItemCounts();
    for (const g of grouped) {
      counts[g.status as PlanItemStatus] = g._count._all;
      counts.total += g._count._all;
    }
    planSummary = { monthlyPlanId: plan.monthlyPlanId, status: plan.status as SavedPlanStatus, counts };
    if (plan.status !== "finalized") notes.push(`The ${period} plan is not finalised yet, so no action can be executed.`);
  } else {
    notes.push(`No monthly plan has been saved for ${period}.`);
  }

  const byActionType: Record<ActionType, ActionTypeOutcome> = { training: emptyOutcome(), job_rotation: emptyOutcome() };
  const reassessment = { reassessed: 0, improved: 0, unchanged: 0, declined: 0 };
  for (const item of execution.items) {
    const t = byActionType[item.actionType];
    t.executable++;
    if (item.execution?.status === "completed") t.completed++;
    if (item.reassessment) {
      t.reassessed++;
      reassessment.reassessed++;
      reassessment[item.reassessment.outcome]++;
      if (item.reassessment.outcome === "improved") t.improved++;
    }
  }
  const c = execution.counts;
  return {
    period,
    workforce: { activeEmployees, activeProcesses, activeWorkstations },
    gaps,
    coverage,
    plan: planSummary,
    execution: { ...c, completionRate: c.executable ? Math.round((c.completed / c.executable) * 1000) / 1000 : null, byActionType },
    reassessment,
    notes,
  };
}

// ---------------------------------------------------------------- progress over time (FR-45)

export function progressRange(from: string | undefined, to: string | undefined, latestDataMonth: string | null): { from: string; to: string } {
  for (const [label, value] of [["from", from], ["to", to]] as const)
    if (value !== undefined && !isPlanningPeriod(value)) throw new HttpError(400, `Invalid ${label} period. Use YYYY-MM format.`);
  const current = todayIso().slice(0, 7);
  const end = to ?? (latestDataMonth && latestDataMonth > current ? latestDataMonth : current);
  const start = from ?? addMonths(end, -5);
  if (start > end) throw new HttpError(400, "The start period must not be after the end period.");
  if (monthsBetween(start, end).length > MAX_PROGRESS_MONTHS) throw new HttpError(400, `Choose a range of at most ${MAX_PROGRESS_MONTHS} months.`);
  return { from: start, to: end };
}

/**
 * Month-by-month competency and coverage, reconstructed from the assessment history (levels as of each month end)
 * and evaluated with the engine. Months before the first recorded assessment are left out.
 */
export async function progress(fromParam?: string, toParam?: string): Promise<ProgressReport> {
  const latest = await prisma.competencyAssessment.findFirst({ orderBy: { assessedDate: "desc" }, select: { assessedDate: true } });
  const { from, to } = progressRange(fromParam, toParam, latest ? toIsoDate(latest.assessedDate).slice(0, 7) : null);
  const end = monthEnd(to);

  const [prepared, competencies, assessments, completed] = await Promise.all([
    prepareAnalysis(null),
    prisma.competency.findMany({ select: { competencyId: true, employeeId: true, processId: true, targetLevel: true } }),
    prisma.competencyAssessment.findMany({
      where: { assessedDate: { lte: new Date(`${end}T00:00:00Z`) } },
      select: { competencyId: true, assessedLevel: true, assessedDate: true, assessmentId: true },
      orderBy: [{ assessedDate: "asc" }, { assessmentId: "asc" }],
    }),
    prisma.executionRecord.findMany({
      where: { executionStatus: "completed", completedAt: { lte: new Date(`${end}T23:59:59Z`) } },
      select: { completedAt: true },
    }),
  ]);
  assertConfigured(prepared.issues);
  const { rules, input } = prepared;
  const activeE = new Set(input.employees.filter((e) => e.isActive).map((e) => e.employeeId));
  const activeProcesses = input.processes.filter((p) => p.isActive).sort((a, b) => a.processId - b.processId);
  const activeP = new Set(activeProcesses.map((p) => p.processId));

  const history = new Map<number, { level: number; date: string }[]>();
  for (const a of assessments) history.set(a.competencyId, [...(history.get(a.competencyId) ?? []), { level: a.assessedLevel, date: toIsoDate(a.assessedDate) }]);

  const months: ProgressPoint[] = [];
  // Months after the business month have no history yet: they are left out rather than extended from today's levels.
  const lastMonth = todayIso().slice(0, 7);
  for (const period of monthsBetween(from, to)) {
    if (period > lastMonth) break;
    const asOf = monthEnd(period);
    const comps: CompetencyInput[] = [];
    let assessedInMonth = 0;
    let improvements = 0;
    for (const c of competencies) {
      const rows = (history.get(c.competencyId) ?? []).filter((r) => r.date <= asOf);
      if (!rows.length) continue;
      const last = rows[rows.length - 1];
      comps.push({ employeeId: c.employeeId, processId: c.processId, currentLevel: last.level, targetLevel: c.targetLevel, assessmentCount: rows.length, latestAssessmentDate: last.date });
      rows.forEach((r, i) => {
        if (r.date.slice(0, 7) !== period) return;
        assessedInMonth++;
        if (i > 0 && r.level > rows[i - 1].level) improvements++;
      });
    }
    const counted = comps.filter((c) => activeE.has(c.employeeId) && activeP.has(c.processId));
    if (!counted.length) continue;
    const data = { ...input, competencies: comps };
    const coverage = runEngine(() => analyseCoverage({ ...data, period, availability: [], rules }));
    const gaps = runEngine(() => analyseSkillGaps(data, rules));
    months.push({
      period,
      avgLevel: Math.round((counted.reduce((s, c) => s + c.currentLevel, 0) / counted.length) * 100) / 100,
      totalGap: gaps.summary.totalGapLevels,
      qualified: Object.fromEntries(coverage.processes.map((p) => [p.processId, p.baseline.qualifiedCount])),
      assessments: assessedInMonth,
      improvements,
      actionsCompleted: completed.filter((r) => r.completedAt && toIsoDate(r.completedAt).slice(0, 7) === period).length,
    });
  }

  const limitations = [
    "Competency levels are reconstructed from the assessment history as at each month end; months before the first recorded assessment are not shown.",
    "Targets, restrictions, certifications, the qualified-backup threshold and process minimums are today's values, because they are not stored historically.",
    "Qualified operators are baseline qualified coverage (level threshold+, no active restriction, certified where required); monthly availability is not included.",
    "Months after the current business month are not shown: there is no history for them yet, and figures are never projected.",
  ];
  return {
    threshold: rules.qualifiedThreshold,
    processes: activeProcesses.map((p) => ({ processId: p.processId, name: p.name, minQualifiedOperators: p.minQualifiedOperators })),
    months,
    limitations,
  };
}
