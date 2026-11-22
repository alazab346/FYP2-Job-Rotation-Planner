// Display labels and parameter hints for each CONSTRAINT_RULE type read by the planning engine
// (FYP1 §3.1, mapping §9.5, docs/decisions.md P-07). Values shown are provisional pending HICOM validation.

export interface ConstraintMeta {
  label: string;
  /** Planning recommendations are refused while this rule is missing or switched off. */
  essential?: boolean;
  /** false: the rule is switched on or off only; its parameter stays empty. */
  hasParameter: boolean;
  parameterLabel: string;
  parameterHint: string;
}

export const constraintMeta: Record<string, ConstraintMeta> = {
  qualified_threshold: {
    label: "Qualified-backup threshold",
    hasParameter: true,
    parameterLabel: "Minimum level to count as a qualified backup (1–4)",
    parameterHint: "Used for coverage, backup risk and H4. Provisional level 3 (FYP1 §3.1); level 3 is also used if this rule is off.",
  },
  safety_certification: {
    label: "H1 · Safety / certification",
    hasParameter: true,
    parameterLabel: "Process id that requires certification",
    parameterHint: "One rule per process. Learner and trainer need a “certified” record on the Eligibility tab; no record counts as not certified.",
  },
  process_restriction: {
    label: "H1 · Process restriction",
    essential: true,
    hasParameter: false,
    parameterLabel: "Parameter",
    parameterHint: "No parameter. An active restriction on the Eligibility tab blocks the employee from the process and from counting as its backup or trainer.",
  },
  prerequisite_level: {
    label: "H2 · Prerequisite competency",
    essential: true,
    hasParameter: true,
    parameterLabel: "Minimum current level for job rotation (0–4)",
    parameterHint: "Job rotation only; training has no prerequisite level.",
  },
  availability: {
    label: "H3 · Employee availability",
    essential: true,
    hasParameter: true,
    parameterLabel: "Partial-availability policy",
    parameterHint: "partial:training_only = a partially available employee may train but not rotate; partial:blocked = partial availability blocks both. Any other value is invalid. No record counts as not available.",
  },
  minimum_coverage: {
    label: "H4 · Minimum operational coverage",
    essential: true,
    hasParameter: false,
    parameterLabel: "Parameter",
    parameterHint: "No parameter. A job rotation must not leave another process the employee backs up below its minimum qualified operators this month.",
  },
  shift_compatibility: {
    label: "H5 · Shift compatibility",
    essential: true,
    hasParameter: false,
    parameterLabel: "Parameter",
    parameterHint: "No parameter. Learner and trainer must share a shift in the planning period; an unknown shift fails.",
  },
  mentor_level: {
    label: "H6 · Trainer / mentor availability",
    essential: true,
    hasParameter: true,
    parameterLabel: "Minimum trainer level (1–4)",
    parameterHint: "Training needs an internal trainer at this level or above who is unrestricted, certified where required and available this month.",
  },
  mentor_capacity: {
    label: "H6 · Trainer capacity",
    hasParameter: true,
    parameterLabel: "Max learners per trainer per planning month (whole number, 1–1000)",
    parameterHint:
      "Applies per trainer per planning month across all training actions in that month's plan. It is not a simultaneous-session limit: overlapping session times are not checked. Provisional default: 2 (academic assumption, pending HICOM confirmation), used when this rule is missing.",
  },
  action_count_limit: {
    label: "H7 · Monthly action limit",
    hasParameter: true,
    parameterLabel: "Max actions per monthly plan",
    parameterHint: "Whole number. Selection stops once the monthly plan holds this many actions. A limit on the whole plan, not per employee.",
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
