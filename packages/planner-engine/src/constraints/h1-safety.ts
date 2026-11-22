import { employeeName, processName, type WorkforceIndex } from "../context.js";
import type { ConstraintOutcome } from "../types.js";
import { inactive, outcome, type ActionUnderCheck } from "./outcome.js";

function certificationText(index: WorkforceIndex, employeeId: number, processId: number) {
  const row = index.eligibility(employeeId, processId);
  return row?.eligibilityType === "certification" ? `status ${row.status.replace("_", " ")}` : "no certification record";
}

/**
 * H1. Applies to training and rotation (P-10, U-14): an active process restriction fails;
 * a certification-required process fails unless the learner (and, for training, the trainer) is certified.
 * A missing certification record counts as not certified.
 */
export function checkSafety(index: WorkforceIndex, a: ActionUnderCheck): ConstraintOutcome {
  const { restriction, certification } = index.rules;
  if (!restriction.active && !certification.active) return inactive("H1");
  const learner = employeeName(index, a.employeeId);
  const process = processName(index, a.processId);
  if (index.isRestricted(a.employeeId, a.processId))
    return outcome("H1", "fail", `${learner} has an active process restriction for ${process}.`);
  if (!index.certificationRequired(a.processId))
    return outcome("H1", "pass", `No active restriction; ${process} does not require certification.`);
  if (!index.isCertified(a.employeeId, a.processId))
    return outcome("H1", "fail", `${process} requires certification; ${learner} has ${certificationText(index, a.employeeId, a.processId)}.`);
  if (a.actionType === "training" && a.trainerId !== null && !index.isCertified(a.trainerId, a.processId))
    return outcome("H1", "fail", `${process} requires certification; trainer ${employeeName(index, a.trainerId)} is not certified.`);
  return outcome("H1", "pass", `No active restriction; ${learner} is certified for ${process}.`);
}
