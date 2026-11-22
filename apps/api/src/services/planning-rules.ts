// Interprets CONSTRAINT_RULE rows (mapping §9.5, P-07) and SCORING_CONFIGURATION versions as typed engine
// configuration. The planning preview fails closed: an essential hard constraint that is missing, switched off
// or malformed is an issue that stops the calculation (HTTP 422), because guessing would invent a business rule
// or silently approve unsafe actions. Conditional rules (certification per process, monthly action limit) only
// warn when absent.
import type { EngineWarning, FactorScales, RuleConfig, ScoringConfigInput } from "@job-planner/planner-engine";
import type { ConstraintRule, ScoringConfiguration } from "@prisma/client";
import { MAX_NEED_LEVEL } from "../lib/validation.js";

/** Provisional θ when no qualified_threshold rule exists (FYP1 §3.1: Level 3, pending HICOM; O-02). */
export const PROVISIONAL_QUALIFIED_THRESHOLD = 3;
/**
 * Provisional trainer capacity: learners per trainer per planning month (not simultaneous-session capacity),
 * used when no `mentor_capacity` rule exists. Academic assumption pending HICOM confirmation.
 */
export const PROVISIONAL_MENTOR_CAPACITY = 2;
export const MENTOR_CAPACITY_MIN = 1;
export const MENTOR_CAPACITY_MAX = 1000;

/** The whole number a `mentor_capacity` parameter holds, or null when it is not a valid capacity. */
export function parseMentorCapacity(text: string | null | undefined): number | null {
  const trimmed = text?.trim() ?? "";
  const n = Number(trimmed);
  return trimmed !== "" && Number.isInteger(n) && n >= MENTOR_CAPACITY_MIN && n <= MENTOR_CAPACITY_MAX ? n : null;
}
/** U-01 is open, so level-0 gaps are not planned (D-12). */
export const LEVEL0_POLICY = "exclude" as const;
/** Scale maxima for max_scale: competency 0–4; criticality and need 1–5 placeholders (U-04). */
export const FACTOR_SCALES: FactorScales = { skillGap: 4, criticality: 5, operationalNeed: MAX_NEED_LEVEL, backupRisk: null };

const KNOWN_TYPES = new Set([
  "qualified_threshold",
  "safety_certification",
  "process_restriction",
  "prerequisite_level",
  "availability",
  "minimum_coverage",
  "shift_compatibility",
  "mentor_level",
  "mentor_capacity",
  "action_count_limit",
]);
const ANALYSIS_TYPES = new Set(["qualified_threshold", "safety_certification", "process_restriction"]);

/** Hard constraints the preview cannot run without (fail closed). Certification and H7 are conditional. */
const ESSENTIAL: { type: string; id: string; label: string }[] = [
  { type: "process_restriction", id: "H1", label: "process restriction" },
  { type: "prerequisite_level", id: "H2", label: "prerequisite competency" },
  { type: "availability", id: "H3", label: "employee availability" },
  { type: "minimum_coverage", id: "H4", label: "minimum operational coverage" },
  { type: "shift_compatibility", id: "H5", label: "shift compatibility" },
  { type: "mentor_level", id: "H6", label: "trainer / mentor availability" },
];
const AVAILABILITY_POLICIES: Record<string, "training_only" | "blocked"> = {
  "partial:training_only": "training_only",
  "partial:blocked": "blocked",
};

type RuleRow = Pick<ConstraintRule, "constraintId" | "constraintType" | "parameterValue" | "isActive">;

export interface Scoped {
  /** Gap and coverage analysis. */
  analysis: string[];
  /** Planning preview only. */
  planning: string[];
}

export interface ResolvedRules {
  rules: RuleConfig;
  warnings: { analysis: EngineWarning[]; planning: EngineWarning[] };
  issues: Scoped;
}

export function resolveRules(rows: RuleRow[]): ResolvedRules {
  const warnings: ResolvedRules["warnings"] = { analysis: [], planning: [] };
  const issues: Scoped = { analysis: [], planning: [] };
  const scope = (type: string) => (ANALYSIS_TYPES.has(type) ? "analysis" : "planning");
  const warn = (type: string, code: string, message: string) => warnings[scope(type)].push({ code, message });
  const active = rows.filter((r) => r.isActive).sort((a, b) => a.constraintId - b.constraintId);
  const ofType = (type: string) => active.filter((r) => r.constraintType === type);

  function single(type: string): RuleRow | undefined {
    const list = ofType(type);
    if (list.length > 1)
      warn(type, "duplicate_rule", `${list.length} active "${type}" rules; constraint rule ${list[0].constraintId} is used.`);
    return list[0];
  }
  function whole(row: RuleRow, label: string, min: number, max: number): number | null {
    const text = row.parameterValue?.trim() ?? "";
    const n = Number(text);
    if (text !== "" && Number.isInteger(n) && n >= min && n <= max) return n;
    issues[scope(row.constraintType)].push(`${label} (constraint rule ${row.constraintId}) must be a whole number from ${min} to ${max}; found "${text}".`);
    return null;
  }
  function notConfigured(type: string, rule: string) {
    warn(type, "rule_not_configured", `No active "${type}" rule: ${rule} is not enforced.`);
  }

  const all = (type: string) => rows.filter((r) => r.constraintType === type);
  for (const { type, id, label } of ESSENTIAL) {
    if (!all(type).length)
      issues.planning.push(`Required hard constraint ${id} (${label}) is missing: there is no "${type}" constraint rule. The system maintainer must add it and an Administrator must switch it on.`);
    else if (!ofType(type).length)
      issues.planning.push(`Required hard constraint ${id} (${label}) is switched off. An Administrator must switch the "${type}" rule on under Constraint rules.`);
  }
  for (const r of all("safety_certification").filter((r) => !r.isActive))
    issues.planning.push(`H1 certification rule ${r.constraintId} (process ${r.parameterValue?.trim() || "?"}) is switched off. Switch it on, or ask the system maintainer to remove it if that process no longer needs certification.`);
  const capacityRows = all("mentor_capacity");
  if (capacityRows.length && !ofType("mentor_capacity").length)
    issues.planning.push('Trainer capacity rule "mentor_capacity" is switched off. An Administrator must switch it on or ask the system maintainer to remove it.');

  const thresholdRow = single("qualified_threshold");
  if (!thresholdRow)
    warn("qualified_threshold", "provisional_threshold", `No active "qualified_threshold" rule: the provisional level ${PROVISIONAL_QUALIFIED_THRESHOLD} is used.`);
  const qualifiedThreshold = thresholdRow ? (whole(thresholdRow, "Qualified-backup threshold", 1, 4) ?? PROVISIONAL_QUALIFIED_THRESHOLD) : PROVISIONAL_QUALIFIED_THRESHOLD;

  const certRows = ofType("safety_certification");
  if (!certRows.length) notConfigured("safety_certification", "no process requires certification, so the certification part of H1");
  const requiredProcessIds = [...new Set(certRows.map((r) => whole(r, "Certification-required process id", 1, Number.MAX_SAFE_INTEGER)).filter((n): n is number => n !== null))].sort((a, b) => a - b);

  const restriction = single("process_restriction");
  if (!restriction) notConfigured("process_restriction", "the restriction part of H1 (and its effect on coverage)");

  const prerequisite = single("prerequisite_level");

  const availability = single("availability");
  const partialText = availability?.parameterValue?.trim() ?? "";
  const partialPolicy = AVAILABILITY_POLICIES[partialText];
  if (availability && !partialPolicy)
    issues.planning.push(`Availability rule (constraint rule ${availability.constraintId}) has parameter "${partialText}"; use "partial:training_only" or "partial:blocked".`);

  const coverage = single("minimum_coverage");
  const shift = single("shift_compatibility");
  const mentor = single("mentor_level");
  const capacityRow = single("mentor_capacity");
  if (!capacityRows.length)
    warnings.planning.push({
      code: "provisional_mentor_capacity",
      message: `No "mentor_capacity" rule: the provisional capacity of ${PROVISIONAL_MENTOR_CAPACITY} learners per trainer per planning month is used (pending HICOM confirmation).`,
    });
  const limit = single("action_count_limit");
  if (!limit) notConfigured("action_count_limit", "H7 monthly action limit");

  const unknown = [...new Set(active.filter((r) => !KNOWN_TYPES.has(r.constraintType)).map((r) => r.constraintType))];
  if (unknown.length)
    warnings.planning.push({ code: "unknown_rule_type", message: `Constraint rule type(s) ${unknown.join(", ")} are not used by the planning engine.` });

  const rules: RuleConfig = {
    qualifiedThreshold,
    level0Policy: LEVEL0_POLICY,
    restriction: { active: !!restriction },
    certification: { active: certRows.length > 0, requiredProcessIds },
    prerequisite: { active: !!prerequisite, minLevel: prerequisite ? (whole(prerequisite, "Prerequisite level", 0, 4) ?? 0) : 0 },
    availability: { active: !!availability, partialPolicy: partialPolicy ?? "blocked" },
    minimumCoverage: { active: !!coverage },
    shiftCompatibility: { active: !!shift },
    trainer: { active: !!mentor, minLevel: mentor ? (whole(mentor, "Mentor level", 1, 4) ?? 4) : 4, maxLearnersPerTrainer: capacityRow ? (whole(capacityRow, "Trainer capacity", MENTOR_CAPACITY_MIN, MENTOR_CAPACITY_MAX) ?? PROVISIONAL_MENTOR_CAPACITY) : PROVISIONAL_MENTOR_CAPACITY },
    actionLimit: { active: !!limit, maxActions: limit ? (whole(limit, "Monthly action limit", 1, 100_000) ?? 1) : 1 },
  };
  return { rules, warnings, issues };
}

const isoDate = (d: Date) => d.toISOString().slice(0, 10);

/** The version in force on the first day of the period: newest effective date, then highest configId. */
export function scoringConfigFor(configs: ScoringConfiguration[], period: string): ScoringConfigInput | null {
  const firstDay = `${period}-01`;
  const chosen = configs
    .filter((c) => isoDate(c.effectiveDate) <= firstDay)
    .sort((a, b) => isoDate(b.effectiveDate).localeCompare(isoDate(a.effectiveDate)) || b.configId - a.configId)[0];
  if (!chosen) return null;
  return {
    configId: chosen.configId,
    skillGapWeight: chosen.weightGap,
    backupRiskWeight: chosen.weightBackupRisk,
    criticalityWeight: chosen.weightCriticality,
    operationalNeedWeight: chosen.weightNeed,
    normalizationMethod: chosen.normalizationMethod as ScoringConfigInput["normalizationMethod"],
    effectiveDate: isoDate(chosen.effectiveDate),
  };
}

export function noScoringMessage(configs: ScoringConfiguration[], period: string): string {
  const earliest = [...configs].sort((a, b) => a.effectiveDate.getTime() - b.effectiveDate.getTime() || a.configId - b.configId)[0];
  return earliest
    ? `No scoring configuration is in force for ${period}. The earliest version (v${earliest.configId}) takes effect on ${isoDate(earliest.effectiveDate)}.`
    : "No scoring configuration exists yet. An Administrator must create one before recommendations can be previewed.";
}
