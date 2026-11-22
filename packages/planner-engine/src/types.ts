// Engine contracts. Plain data only: the backend (or the in-browser mock)
// prepares these from its own storage and the engine never reads anything else.

export type ActionType = "training" | "job_rotation";
export type NormalizationMethod = "min_max" | "max_scale";

/** FYP1 hard constraints (§3.1, mapping §9.1). */
export type RuleId = "H1" | "H2" | "H3" | "H4" | "H5" | "H6" | "H7";

// ---------------------------------------------------------------- input

export interface EmployeeInput {
  employeeId: number;
  name: string;
  isActive: boolean;
}

export interface ProcessInput {
  processId: number;
  name: string;
  isActive: boolean;
  minQualifiedOperators: number;
  criticalityRating: number;
}

export interface CompetencyInput {
  employeeId: number;
  processId: number;
  currentLevel: number;
  targetLevel: number;
  /** Number of recorded assessments; 0 means the current level was never assessed. */
  assessmentCount: number;
  latestAssessmentDate: string | null;
}

export interface EligibilityInput {
  employeeId: number;
  processId: number;
  /** Known values: "certification", "process_restriction" (U-03). */
  eligibilityType: string;
  /** certification: certified | pending | not_certified; restriction: active | inactive. */
  status: string;
}

export interface AvailabilityInput {
  employeeId: number;
  planningPeriod: string;
  shiftIdentifier: string;
  /** Known values: available, partial, on_leave, unavailable. */
  availabilityStatus: string;
}

export interface OperationalNeedInput {
  processId: number;
  planningPeriod: string;
  needLevel: number;
}

export interface ScoringConfigInput {
  configId: number;
  skillGapWeight: number;
  backupRiskWeight: number;
  criticalityWeight: number;
  operationalNeedWeight: number;
  normalizationMethod: NormalizationMethod;
  effectiveDate: string;
}

/** Largest possible raw value of each factor, used by max_scale normalisation. */
export interface FactorScales {
  skillGap: number;
  criticality: number;
  operationalNeed: number;
  /** null: the largest minQualifiedOperators among active processes (a deficit cannot exceed it). */
  backupRisk: number | null;
}

export type PartialAvailabilityPolicy = "training_only" | "blocked";
export type Level0Policy = "exclude" | "include";

/** Resolved hard-constraint configuration (CONSTRAINT_RULE rows interpreted by the caller, P-07). */
export interface RuleConfig {
  /** θ: level at or above which an employee is a qualified backup (U-12). */
  qualifiedThreshold: number;
  /** Pairs with current 0 and target > 0 (U-01 unresolved, D-12). */
  level0Policy: Level0Policy;
  restriction: { active: boolean };
  certification: { active: boolean; requiredProcessIds: number[] };
  prerequisite: { active: boolean; minLevel: number };
  availability: { active: boolean; partialPolicy: PartialAvailabilityPolicy };
  minimumCoverage: { active: boolean };
  shiftCompatibility: { active: boolean };
  /** maxLearnersPerTrainer: null when no mentor-capacity rule is configured. */
  trainer: { active: boolean; minLevel: number; maxLearnersPerTrainer: number | null };
  actionLimit: { active: boolean; maxActions: number };
}

export interface WorkforceData {
  employees: EmployeeInput[];
  processes: ProcessInput[];
  competencies: CompetencyInput[];
  eligibility: EligibilityInput[];
}

export interface CoverageInput extends WorkforceData {
  period: string;
  availability: AvailabilityInput[];
  rules: RuleConfig;
}

export interface PlanningInput extends CoverageInput {
  operationalNeeds: OperationalNeedInput[];
  scoring: ScoringConfigInput | null;
  scales: FactorScales;
}

// ---------------------------------------------------------------- shared output

export interface EngineWarning {
  code: string;
  message: string;
}

// ---------------------------------------------------------------- skill gaps (FR-23)

export type GapFlag = "not_assessed" | "level0_policy_unresolved" | "invalid_levels";

export interface SkillGapRow {
  employeeId: number;
  employeeName: string;
  processId: number;
  processName: string;
  criticalityRating: number;
  currentLevel: number;
  targetLevel: number;
  gap: number;
  assessed: boolean;
  assessmentCount: number;
  latestAssessmentDate: string | null;
  /** True when the gap may become a candidate action. */
  plannable: boolean;
  flags: GapFlag[];
  /** Baseline qualified coverage of the process is below its minimum (FR-25). */
  processBelowMinimum: boolean;
  explanation: string;
}

export interface SkillGapReport {
  qualifiedThreshold: number;
  level0Policy: Level0Policy;
  rows: SkillGapRow[];
  summary: {
    pairsEvaluated: number;
    openGaps: number;
    totalGapLevels: number;
    plannableGaps: number;
    employeesWithGaps: number;
    level0Excluded: number;
    level0Planned: number;
    notAssessed: number;
    invalidRecords: number;
    /** Active employee × active process pairs with no competency record (not the same as level 0). */
    missingPairs: number;
    /** Records skipped because the employee or process is inactive. */
    inactiveSkipped: number;
  };
  warnings: EngineWarning[];
}

// ---------------------------------------------------------------- coverage (FR-24, FR-25, D-20)

export type CoverageStatus = "below_minimum" | "at_minimum" | "above_minimum";
export type CoverageExclusionReason = "active_restriction" | "not_certified";

export interface CoverageMember {
  employeeId: number;
  employeeName: string;
  level: number;
  /** null when there is no availability record for the period. */
  availabilityStatus: string | null;
  shiftIdentifier: string | null;
  countsThisMonth: boolean;
}

export interface CoverageExclusion {
  employeeId: number;
  employeeName: string;
  level: number;
  reason: CoverageExclusionReason;
  detail: string;
}

export interface CoverageCount {
  qualifiedCount: number;
  deficit: number;
  surplus: number;
  status: CoverageStatus;
}

export interface ProcessCoverage {
  processId: number;
  processName: string;
  criticalityRating: number;
  minQualifiedOperators: number;
  certificationRequired: boolean;
  /** Level ≥ θ, ignoring restriction and certification (for comparison only). */
  naiveQualifiedCount: number;
  /** CovBase: level ≥ θ, no active restriction, certified where required. */
  baseline: CoverageCount & { atBackupRisk: boolean };
  /** CovMonth: baseline-qualified and `available` in the period. */
  monthly: CoverageCount & {
    period: string;
    partialCount: number;
    unavailableCount: number;
    missingCount: number;
    byShift: Record<string, number>;
  };
  qualified: CoverageMember[];
  excluded: CoverageExclusion[];
  /** One level below θ and otherwise eligible: the quickest way to add backup. */
  nearlyQualified: CoverageMember[];
  /** Eligible internal trainers (level ≥ mentor level). */
  trainerCount: number;
  explanation: string;
}

export interface CoverageReport {
  period: string;
  qualifiedThreshold: number;
  processes: ProcessCoverage[];
  summary: {
    belowMinimum: number;
    atMinimum: number;
    aboveMinimum: number;
    totalBaselineDeficit: number;
    monthlyBelowMinimum: number;
    totalMonthlyDeficit: number;
  };
  warnings: EngineWarning[];
}

// ---------------------------------------------------------------- planning preview (FR-29 to FR-33)

export type CheckResult = "pass" | "fail" | "not_applicable" | "not_evaluated" | "inactive";

export interface ConstraintOutcome {
  ruleId: RuleId;
  name: string;
  result: CheckResult;
  reason: string;
}

export interface FactorBreakdown {
  /** null when the input is missing (e.g. no operational need recorded). */
  raw: number | null;
  normalised: number;
  weight: number;
  contribution: number;
}

export interface ScoreBreakdown {
  configId: number;
  normalizationMethod: NormalizationMethod;
  skillGap: FactorBreakdown;
  backupRisk: FactorBreakdown;
  criticality: FactorBreakdown;
  operationalNeed: FactorBreakdown;
  total: number;
}

export interface TrainerAssignment {
  employeeId: number;
  employeeName: string;
  level: number;
  shiftIdentifier: string | null;
}

export type RejectionCode =
  | "infeasible"
  | "action_limit_reached"
  | "pair_already_selected"
  | "learner_released"
  | "learner_committed"
  | "constraint_after_selection";

export type CandidateDecision =
  | { status: "selected"; selectionOrder: number; reasons: string[] }
  | {
      status: "rejected";
      stage: "feasibility" | "selection";
      code: RejectionCode;
      failedRules: RuleId[];
      reasons: string[];
    };

export interface CandidateResult {
  /** Stable id: `${employeeId}-${processId}-${actionType}`. */
  candidateId: string;
  employeeId: number;
  employeeName: string;
  processId: number;
  processName: string;
  actionType: ActionType;
  currentLevel: number;
  targetLevel: number;
  gap: number;
  priorityScore: number;
  /** 1-based position in the priority ranking of all candidates. */
  priorityRank: number;
  score: ScoreBreakdown;
  trainer: TrainerAssignment | null;
  /** H1–H6 at the feasibility stage (before any selection). */
  checks: ConstraintOutcome[];
  feasible: boolean;
  decision: CandidateDecision;
  explanation: string[];
}

export interface ProcessSnapshot {
  processId: number;
  processName: string;
  minQualifiedOperators: number;
  criticalityRating: number;
  baselineQualified: number;
  baselineDeficit: number;
  monthlyAvailableQualified: number;
  needLevel: number | null;
}

export interface PlanPreview {
  period: string;
  /** Recommendations are proposals for supervisor review; nothing is stored. */
  provisional: true;
  config: {
    scoringConfigId: number;
    effectiveDate: string;
    normalizationMethod: NormalizationMethod;
    weights: { skillGap: number; backupRisk: number; criticality: number; operationalNeed: number };
    scales: { skillGap: number; criticality: number; operationalNeed: number; backupRisk: number };
    rules: RuleConfig;
  };
  summary: {
    openGaps: number;
    plannableGaps: number;
    candidates: number;
    feasible: number;
    selected: number;
    rejectedAtFeasibility: number;
    rejectedAtSelection: number;
    actionLimit: number | null;
    limitReached: boolean;
  };
  recommendations: CandidateResult[];
  rejected: CandidateResult[];
  processes: ProcessSnapshot[];
  warnings: EngineWarning[];
}
