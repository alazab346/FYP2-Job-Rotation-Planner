// Mock mode: runs the real planning engine in the browser over the mock tables, so the analysis and
// preview screens show the same calculations as the API. The mock rule vocabulary is mapped here.
import {
  PlanningInputError,
  analyseCoverage,
  analyseSkillGaps,
  runPlanningPreview,
  type CoverageReport,
  type PlanPreview,
  type RuleConfig,
  type ScoringConfigInput,
  type SkillGapReport,
  type WorkforceData,
} from "@job-planner/planner-engine";
import {
  assessments,
  availability,
  competencies,
  constraintRules,
  eligibility,
  employees,
  operationalNeeds,
  planningSettings,
  processes,
  scoringConfigurations,
} from "./data";

const LATENCY_MS = 300;
function respond<T>(compute: () => T): Promise<T> {
  return new Promise((resolve, reject) =>
    setTimeout(() => {
      try {
        resolve(compute());
      } catch (error) {
        reject(error instanceof PlanningInputError ? new Error(error.issues.join(" ")) : error);
      }
    }, LATENCY_MS),
  );
}

function mockRules(): RuleConfig {
  const rule = (type: string) => constraintRules.find((r) => r.constraintType === type);
  const on = (type: string) => rule(type)?.isActive ?? false;
  const whole = (type: string, fallback: number) => {
    const n = Number(rule(type)?.parameterValue);
    return Number.isInteger(n) ? n : fallback;
  };
  const certified = [
    ...new Set(
      constraintRules.filter((r) => r.isActive && r.constraintType === "safety_certification").map((r) => Number(r.parameterValue)).filter(Number.isInteger),
    ),
  ];
  return {
    qualifiedThreshold: planningSettings.qualifiedBackupLevel,
    level0Policy: "exclude",
    restriction: { active: on("process_restriction") },
    certification: { active: certified.length > 0, requiredProcessIds: certified },
    prerequisite: { active: on("prerequisite_level"), minLevel: whole("prerequisite_level", 2) },
    availability: { active: on("availability"), partialPolicy: rule("availability")?.parameterValue === "partial:training_only" ? "training_only" : "blocked" },
    minimumCoverage: { active: on("minimum_coverage") },
    shiftCompatibility: { active: on("shift_compatibility") },
    trainer: { active: on("mentor_level"), minLevel: whole("mentor_level", 4), maxLearnersPerTrainer: on("mentor_capacity") ? Math.max(1, whole("mentor_capacity", 2)) : 2 },
    actionLimit: { active: on("action_count_limit"), maxActions: whole("action_count_limit", 12) },
  };
}

function workforce(): WorkforceData {
  const stats = new Map<number, { count: number; latest: string | null }>();
  for (const a of assessments) {
    const s = stats.get(a.competencyId) ?? { count: 0, latest: null };
    stats.set(a.competencyId, { count: s.count + 1, latest: !s.latest || a.assessedDate > s.latest ? a.assessedDate : s.latest });
  }
  return {
    employees: employees.map((e) => ({ employeeId: e.employeeId, name: e.name, isActive: e.isActive })),
    processes: processes.map((p) => ({
      processId: p.processId,
      name: p.name,
      isActive: p.isActive,
      minQualifiedOperators: p.minQualifiedOperators,
      criticalityRating: p.criticalityRating,
    })),
    competencies: competencies.map((c) => ({
      employeeId: c.employeeId,
      processId: c.processId,
      currentLevel: c.currentLevel,
      targetLevel: c.targetLevel,
      assessmentCount: stats.get(c.competencyId)?.count ?? 0,
      latestAssessmentDate: stats.get(c.competencyId)?.latest ?? null,
    })),
    eligibility: eligibility.map(({ employeeId, processId, eligibilityType, status }) => ({ employeeId, processId, eligibilityType, status })),
  };
}

/** Same rule as the API: the newest version effective on the first day of the period. */
function scoringFor(period: string): ScoringConfigInput | null {
  const chosen = [...scoringConfigurations]
    .filter((c) => c.effectiveDate <= `${period}-01`)
    .sort((a, b) => b.effectiveDate.localeCompare(a.effectiveDate) || b.configId - a.configId)[0];
  return chosen ? { ...chosen } : null;
}

export const getSkillGapReport = (): Promise<SkillGapReport> => respond(() => analyseSkillGaps(workforce(), mockRules()));

export const getCoverageReport = (period: string): Promise<CoverageReport> =>
  respond(() => analyseCoverage({ ...workforce(), period, availability, rules: mockRules() }));

export const getPlanPreview = (period: string): Promise<PlanPreview> =>
  respond(() =>
    runPlanningPreview({
      ...workforce(),
      period,
      availability,
      operationalNeeds,
      rules: mockRules(),
      scoring: scoringFor(period),
      scales: { skillGap: 4, criticality: 5, operationalNeed: 5, backupRisk: null },
    }),
  );
