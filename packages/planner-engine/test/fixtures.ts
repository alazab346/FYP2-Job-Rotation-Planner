// Hand-built synthetic fixtures for engine tests. Not HICOM data and not derived from the
// git-ignored seed files (D-24).
import type {
  AvailabilityInput,
  CompetencyInput,
  EligibilityInput,
  EmployeeInput,
  FactorScales,
  OperationalNeedInput,
  PlanningInput,
  ProcessInput,
  RuleConfig,
  ScoringConfigInput,
} from "../src/index.js";

export const PERIOD = "2027-01";

export const emp = (employeeId: number, isActive = true): EmployeeInput => ({ employeeId, name: `E${employeeId}`, isActive });
export const proc = (processId: number, minQualifiedOperators: number, criticalityRating: number, isActive = true): ProcessInput => ({
  processId,
  name: `P${processId}`,
  minQualifiedOperators,
  criticalityRating,
  isActive,
});
export const comp = (employeeId: number, processId: number, currentLevel: number, targetLevel: number, assessmentCount = 1): CompetencyInput => ({
  employeeId,
  processId,
  currentLevel,
  targetLevel,
  assessmentCount,
  latestAssessmentDate: assessmentCount ? "2026-12-31" : null,
});
export const avail = (employeeId: number, availabilityStatus = "available", shiftIdentifier = "A", planningPeriod = PERIOD): AvailabilityInput => ({
  employeeId,
  planningPeriod,
  shiftIdentifier,
  availabilityStatus,
});
export const cert = (employeeId: number, processId: number, status: string): EligibilityInput => ({
  employeeId,
  processId,
  eligibilityType: "certification",
  status,
});
export const restrict = (employeeId: number, processId: number): EligibilityInput => ({
  employeeId,
  processId,
  eligibilityType: "process_restriction",
  status: "active",
});
export const need = (processId: number, needLevel: number, planningPeriod = PERIOD): OperationalNeedInput => ({ processId, planningPeriod, needLevel });

export function rules(overrides: Partial<RuleConfig> = {}): RuleConfig {
  return {
    qualifiedThreshold: 3,
    level0Policy: "exclude",
    restriction: { active: true },
    certification: { active: true, requiredProcessIds: [] },
    prerequisite: { active: true, minLevel: 2 },
    availability: { active: true, partialPolicy: "training_only" },
    minimumCoverage: { active: true },
    shiftCompatibility: { active: true },
    trainer: { active: true, minLevel: 4, maxLearnersPerTrainer: null },
    actionLimit: { active: true, maxActions: 3 },
    ...overrides,
  };
}

/** The development placeholder weights (D-31): 0.35 / 0.30 / 0.20 / 0.15, min–max. */
export const scoring = (overrides: Partial<ScoringConfigInput> = {}): ScoringConfigInput => ({
  configId: 1,
  skillGapWeight: 0.35,
  backupRiskWeight: 0.3,
  criticalityWeight: 0.2,
  operationalNeedWeight: 0.15,
  normalizationMethod: "min_max",
  effectiveDate: "2027-01-01",
  ...overrides,
});

export const scales: FactorScales = { skillGap: 4, criticality: 5, operationalNeed: 5, backupRisk: null };

export function planningInput(parts: Partial<PlanningInput>): PlanningInput {
  return {
    period: PERIOD,
    employees: [],
    processes: [],
    competencies: [],
    eligibility: [],
    availability: [],
    operationalNeeds: [],
    rules: rules(),
    scoring: scoring(),
    scales,
    ...parts,
  };
}
