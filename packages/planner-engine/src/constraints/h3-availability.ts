import { AVAILABLE, PARTIAL, type WorkforceIndex } from "../context.js";
import type { ConstraintOutcome } from "../types.js";
import { inactive, outcome, type ActionUnderCheck } from "./outcome.js";

/**
 * H3. Learner availability in the period. `unavailable` (and any non-available status) fails both
 * action types; `partial` allows training only under the provisional policy (U-05); a missing record fails.
 */
export function checkAvailability(index: WorkforceIndex, a: ActionUnderCheck): ConstraintOutcome {
  const { active, partialPolicy } = index.rules.availability;
  if (!active) return inactive("H3");
  const { status, ambiguous } = index.availability(a.employeeId);
  const note = ambiguous ? " (several rows this period; the most restrictive is used)" : "";
  if (status === null) return outcome("H3", "fail", `No availability record for ${index.period}; treated as not available.`);
  if (status === AVAILABLE) return outcome("H3", "pass", `Available in ${index.period}${note}.`);
  if (status === PARTIAL) {
    if (partialPolicy === "training_only" && a.actionType === "training")
      return outcome("H3", "pass", `Partially available in ${index.period}; partial availability allows training (provisional, U-05)${note}.`);
    return outcome(
      "H3",
      "fail",
      partialPolicy === "training_only"
        ? `Partially available in ${index.period}; partial availability does not allow job rotation (provisional, U-05)${note}.`
        : `Partially available in ${index.period}; the configured policy blocks partial availability${note}.`,
    );
  }
  return outcome("H3", "fail", `Availability in ${index.period} is ${status.replace("_", " ")}${note}.`);
}
