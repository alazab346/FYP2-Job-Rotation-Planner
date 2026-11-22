import type { ActionType, PlanScore } from "@job-planner/shared";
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
  prerequisite_level: "Prerequisite competency",
  availability: "Employee availability",
  minimum_coverage: "Minimum coverage",
  shift_compatibility: "Shift compatibility",
  mentor_level: "Trainer availability",
  safety_certification: "Safety / certification",
};

export const scoringText = (score: Pick<PlanScore, "configId" | "normalizationMethod">) =>
  `scoring v${score.configId} (${score.normalizationMethod === "min_max" ? "min–max" : "scale maximum"})`;
