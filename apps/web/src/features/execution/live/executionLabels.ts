import type { ExecutionEventType, ExecutionRecordStatus, ReassessmentOutcome } from "@job-planner/shared";

/** Provisional status vocabulary (docs/decisions.md X-02), pending HICOM confirmation. */
export const executionStatusMeta: Record<ExecutionRecordStatus | "untracked", { label: string; className: string }> = {
  untracked: { label: "Not tracked", className: "bg-muted text-muted-foreground" },
  scheduled: { label: "Scheduled", className: "bg-info-soft text-info" },
  in_progress: { label: "In progress", className: "bg-info-soft text-info" },
  completed: { label: "Completed", className: "bg-success-soft text-success" },
  not_completed: { label: "Not completed", className: "bg-danger-soft text-danger" },
};

/** Button label for moving to a status, given where the record is now. */
export function transitionLabel(from: ExecutionRecordStatus, to: ExecutionRecordStatus): string {
  if (to === "in_progress") return from === "completed" ? "Re-open" : "Start";
  if (to === "completed") return "Complete";
  if (to === "not_completed") return from === "scheduled" ? "Cancel" : "Not completed";
  return "Reschedule";
}

/** Changes that need a reason (same rule as the API, MIN_EXECUTION_REASON). */
export const needsReason = (from: ExecutionRecordStatus, to: ExecutionRecordStatus) => to === "not_completed" || from === "completed" || from === "not_completed";
export const MIN_REASON = 10;

export const outcomeMeta: Record<ReassessmentOutcome, { label: string; className: string }> = {
  improved: { label: "Improved", className: "bg-success-soft text-success" },
  unchanged: { label: "Unchanged", className: "bg-muted text-muted-foreground" },
  declined: { label: "Lower", className: "bg-danger-soft text-danger" },
};

export const eventLabel: Record<ExecutionEventType, string> = {
  created: "Tracking started",
  status_changed: "Status changed",
  details_updated: "Details updated",
  reassessed: "Reassessed",
};
