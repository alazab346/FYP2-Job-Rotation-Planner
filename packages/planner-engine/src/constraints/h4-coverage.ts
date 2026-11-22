import { employeeName, isFullyAvailable, processName, type WorkforceIndex } from "../context.js";
import type { ConstraintOutcome } from "../types.js";
import { inactive, outcome, type ActionUnderCheck } from "./outcome.js";
import type { SelectionState } from "./state.js";

/** Processes (other than the destination) that releasing the learner would leave below their minimum. */
export function coverageShortfalls(index: WorkforceIndex, a: ActionUnderCheck, state: SelectionState) {
  const counted = isFullyAvailable(index.availability(a.employeeId)) && !state.released.has(a.employeeId);
  return index
    .baseQualifiedProcesses(a.employeeId)
    .filter((q) => q !== a.processId)
    .map((q) => {
      const before = state.monthlyCoverage.get(q) ?? 0;
      return { processId: q, before, after: before - (counted ? 1 : 0), minimum: index.processes.get(q)!.minQualifiedOperators };
    });
}

/**
 * H4 (P-05, coverage reading only). Job rotation fails if, for any process other than the destination
 * where the learner is base-qualified, CovMonth without the learner falls below the minimum.
 * CovMonth already excludes employees released by earlier selections.
 */
export function checkMinimumCoverage(index: WorkforceIndex, a: ActionUnderCheck, state: SelectionState): ConstraintOutcome {
  if (!index.rules.minimumCoverage.active) return inactive("H4");
  if (a.actionType === "training") return outcome("H4", "not_applicable", "Training does not release the employee from their processes.");
  const affected = coverageShortfalls(index, a, state);
  const learner = employeeName(index, a.employeeId);
  if (!affected.length) return outcome("H4", "pass", `${learner} is not a qualified backup in any other process, so no coverage is released.`);
  const short = affected.filter((x) => x.after < x.minimum);
  const describe = (x: (typeof affected)[number]) => `${processName(index, x.processId)} ${x.after} of ${x.minimum}`;
  return short.length
    ? outcome("H4", "fail", `Releasing ${learner} would leave ${short.map(describe).join(", ")} available qualified operators, below the minimum.`)
    : outcome("H4", "pass", `Every other process ${learner} backs up keeps its minimum after release (${affected.map(describe).join(", ")}).`);
}
