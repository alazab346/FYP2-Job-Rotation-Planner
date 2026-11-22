// Response contracts of /api/monthly-plans. A copy of the "saved monthly plans" section of packages/shared/src/index.ts,
// which the web app uses; the API does not depend on @job-planner/shared. Keep both in step (the route tests assert
// the response shapes).
export type ActionType = "training" | "job_rotation";
export type NormalizationMethod = "min_max" | "max_scale";
export type PlanningPeriod = string;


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
