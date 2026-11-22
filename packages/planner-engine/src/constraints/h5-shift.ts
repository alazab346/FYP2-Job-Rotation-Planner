import { employeeName, type WorkforceIndex } from "../context.js";
import type { ConstraintOutcome } from "../types.js";
import { inactive, outcome, type ActionUnderCheck } from "./outcome.js";

/** H5. Training only (P-06): trainer and learner must share a shift in the period; an unknown shift fails. */
export function checkShift(index: WorkforceIndex, a: ActionUnderCheck): ConstraintOutcome {
  if (!index.rules.shiftCompatibility.active) return inactive("H5");
  if (a.actionType === "job_rotation")
    return outcome("H5", "not_applicable", "Shift compatibility is checked between trainer and learner only; processes have no shift (P-06).");
  if (a.trainerId === null) return outcome("H5", "not_evaluated", "No trainer is assigned, so shifts cannot be compared (see H6).");
  const learnerShift = index.availability(a.employeeId).shift;
  const trainerShift = index.availability(a.trainerId).shift;
  const trainer = employeeName(index, a.trainerId);
  if (learnerShift === null || trainerShift === null)
    return outcome("H5", "fail", `Shift is unknown for ${learnerShift === null ? "the learner" : `trainer ${trainer}`} in ${index.period}.`);
  return learnerShift === trainerShift
    ? outcome("H5", "pass", `Learner and trainer ${trainer} are both on shift ${learnerShift}.`)
    : outcome("H5", "fail", `Learner is on shift ${learnerShift} but trainer ${trainer} is on shift ${trainerShift}.`);
}
