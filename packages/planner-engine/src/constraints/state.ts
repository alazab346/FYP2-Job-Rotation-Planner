import { initialMonthlyCoverage } from "../coverage.js";
import type { WorkforceIndex } from "../context.js";

/** What earlier selections change (FR-33: constraint state is updated after each selection). */
export interface SelectionState {
  /** Employees released by a selected job rotation (mapping §6 B). */
  released: Set<number>;
  /** Employees already committed to a selected action, as learner or trainer. */
  committed: Set<number>;
  /** CovMonth per process with released employees removed. */
  monthlyCoverage: Map<number, number>;
  /** Learners assigned to each trainer. */
  trainerLoad: Map<number, number>;
  selectedPairs: Set<string>;
  selectedCount: number;
}

export function initialState(index: WorkforceIndex): SelectionState {
  return {
    released: new Set(),
    committed: new Set(),
    monthlyCoverage: initialMonthlyCoverage(index),
    trainerLoad: new Map(),
    selectedPairs: new Set(),
    selectedCount: 0,
  };
}
