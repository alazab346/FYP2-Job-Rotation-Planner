import type { WorkforceIndex } from "../context.js";
import type { ActionType, ConstraintOutcome } from "../types.js";
import { checkSafety } from "./h1-safety.js";
import { checkPrerequisite } from "./h2-prerequisite.js";
import { checkAvailability } from "./h3-availability.js";
import { checkMinimumCoverage } from "./h4-coverage.js";
import { checkShift } from "./h5-shift.js";
import { checkTrainer, chooseTrainer } from "./h6-trainer.js";
import type { ActionUnderCheck } from "./outcome.js";
import type { SelectionState } from "./state.js";

export { checkSafety, checkPrerequisite, checkAvailability, checkMinimumCoverage, checkShift, checkTrainer, chooseTrainer };
export { coverageShortfalls } from "./h4-coverage.js";
export { trainerBlocker } from "./h6-trainer.js";
export { RULE_NAMES, outcome, type ActionUnderCheck } from "./outcome.js";
export { initialState, type SelectionState } from "./state.js";

export interface ActionEvaluation {
  trainerId: number | null;
  checks: ConstraintOutcome[];
  feasible: boolean;
}

/** H1–H6 for one action. Without `trainerId`, training gets a trainer from chooseTrainer. */
export function evaluateAction(
  index: WorkforceIndex,
  action: { employeeId: number; processId: number; actionType: ActionType; trainerId?: number | null },
  state: SelectionState,
): ActionEvaluation {
  const needsTrainer = action.actionType === "training" && index.rules.trainer.active;
  const trainerId =
    action.trainerId !== undefined
      ? action.trainerId
      : needsTrainer
        ? chooseTrainer(index, action.employeeId, action.processId, state).trainerId
        : null;
  const a: ActionUnderCheck = { ...action, trainerId: needsTrainer ? trainerId : null };
  const checks = [
    checkSafety(index, a),
    checkPrerequisite(index, a),
    checkAvailability(index, a),
    checkMinimumCoverage(index, a, state),
    checkShift(index, a),
    checkTrainer(index, a, state),
  ];
  return { trainerId: a.trainerId, checks, feasible: checks.every((c) => c.result !== "fail") };
}
