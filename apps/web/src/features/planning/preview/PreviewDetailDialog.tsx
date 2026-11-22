import type { CandidateResult } from "@job-planner/planner-engine";
import { actionLabel, scoringText } from "../labels";
import { CandidateDetailDialog } from "./CandidateDetailDialog";

/** Preview candidate details (nothing saved). */
export function PreviewDetailDialog({ candidate: c, onClose }: { candidate: CandidateResult; onClose: () => void }) {
  const d = c.decision;
  return (
    <CandidateDetailDialog
      onClose={onClose}
      detail={{
        title: `${d.status === "selected" ? `#${d.selectionOrder} · ` : ""}${c.employeeName} · ${c.processName}`,
        description: `${actionLabel[c.actionType]}${c.trainer ? ` with ${c.trainer.employeeName}` : ""} · level ${c.currentLevel} → ${c.targetLevel} · priority rank ${c.priorityRank} · ${scoringText(c.score)}`,
        score: c.score,
        priorityScore: c.priorityScore,
        checks: c.checks,
        outcome: { selected: d.status === "selected", heading: d.status === "selected" ? "Recommended" : `Not recommended (${d.stage} stage)`, lines: c.explanation },
      }}
    />
  );
}
