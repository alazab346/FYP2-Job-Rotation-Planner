import type { Candidate } from "./candidates.js";
import type { ActionType } from "./types.js";
import { evaluateAction, initialState, outcome, type ActionEvaluation, type SelectionState } from "./constraints/index.js";
import { isFullyAvailable, type WorkforceIndex } from "./context.js";
import type { CandidateDecision, ConstraintOutcome, RuleId } from "./types.js";

export interface EvaluatedCandidate extends Candidate {
  /** H1–H6 against the initial state (feasibility stage, FR-32). */
  feasibility: ActionEvaluation;
}

export interface SelectionOutcome {
  decision: CandidateDecision;
  trainerId: number | null;
  /** H1–H7 as last evaluated for this candidate. */
  checks: ConstraintOutcome[];
}

const failedRules = (checks: ConstraintOutcome[]): RuleId[] => checks.filter((c) => c.result === "fail").map((c) => c.ruleId);
export const failReasons = (checks: ConstraintOutcome[]) => checks.filter((c) => c.result === "fail").map((c) => `${c.ruleId}: ${c.reason}`);

/** The parts of an action that selection state depends on. */
export interface ActionRef {
  employeeId: number;
  processId: number;
  actionType: ActionType;
}

/** Applies a selected action to the state: rotation releases the learner, training books the trainer. */
export function commit(index: WorkforceIndex, c: ActionRef, trainerId: number | null, state: SelectionState) {
  state.selectedCount++;
  state.selectedPairs.add(`${c.employeeId}:${c.processId}`);
  state.committed.add(c.employeeId);
  if (c.actionType === "job_rotation") {
    const counted = isFullyAvailable(index.availability(c.employeeId)) && !state.released.has(c.employeeId);
    state.released.add(c.employeeId);
    if (counted)
      for (const q of index.baseQualifiedProcesses(c.employeeId))
        if (q !== c.processId) state.monthlyCoverage.set(q, (state.monthlyCoverage.get(q) ?? 0) - 1);
  } else if (trainerId !== null) {
    state.trainerLoad.set(trainerId, (state.trainerLoad.get(trainerId) ?? 0) + 1);
    state.committed.add(trainerId);
  }
}

/** Structural conflicts with earlier selections (E-07); null when there is none. */
export function conflict(c: ActionRef, state: SelectionState): { code: "pair_already_selected" | "learner_released" | "learner_committed"; reason: string } | null {
  if (state.selectedPairs.has(`${c.employeeId}:${c.processId}`))
    return { code: "pair_already_selected", reason: "Another action for the same employee and process is already selected." };
  if (state.released.has(c.employeeId))
    return { code: "learner_released", reason: "The employee is already released for a job rotation this period." };
  if (c.actionType === "job_rotation" && state.committed.has(c.employeeId))
    return { code: "learner_committed", reason: "The employee is already committed to another selected action (as learner or trainer), so cannot be released for rotation." };
  return null;
}

/**
 * FR-33: iterative greedy selection in priority order. The ranking is fixed and every state change only
 * tightens the constraints, so one ordered pass that re-checks the state-dependent rules is equivalent to
 * repeatedly choosing the highest-ranked action that is still feasible.
 */
export function selectActions(index: WorkforceIndex, ranked: EvaluatedCandidate[]): Map<string, SelectionOutcome> {
  const state = initialState(index);
  const { active: limitActive, maxActions } = index.rules.actionLimit;
  const limit = limitActive ? maxActions : Infinity;
  const h7Text = limitActive ? `limit ${maxActions} actions per monthly plan` : "no monthly action limit is active";
  const result = new Map<string, SelectionOutcome>();

  for (const c of ranked) {
    const f = c.feasibility;
    if (!f.feasible) {
      const checks = [...f.checks, outcome("H7", "not_evaluated", "Removed before selection by a failed hard constraint.")];
      result.set(c.candidateId, {
        trainerId: f.trainerId,
        checks,
        decision: { status: "rejected", stage: "feasibility", code: "infeasible", failedRules: failedRules(f.checks), reasons: failReasons(f.checks) },
      });
      continue;
    }
    if (state.selectedCount >= limit) {
      const h7 = outcome("H7", "fail", `The monthly plan already holds ${state.selectedCount} actions (${h7Text}).`);
      result.set(c.candidateId, {
        trainerId: f.trainerId,
        checks: [...f.checks, h7],
        decision: { status: "rejected", stage: "selection", code: "action_limit_reached", failedRules: ["H7"], reasons: [`H7: ${h7.reason}`] },
      });
      continue;
    }
    const clash = conflict(c, state);
    if (clash) {
      result.set(c.candidateId, {
        trainerId: f.trainerId,
        checks: [...f.checks, outcome("H7", "not_evaluated", "Not reached: conflicts with an earlier selection.")],
        decision: { status: "rejected", stage: "selection", code: clash.code, failedRules: [], reasons: [clash.reason] },
      });
      continue;
    }
    const now = evaluateAction(index, c, state);
    if (!now.feasible) {
      result.set(c.candidateId, {
        trainerId: now.trainerId,
        checks: [...now.checks, outcome("H7", "not_evaluated", "Not reached: a constraint failed after earlier selections.")],
        decision: {
          status: "rejected",
          stage: "selection",
          code: "constraint_after_selection",
          failedRules: failedRules(now.checks),
          reasons: failReasons(now.checks).map((r) => `${r} (after earlier selections)`),
        },
      });
      continue;
    }
    commit(index, c, now.trainerId, state);
    const position = limitActive ? `${state.selectedCount} of at most ${maxActions}` : `${state.selectedCount}`;
    result.set(c.candidateId, {
      trainerId: now.trainerId,
      checks: [...now.checks, limitActive ? outcome("H7", "pass", `Action ${position} in this monthly plan.`) : outcome("H7", "inactive", "Rule is not active in the constraint configuration.")],
      decision: {
        status: "selected",
        selectionOrder: state.selectedCount,
        reasons: [`Highest-priority action still feasible when considered (selection ${position}).`],
      },
    });
  }
  return result;
}
