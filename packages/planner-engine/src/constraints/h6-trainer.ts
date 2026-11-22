import { employeeName, isFullyAvailable, processName, type WorkforceIndex } from "../context.js";
import type { ConstraintOutcome } from "../types.js";
import { inactive, outcome, type ActionUnderCheck } from "./outcome.js";
import type { SelectionState } from "./state.js";

/** Why a pool trainer cannot take this learner now; null when they can. */
export function trainerBlocker(index: WorkforceIndex, trainerId: number, state: SelectionState): string | null {
  const a = index.availability(trainerId);
  if (state.released.has(trainerId)) return "released for a job rotation";
  if (!isFullyAvailable(a)) return a.status === null ? "no availability record" : `availability ${a.status.replace("_", " ")}`;
  const cap = index.rules.trainer.maxLearnersPerTrainer;
  if (cap !== null && (state.trainerLoad.get(trainerId) ?? 0) >= cap) return `already assigned ${cap} learner(s) this month (trainer capacity ${cap})`;
  return null;
}

export interface TrainerChoice {
  trainerId: number | null;
  /** Eligible trainers in the process other than the learner. */
  pool: number[];
}

/** Deterministic pick: an unblocked pool trainer on the learner's shift, else the lowest unblocked id. */
export function chooseTrainer(index: WorkforceIndex, learnerId: number, processId: number, state: SelectionState): TrainerChoice {
  const pool = index.trainerPool(processId).filter((id) => id !== learnerId);
  const usable = pool.filter((id) => trainerBlocker(index, id, state) === null);
  const shift = index.availability(learnerId).shift;
  const sameShift = shift === null ? undefined : usable.find((id) => index.availability(id).shift === shift);
  return { trainerId: sameShift ?? usable[0] ?? null, pool };
}

/**
 * H6. Training only: an internal trainer at or above the mentor level, unrestricted, certified where required
 * and available in the period. No qualifying trainer fails (U-13). Checks `a.trainerId` when one is given.
 */
export function checkTrainer(index: WorkforceIndex, a: ActionUnderCheck, state: SelectionState): ConstraintOutcome {
  const { active, minLevel } = index.rules.trainer;
  if (!active) return inactive("H6");
  if (a.actionType === "job_rotation") return outcome("H6", "not_applicable", "Job rotation does not need a trainer.");
  const process = processName(index, a.processId);
  const pool = index.trainerPool(a.processId).filter((id) => id !== a.employeeId);
  if (!pool.length)
    return outcome("H6", "fail", `No internal trainer at level ${minLevel}+ in ${process} who is unrestricted and certified where required (U-13).`);
  if (a.trainerId === null) {
    const blocked = pool.map((id) => `${employeeName(index, id)} (${trainerBlocker(index, id, state)})`);
    return outcome("H6", "fail", `${pool.length} qualifying trainer(s) in ${process}, none available: ${blocked.join(", ")}.`);
  }
  const name = employeeName(index, a.trainerId);
  if (!pool.includes(a.trainerId))
    return outcome("H6", "fail", `${name} is not a qualifying trainer in ${process} (level ${minLevel}+, unrestricted, certified where required).`);
  const blocker = trainerBlocker(index, a.trainerId, state);
  return blocker
    ? outcome("H6", "fail", `Trainer ${name} cannot train in ${index.period}: ${blocker}.`)
    : outcome("H6", "pass", `Trainer ${name} (level ${index.level(a.trainerId, a.processId)}) is available in ${index.period}.`);
}
