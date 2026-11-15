import type { ActionType, ExecutionStatus } from "@job-planner/shared";

export const actionText: Record<ActionType, string> = { training: "Training", job_rotation: "Job rotation" };

export const executionMeta: Record<ExecutionStatus | "scheduled", { label: string; className: string }> = {
  scheduled: { label: "Scheduled", className: "bg-info-soft text-info" },
  pending: { label: "Not started", className: "bg-muted text-muted-foreground" },
  in_progress: { label: "In progress", className: "bg-info-soft text-info" },
  completed: { label: "Completed", className: "bg-success-soft text-success" },
  not_completed: { label: "Not completed", className: "bg-danger-soft text-danger" },
};
