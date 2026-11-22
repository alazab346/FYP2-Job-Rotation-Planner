import type { Candidate } from "./candidates.js";
import { employeeName, processName, type WorkforceIndex } from "./context.js";
import type { CandidateDecision, CheckResult, ConstraintOutcome, TrainerAssignment } from "./types.js";

const f3 = (n: number) => n.toFixed(3);
const METHOD_LABEL = { min_max: "min–max normalised", max_scale: "scale-maximum normalised" } as const;
const RESULT_LABEL: Record<CheckResult, string> = {
  pass: "pass",
  fail: "FAIL",
  not_applicable: "n/a",
  not_evaluated: "not evaluated",
  inactive: "inactive",
};

/** NFR-2: gap, coverage condition, factor contributions, score, constraint results and the decision. */
export function explainCandidate(
  index: WorkforceIndex,
  c: Candidate,
  trainer: TrainerAssignment | null,
  checks: ConstraintOutcome[],
  decision: CandidateDecision,
  needLevel: number | null,
): string[] {
  const s = c.score;
  const process = index.processes.get(c.processId)!;
  const covBase = index.covBase(c.processId);
  const lines = [
    `${employeeName(index, c.employeeId)} is at level ${c.currentLevel} in ${processName(index, c.processId)} with target ${c.targetLevel}: skill gap ${c.gap}.`,
    `Priority ${f3(s.total)} = skill gap ${f3(s.skillGap.contribution)} + backup risk ${f3(s.backupRisk.contribution)} + criticality ${f3(s.criticality.contribution)} + operational need ${f3(s.operationalNeed.contribution)} (${METHOD_LABEL[s.normalizationMethod]}, scoring v${s.configId}).`,
    `${process.name} has ${covBase} qualified backup(s) for a minimum of ${process.minQualifiedOperators}${covBase < process.minQualifiedOperators ? ` (deficit ${process.minQualifiedOperators - covBase})` : ""}; criticality ${process.criticalityRating}; operational need ${needLevel ?? "not recorded"}.`,
    c.actionType === "job_rotation"
      ? "Job rotation: supervised exposure in the target process."
      : trainer
        ? `Training with ${trainer.employeeName} (level ${trainer.level}${trainer.shiftIdentifier ? `, shift ${trainer.shiftIdentifier}` : ""}).`
        : "Training without an assigned trainer.",
    `Hard constraints: ${checks.map((x) => `${x.ruleId} ${RESULT_LABEL[x.result]}`).join(", ")}.`,
  ];
  if (decision.status === "selected") lines.push(`Recommended: ${decision.reasons.join(" ")}`);
  else lines.push(`Not recommended (${decision.stage} stage): ${decision.reasons.join(" ")}`);
  return lines;
}
