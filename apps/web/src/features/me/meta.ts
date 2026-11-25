import type { ActionType, ExecutionStatus } from "@job-planner/shared";

export const actionText: Record<ActionType, string> = { training: "Training", job_rotation: "Job rotation" };

export const executionMeta: Record<ExecutionStatus | "scheduled", { label: string; className: string }> = {
  scheduled: { label: "Scheduled", className: "bg-info-soft text-info" },
  pending: { label: "Not started", className: "bg-muted text-muted-foreground" },
  in_progress: { label: "In progress", className: "bg-info-soft text-info" },
  completed: { label: "Completed", className: "bg-success-soft text-success" },
  not_completed: { label: "Not completed", className: "bg-danger-soft text-danger" },
};

type Meta = { label: string; className: string };
const UNTRACKED: Meta = { label: "Approved", className: "bg-muted text-muted-foreground" };

/**
 * Label of an approved action for the employee. With no execution record yet the action is only "Approved" (the
 * supervisor has not started tracking it); "Scheduled" is reserved for an action that really has a scheduled record.
 */
export function actionStatusMeta(status: ExecutionStatus | "scheduled" | null): Meta {
  return status === null ? UNTRACKED : executionMeta[status];
}
