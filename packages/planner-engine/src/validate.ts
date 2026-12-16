import type { FactorScales, RuleConfig, ScoringConfigInput } from "./types.js";

/** Structurally invalid input or configuration: the engine refuses to produce results. */
export class PlanningInputError extends Error {
  constructor(readonly issues: string[]) {
    super(`Invalid planning input: ${issues.join(" ")}`);
    this.name = "PlanningInputError";
  }
}

/** Competency scale 0–4 (ENGINEERING_RULES.md rule 7). */
export const MIN_LEVEL = 0;
export const MAX_LEVEL = 4;
/** Tolerance for "weights sum to 1", matching the scoring-configuration API. */
export const WEIGHT_SUM_TOLERANCE = 0.001;

const PERIOD_RE = /^\d{4}-(0[1-9]|1[0-2])$/;

export const isLevel = (n: unknown): n is number => Number.isInteger(n) && (n as number) >= MIN_LEVEL && (n as number) <= MAX_LEVEL;
const isWholeAtLeast = (n: unknown, min: number) => Number.isInteger(n) && (n as number) >= min;

export function periodIssues(period: string): string[] {
  return PERIOD_RE.test(period) ? [] : [`Planning period "${period}" must use YYYY-MM.`];
}

/** What gap and coverage analysis depend on. */
export function analysisRuleIssues(rules: RuleConfig): string[] {
  const issues: string[] = [];
  if (!isLevel(rules.qualifiedThreshold) || rules.qualifiedThreshold < 1)
    issues.push("Qualified-backup threshold must be a whole level from 1 to 4.");
  if (rules.level0Policy !== "exclude" && rules.level0Policy !== "include")
    issues.push("Level 0 policy must be exclude or include.");
  if (rules.certification.requiredProcessIds.some((id) => !isWholeAtLeast(id, 1)))
    issues.push("Certification-required process ids must be positive whole numbers.");
  return issues;
}

/**
 * Hard constraints that must be active for the preview to run (fail closed). Certification (H1, certification part)
 * and the monthly action limit (H7) are conditional: they apply only where configured.
 */
function essentialRuleIssues(rules: RuleConfig): string[] {
  const required: [boolean, string][] = [
    [rules.restriction.active, "H1 (process restriction)"],
    [rules.prerequisite.active, "H2 (prerequisite competency)"],
    [rules.availability.active, "H3 (employee availability)"],
    [rules.minimumCoverage.active, "H4 (minimum operational coverage)"],
    [rules.shiftCompatibility.active, "H5 (shift compatibility)"],
    [rules.trainer.active, "H6 (trainer / mentor availability)"],
  ];
  return required
    .filter(([active]) => !active)
    .map(([, name]) => `Hard constraint ${name} must be active before recommendations can be generated. Ask an Administrator to switch it on under Constraint rules.`);
}

/** Everything the planning preview depends on. */
export function planningRuleIssues(rules: RuleConfig): string[] {
  const issues = [...analysisRuleIssues(rules), ...essentialRuleIssues(rules)];
  if (rules.prerequisite.active && !isLevel(rules.prerequisite.minLevel))
    issues.push("Prerequisite level must be a whole level from 0 to 4.");
  if (rules.trainer.active && (!isLevel(rules.trainer.minLevel) || rules.trainer.minLevel < 1))
    issues.push("Mentor level must be a whole level from 1 to 4.");
  if (rules.trainer.maxLearnersPerTrainer !== null && !isWholeAtLeast(rules.trainer.maxLearnersPerTrainer, 1))
    issues.push("Mentor capacity must be a whole number of at least 1.");
  if (rules.actionLimit.active && !isWholeAtLeast(rules.actionLimit.maxActions, 1))
    issues.push("Monthly action limit must be a whole number of at least 1.");
  if (rules.availability.partialPolicy !== "training_only" && rules.availability.partialPolicy !== "blocked")
    issues.push("Partial-availability policy must be training_only or blocked.");
  return issues;
}

export function scoringIssues(config: ScoringConfigInput | null): string[] {
  if (!config) return ["No scoring configuration is in force for this planning period."];
  const weights = [config.skillGapWeight, config.backupRiskWeight, config.criticalityWeight, config.operationalNeedWeight];
  const issues: string[] = [];
  if (weights.some((w) => !Number.isFinite(w) || w < 0 || w > 1)) issues.push("Each scoring weight must be between 0 and 1.");
  else if (Math.abs(weights.reduce((a, b) => a + b, 0) - 1) > WEIGHT_SUM_TOLERANCE) issues.push("Scoring weights must sum to 1.");
  if (config.normalizationMethod !== "min_max" && config.normalizationMethod !== "max_scale")
    issues.push(`Unknown normalisation method "${String(config.normalizationMethod)}".`);
  return issues;
}

export function scaleIssues(scales: FactorScales): string[] {
  const positive = (n: number | null) => n === null || (Number.isFinite(n) && n > 0);
  return positive(scales.skillGap) && positive(scales.criticality) && positive(scales.operationalNeed) && positive(scales.backupRisk)
    ? []
    : ["Factor scales must be positive numbers."];
}

export function assertValid(issues: string[]): void {
  if (issues.length) throw new PlanningInputError(issues);
}
