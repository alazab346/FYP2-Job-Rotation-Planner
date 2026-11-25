// Response contracts of the planning, execution, analytics and self-service APIs. A copy of the sections of
// packages/shared/src/index.ts from "saved monthly plans" to the end, which the web app uses; the API does not
// depend on @job-planner/shared (docs/decisions.md W-14). monthly-plan-types.sync.test.ts fails if they differ.
export type ActionType = "training" | "job_rotation";
export type NormalizationMethod = "min_max" | "max_scale";
export type PlanningPeriod = string;
export type IsoDate = string;
export type ExecutionStatus = "pending" | "in_progress" | "completed" | "not_completed";


/** draft: generated, no decision yet · in_review: at least one decision · finalized: closed for execution · superseded: replaced draft. */

/** draft: generated, no decision yet · in_review: at least one decision · finalized: closed for execution · superseded: replaced draft. */
export type SavedPlanStatus = "draft" | "in_review" | "finalized" | "superseded";
/** needs_review: an approval or modification failed revalidation and is back with the Supervisor (FR-36). */
export type PlanItemStatus = "pending" | "approved" | "modified" | "rejected" | "needs_review";
/** One row of the append-only decision history. */
export type PlanDecisionKind = "approved" | "modified" | "rejected" | "returned_for_review";
export type DecisionCommand = "approve" | "modify" | "reject";

export interface PlanCheck {
  ruleId: string;
  name: string;
  result: "pass" | "fail" | "not_applicable" | "not_evaluated" | "inactive";
  reason: string;
}

export interface PlanFactor {
  raw: number | null;
  normalised: number;
  weight: number;
  contribution: number;
}

export interface PlanScore {
  configId: number;
  normalizationMethod: NormalizationMethod;
  skillGap: PlanFactor;
  backupRisk: PlanFactor;
  criticality: PlanFactor;
  operationalNeed: PlanFactor;
  total: number;
}

export interface PlanPersonRef {
  employeeId: number;
  name: string;
}

export interface PlanActorRef {
  userId: number;
  name: string;
}

/** A candidate action exactly as the engine generated it (never changed by decisions, FR-37). */
export interface SavedCandidate {
  candidateActionId: number;
  employeeId: number;
  employeeName: string;
  processId: number;
  processName: string;
  actionType: ActionType;
  trainer: PlanPersonRef | null;
  currentLevel: number;
  targetLevel: number;
  priorityRank: number;
  priorityScore: number;
  feasible: boolean;
  score: PlanScore;
  checks: PlanCheck[];
  explanation: string[];
  selection:
    | { status: "selected"; selectionOrder: number }
    | { status: "rejected"; stage: "feasibility" | "selection"; code: string; reasons: string[] };
}

export interface PlanRevalidation {
  feasible: boolean;
  reasons: string[];
  checks: PlanCheck[];
}

export interface PlanDecisionRecord {
  decisionId: number;
  planItemId: number;
  decision: PlanDecisionKind;
  /** Action type and trainer the decision asked for (the original for approvals). */
  actionType: ActionType | null;
  trainer: PlanPersonRef | null;
  justification: string | null;
  decidedAt: string;
  decidedBy: PlanActorRef | null;
  revalidation: PlanRevalidation | null;
}

export interface SavedPlanItem {
  planItemId: number;
  selectionOrder: number;
  status: PlanItemStatus;
  /** Send back as expectedVersion with a decision. */
  version: number;
  effectiveActionType: ActionType;
  effectiveTrainer: PlanPersonRef | null;
  modificationNotes: string | null;
  candidate: SavedCandidate;
  latestDecision: PlanDecisionRecord | null;
  decisionCount: number;
}

export type PlanItemCounts = Record<PlanItemStatus, number> & { total: number };

export interface SavedPlanSummary {
  monthlyPlanId: number;
  planningPeriod: PlanningPeriod;
  status: SavedPlanStatus;
  /** Send back as expectedVersion when finalising. */
  version: number;
  scoringConfigId: number;
  generatedAt: string;
  generatedBy: PlanActorRef | null;
  finalizedAt: string | null;
  finalizedBy: PlanActorRef | null;
  counts: PlanItemCounts;
}

export interface SavedPlanDetail extends SavedPlanSummary {
  items: SavedPlanItem[];
  /** Candidates the engine did not select, by priority rank, with the reason. */
  notSelected: SavedCandidate[];
}

export interface SavedPlanList {
  total: number;
  items: SavedPlanSummary[];
}

export interface DecisionRequest {
  decision: DecisionCommand;
  /** Required for reject and modify. */
  reason?: string;
  /** modify: the new effective action type. */
  actionType?: ActionType;
  /** modify (training): a specific trainer; omit to let the engine choose. */
  trainerEmployeeId?: number | null;
  expectedVersion: number;
}

export interface DecisionResponse {
  outcome: PlanDecisionKind;
  item: SavedPlanItem;
  planStatus: SavedPlanStatus;
  planVersion: number;
}

// ---------------------------------------------------------------- execution and reassessment (Phase 3, FR-39, FR-40)

/** scheduled: tracked, not started · in_progress · completed · not_completed (cancelled or not achieved). Provisional (X-02). */
export type ExecutionRecordStatus = "scheduled" | "in_progress" | "completed" | "not_completed";
export type ExecutionEventType = "created" | "status_changed" | "details_updated" | "reassessed";
/** Reassessed level compared with the level when the plan was generated. */
export type ReassessmentOutcome = "improved" | "unchanged" | "declined";

export interface ExecutionReassessment {
  assessmentId: number;
  assessedLevel: number;
  assessedDate: IsoDate;
  remarks: string | null;
  assessedBy: PlanActorRef | null;
  outcome: ReassessmentOutcome;
}

export interface ExecutionRecordView {
  executionRecordId: number;
  status: ExecutionRecordStatus;
  scheduledDate: IsoDate | null;
  startedDate: IsoDate | null;
  completedDate: IsoDate | null;
  notes: string | null;
  evidenceNote: string | null;
  /** Send back as expectedVersion with every change. */
  version: number;
  createdAt: string;
  updatedAt: string;
  createdBy: PlanActorRef | null;
  updatedBy: PlanActorRef | null;
  eventCount: number;
}

/** An accepted action of a finalised plan, with its execution and reassessment. */
export interface ExecutionItem {
  planItemId: number;
  selectionOrder: number;
  employeeId: number;
  employeeName: string;
  processId: number;
  processName: string;
  /** The effective (accepted) action. */
  actionType: ActionType;
  trainer: PlanPersonRef | null;
  recommendedActionType: ActionType;
  decision: "approved" | "modified";
  levelAtPlan: number;
  targetLevel: number;
  currentLevel: number;
  execution: ExecutionRecordView | null;
  reassessment: ExecutionReassessment | null;
  allowedTransitions: ExecutionRecordStatus[];
  canReassess: boolean;
}

export interface ExecutionCounts {
  executable: number;
  notTracked: number;
  scheduled: number;
  in_progress: number;
  completed: number;
  not_completed: number;
  reassessed: number;
}

export interface ExecutionPlanView {
  period: PlanningPeriod;
  /** The period's active plan, if any; only a finalised plan has executable actions. */
  plan: { monthlyPlanId: number; status: SavedPlanStatus; finalizedAt: string | null } | null;
  items: ExecutionItem[];
  counts: ExecutionCounts;
}

export interface ExecutionEventRecord {
  executionEventId: number;
  eventType: ExecutionEventType;
  fromStatus: ExecutionRecordStatus | null;
  toStatus: ExecutionRecordStatus;
  effectiveDate: IsoDate | null;
  remarks: string | null;
  recordedAt: string;
  recordedBy: PlanActorRef | null;
}

export interface StartTrackingRequest {
  planItemId: number;
  scheduledDate?: IsoDate | null;
  remarks?: string;
}

export interface ExecutionStatusRequest {
  status: ExecutionRecordStatus;
  /** Start date (in_progress) or completion date (completed); defaults to today. */
  effectiveDate?: IsoDate;
  remarks?: string;
  evidenceNote?: string;
  expectedVersion: number;
}

export interface ExecutionDetailsRequest {
  scheduledDate?: IsoDate | null;
  evidenceNote?: string | null;
  remarks?: string;
  expectedVersion: number;
}

export interface ReassessmentRequest {
  assessedLevel: number;
  assessedDate: IsoDate;
  remarks?: string;
  expectedVersion: number;
}

export interface ReassessmentResponse {
  item: ExecutionItem;
  previousLevel: number;
  currentLevel: number;
}

// ---------------------------------------------------------------- analytics and reports (Phase 3, FR-45)

export interface OverviewProcessCoverage {
  processId: number;
  processName: string;
  minQualifiedOperators: number;
  baselineQualified: number;
  monthlyQualified: number;
  status: "below_minimum" | "at_minimum" | "above_minimum";
}

export interface ActionTypeOutcome {
  executable: number;
  completed: number;
  reassessed: number;
  improved: number;
}

export interface AnalyticsOverview {
  period: PlanningPeriod;
  workforce: { activeEmployees: number; activeProcesses: number; activeWorkstations: number };
  gaps: { openGaps: number; totalGapLevels: number; employeesWithGaps: number; plannableGaps: number } | null;
  coverage: {
    qualifiedThreshold: number;
    belowMinimum: number;
    atMinimum: number;
    aboveMinimum: number;
    monthlyBelowMinimum: number;
    processes: OverviewProcessCoverage[];
  } | null;
  plan: { monthlyPlanId: number; status: SavedPlanStatus; counts: PlanItemCounts } | null;
  execution: ExecutionCounts & { completionRate: number | null; byActionType: Record<ActionType, ActionTypeOutcome> };
  reassessment: { reassessed: number; improved: number; unchanged: number; declined: number };
  /** Configuration problems or data limitations the reader should know about. */
  notes: string[];
}

/** One month of the progress report (same fields as the mock-mode progress report). */
export interface ProgressPoint {
  period: PlanningPeriod;
  avgLevel: number;
  totalGap: number;
  qualified: Record<number, number>;
  assessments: number;
  improvements: number;
  actionsCompleted: number;
}

export interface ProgressReport {
  threshold: number;
  processes: { processId: number; name: string; minQualifiedOperators: number }[];
  months: ProgressPoint[];
  /** How the figures were reconstructed and what is not historical. */
  limitations?: string[];
}

// ---------------------------------------------------------------- employee self-service (FR-11 to FR-21)

export interface MyActionView {
  planItemId: number;
  period: PlanningPeriod;
  processName: string;
  actionType: ActionType;
  outcome: "approved" | "modified";
  trainerName: string | null;
  levelAtPlan: number;
  targetLevel: number;
  executionStatus: ExecutionStatus | ExecutionRecordStatus | null;
  executionDate: IsoDate | null;
  reassessedLevel: number | null;
}

export interface MyProfileView {
  employeeId: number;
  name: string;
  departmentName: string;
  loginIdentifier: string | null;
  contactPhone: string;
  contactEmail: string;
}

export interface PlanningSettingsView {
  qualifiedBackupLevel: number;
  /** The date the app validates against and defaults months from: today, or the demonstration reference date. */
  businessDate: IsoDate;
  /** True when a local demonstration reference date (APP_REFERENCE_DATE) is active. */
  demonstrationMode: boolean;
}
