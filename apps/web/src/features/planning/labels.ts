import type { ActionType } from "@job-planner/shared";
import type { ItemStatus } from "@/api/mock/planning";

export const actionLabel: Record<ActionType, string> = {
  training: "Training",
  job_rotation: "Job rotation",
};

export const statusMeta: Record<ItemStatus, { label: string; className: string }> = {
  pending: { label: "Awaiting decision", className: "bg-muted text-muted-foreground" },
  approved: { label: "Approved", className: "bg-success-soft text-success" },
  modified: { label: "Modified", className: "bg-info-soft text-info" },
  rejected: { label: "Rejected", className: "bg-danger-soft text-danger" },
  needs_review: { label: "Needs review", className: "bg-warning-soft text-warning" },
};

export const constraintLabel: Record<string, string> = {
  prerequisite_competency: "Prerequisite competency",
  employee_availability: "Employee availability",
  minimum_staffing: "Minimum staffing",
  shift_compatibility: "Shift compatibility",
  trainer_availability: "Trainer availability",
  safety_certification: "Safety / certification",
};
