// Prepares engine input from PostgreSQL (read-only). All tables are read in one parallel batch, filtered
// by period where the data is per period, so the number of queries does not grow with the workforce.
import type { CoverageInput, EngineWarning, PlanningInput, WorkforceData } from "@job-planner/planner-engine";
import { prisma } from "../lib/prisma.js";
import { FACTOR_SCALES, noScoringMessage, resolveRules, scoringConfigFor, type ResolvedRules } from "./planning-rules.js";

const isoDate = (d: Date | null) => (d ? d.toISOString().slice(0, 10) : null);

async function loadTables(period: string | null) {
  const [employees, processes, competencies, assessments, eligibility, availability, needs, rules] = await Promise.all([
    prisma.employee.findMany({ select: { employeeId: true, name: true, isActive: true }, orderBy: { employeeId: "asc" } }),
    prisma.process.findMany({
      select: { processId: true, name: true, isActive: true, minQualifiedOperators: true, criticalityRating: true },
      orderBy: { processId: "asc" },
    }),
    prisma.competency.findMany({
      select: { competencyId: true, employeeId: true, processId: true, currentLevel: true, targetLevel: true },
      orderBy: [{ employeeId: "asc" }, { processId: "asc" }],
    }),
    prisma.competencyAssessment.groupBy({ by: ["competencyId"], _count: { _all: true }, _max: { assessedDate: true } }),
    prisma.employeeProcessEligibility.findMany({
      select: { employeeId: true, processId: true, eligibilityType: true, status: true },
      orderBy: { eligibilityId: "asc" },
    }),
    period
      ? prisma.employeeAvailability.findMany({
          where: { planningPeriod: period },
          select: { employeeId: true, planningPeriod: true, shiftIdentifier: true, availabilityStatus: true },
          orderBy: [{ employeeId: "asc" }, { shiftIdentifier: "asc" }],
        })
      : Promise.resolve([]),
    period
      ? prisma.operationalNeed.findMany({ where: { planningPeriod: period }, select: { processId: true, planningPeriod: true, needLevel: true } })
      : Promise.resolve([]),
    prisma.constraintRule.findMany({ select: { constraintId: true, constraintType: true, parameterValue: true, isActive: true } }),
  ]);
  const stats = new Map(assessments.map((a) => [a.competencyId, a]));
  const data: WorkforceData = {
    employees,
    processes,
    competencies: competencies.map((c) => ({
      employeeId: c.employeeId,
      processId: c.processId,
      currentLevel: c.currentLevel,
      targetLevel: c.targetLevel,
      assessmentCount: stats.get(c.competencyId)?._count._all ?? 0,
      latestAssessmentDate: isoDate(stats.get(c.competencyId)?._max.assessedDate ?? null),
    })),
    eligibility,
  };
  return { data, availability, needs, resolved: resolveRules(rules) };
}

export interface Prepared<T> {
  input: T;
  rules: ResolvedRules["rules"];
  warnings: EngineWarning[];
  /** Configuration problems that stop the calculation (reported as 422). */
  issues: string[];
}

/** Input for gap analysis (period-independent) and coverage (period-specific availability). */
export async function prepareAnalysis(period: string | null): Promise<Prepared<WorkforceData & { period: string; availability: PlanningInput["availability"] }>> {
  const { data, availability, resolved } = await loadTables(period);
  return {
    input: { ...data, period: period ?? "", availability },
    rules: resolved.rules,
    warnings: resolved.warnings.analysis,
    issues: resolved.issues.analysis,
  };
}

/** Input for the planning preview of one period. */
export async function preparePlanning(period: string): Promise<Prepared<PlanningInput>> {
  const [{ data, availability, needs, resolved }, configs] = await Promise.all([loadTables(period), prisma.scoringConfiguration.findMany()]);
  const scoring = scoringConfigFor(configs, period);
  const issues = [...resolved.issues.analysis, ...resolved.issues.planning];
  if (!scoring) issues.push(noScoringMessage(configs, period));
  return {
    input: { ...data, period, availability, operationalNeeds: needs, rules: resolved.rules, scoring, scales: FACTOR_SCALES },
    rules: resolved.rules,
    warnings: [...resolved.warnings.analysis, ...resolved.warnings.planning],
    issues,
  };
}

/** Current inputs for revalidating a saved plan's actions (FR-36): same rules as planning, no scoring needed. */
export async function prepareRevalidation(period: string): Promise<Prepared<CoverageInput>> {
  const { data, availability, resolved } = await loadTables(period);
  return {
    input: { ...data, period, availability, rules: resolved.rules },
    rules: resolved.rules,
    warnings: [...resolved.warnings.analysis, ...resolved.warnings.planning],
    issues: [...resolved.issues.analysis, ...resolved.issues.planning],
  };
}
