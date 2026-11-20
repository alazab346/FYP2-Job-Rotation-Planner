// Display labels and parameter hints for each hard-constraint type
// (report §2.x and §3.1). The planning engine implements each type.

export const constraintMeta: Record<string, { label: string; parameterLabel: string; parameterHint: string }> = {
  prerequisite_competency: {
    label: "Prerequisite competency",
    parameterLabel: "Minimum current level (0–4)",
    parameterHint: "Job rotation needs at least this level in the target process.",
  },
  employee_availability: {
    label: "Employee availability",
    parameterLabel: "Required status",
    parameterHint: "Availability status the employee must have in the planning period.",
  },
  minimum_staffing: {
    label: "Minimum staffing / coverage",
    parameterLabel: "Rule",
    parameterHint: "process_minimum = keep each process at its minimum qualified operators.",
  },
  shift_compatibility: {
    label: "Shift compatibility",
    parameterLabel: "Rule",
    parameterHint: "same_shift = trainee and trainer/mentor share a shift.",
  },
  trainer_availability: {
    label: "Trainer / mentor availability",
    parameterLabel: "Minimum trainer level (0–4)",
    parameterHint: "Level 4 = independent and can train others.",
  },
  safety_certification: {
    label: "Safety / certification",
    parameterLabel: "Required eligibility",
    parameterHint: "Checked against the Eligibility tab.",
  },
  action_count_limit: {
    label: "Action-count limit",
    parameterLabel: "Max actions per employee per month",
    parameterHint: "Whole number.",
  },
  development_capacity: {
    label: "Development capacity",
    parameterLabel: "Max actions per monthly plan",
    parameterHint: "Greedy selection stops at this limit (FR-33).",
  },
};

export const SHIFTS = ["A", "B"] as const;

export const AVAILABILITY_STATUSES = [
  { value: "available", label: "Available" },
  { value: "partial", label: "Partial" },
  { value: "on_leave", label: "On leave" },
  { value: "unavailable", label: "Unavailable" },
] as const;

export const ELIGIBILITY_TYPES = [
  { value: "certification", label: "Certification" },
  { value: "process_restriction", label: "Process restriction" },
] as const;

export const CERTIFICATION_STATUSES = [
  { value: "certified", label: "Certified" },
  { value: "not_certified", label: "Not certified" },
  { value: "pending", label: "Pending" },
] as const;

export const RESTRICTION_STATUSES = [
  { value: "active", label: "Active" },
  { value: "inactive", label: "Inactive" },
] as const;
