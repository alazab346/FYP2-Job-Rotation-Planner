import type { PlanDecisionKind, SavedPlanItem, SavedPlanStatus } from "@job-planner/shared";
import { actionLabel } from "../labels";

export const planStatusMeta: Record<SavedPlanStatus, { label: string; className: string; note: string }> = {
  draft: {
    label: "Draft",
    className: "bg-muted text-muted-foreground",
    note: "Saved for review. No action has been approved yet.",
  },
  in_review: {
    label: "Under review",
    className: "bg-info-soft text-info",
    note: "Decisions are being recorded. Finalise once every action is approved, modified or rejected.",
  },
  finalized: {
    label: "Finalised",
    className: "bg-success-soft text-success",
    note: "Decisions are locked. Approved and modified actions are ready for execution, which is recorded in a later phase.",
  },
  superseded: {
    label: "Superseded",
    className: "bg-muted text-muted-foreground",
    note: "Replaced by a newer draft; kept for the audit trail.",
  },
};

export const decisionLabel: Record<PlanDecisionKind, string> = {
  approved: "Approved",
  modified: "Modified",
  rejected: "Rejected",
  returned_for_review: "Returned for review (failed re-check)",
};

/**
 * Why an item is back in review. A failed *requested change* (a modification) is worded as such: the reason
 * belongs to the action that was asked for, while the effective action is unchanged.
 */
export function reviewFailure(item: SavedPlanItem): string | null {
  const d = item.latestDecision;
  const reason = d?.revalidation?.reasons[0];
  if (item.status !== "needs_review" || !d || !reason) return null;
  const sameTrainer = (d.trainer?.employeeId ?? null) === (item.effectiveTrainer?.employeeId ?? null);
  if (d.actionType && (d.actionType !== item.effectiveActionType || !sameTrainer)) {
    const asked = `${actionLabel[d.actionType]}${d.trainer ? ` with ${d.trainer.name}` : ""}`;
    return `The requested change to ${asked} failed the re-check: ${reason} The recommended action is still ${actionLabel[item.effectiveActionType]}.`;
  }
  return `Re-check failed: ${reason}`;
}

