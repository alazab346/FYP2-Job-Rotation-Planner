import type { WorkforceIndex } from "../context.js";
import type { ConstraintOutcome } from "../types.js";
import { inactive, outcome, type ActionUnderCheck } from "./outcome.js";

/** H2. Job rotation only (P-10): current level must reach the configured prerequisite level. */
export function checkPrerequisite(index: WorkforceIndex, a: ActionUnderCheck): ConstraintOutcome {
  const { active, minLevel } = index.rules.prerequisite;
  if (!active) return inactive("H2");
  if (a.actionType === "training") return outcome("H2", "not_applicable", "Training is supervised development and has no prerequisite level.");
  const current = index.level(a.employeeId, a.processId);
  return current >= minLevel
    ? outcome("H2", "pass", `Current level ${current} meets the job-rotation prerequisite level ${minLevel}.`)
    : outcome("H2", "fail", `Current level ${current} is below the job-rotation prerequisite level ${minLevel}.`);
}
