import { evaluateAction, initialState, outcome } from "./constraints/index.js";
import { buildIndex, employeeName, processName } from "./context.js";
import { commit, conflict, failReasons } from "./select.js";
import type { ActionType, ConstraintOutcome, CoverageInput } from "./types.js";
import { assertValid, periodIssues, planningRuleIssues } from "./validate.js";

/** One action of a saved monthly plan, as it would take effect. */
export interface PlannedAction {
  /** Caller's identifier, echoed back (e.g. a plan item id). */
  key: string;
  employeeId: number;
  processId: number;
  actionType: ActionType;
  /** Training only. Omit to let the engine choose a trainer as in selection; null means no trainer. */
  trainerId?: number | null;
}

export interface RevalidationResult {
  key: string;
  employeeId: number;
  processId: number;
  actionType: ActionType;
  /** Trainer checked (the given one, or the engine's choice when none was given). */
  trainerId: number | null;
  /** H1–H7 against current inputs and the state left by every earlier action in the list. */
  checks: ConstraintOutcome[];
  /** Structural problems outside H1–H7: inactive employee or process, or a conflict with an earlier action (E-07). */
  blockers: string[];
  feasible: boolean;
  /** Plain-language reasons the action can no longer proceed; empty when feasible. */
  reasons: string[];
}

/**
 * FR-36 revalidation of a saved plan's actions against the current inputs, using the same constraint modules
 * as selection. Actions are replayed in the given order; each one is checked against the state left by every
 * earlier action. Earlier actions are treated as committed even if they no longer pass, so trainer capacity and
 * coverage are never over-allocated. Fails closed exactly like the preview (PlanningInputError).
 */
export function revalidateActions(input: CoverageInput, actions: PlannedAction[]): RevalidationResult[] {
  assertValid([...periodIssues(input.period), ...planningRuleIssues(input.rules)]);
  const index = buildIndex(input, input.rules, input.period);
  const state = initialState(index);
  const { active: limitActive, maxActions } = input.rules.actionLimit;

  return actions.map((a, i) => {
    const blockers: string[] = [];
    if (!index.employees.get(a.employeeId)?.isActive) blockers.push(`${employeeName(index, a.employeeId)} is not an active employee.`);
    if (!index.processes.get(a.processId)?.isActive) blockers.push(`${processName(index, a.processId)} is not an active process.`);
    const clash = conflict(a, state);
    if (clash) blockers.push(clash.reason);

    const evaluation = evaluateAction(index, a, state);
    const position = i + 1;
    const h7 = !limitActive
      ? outcome("H7", "inactive", "Rule is not active in the constraint configuration.")
      : position <= maxActions
        ? outcome("H7", "pass", `Action ${position} of at most ${maxActions} in this monthly plan.`)
        : outcome("H7", "fail", `The monthly plan would hold ${position} actions; the limit is ${maxActions}.`);
    const checks = [...evaluation.checks, h7];
    const reasons = [...blockers, ...failReasons(checks)];
    commit(index, a, evaluation.trainerId, state);
    return {
      key: a.key,
      employeeId: a.employeeId,
      processId: a.processId,
      actionType: a.actionType,
      trainerId: evaluation.trainerId,
      checks,
      blockers,
      feasible: reasons.length === 0,
      reasons,
    };
  });
}
