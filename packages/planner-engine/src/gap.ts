import { buildIndex, employeeName, processName, type WorkforceIndex } from "./context.js";
import type { CompetencyInput, EngineWarning, GapFlag, RuleConfig, SkillGapReport, SkillGapRow, WorkforceData } from "./types.js";
import { analysisRuleIssues, assertValid, isLevel } from "./validate.js";

/** FR-23: Skill Gap = max(0, Target − Current). */
export const skillGap = (currentLevel: number, targetLevel: number) => Math.max(0, targetLevel - currentLevel);

/** Current 0 with a target above 0: "required, no current skill" is undefined until U-01 is answered (D-12). */
export const isLevel0Pair = (c: Pick<CompetencyInput, "currentLevel" | "targetLevel">) => c.currentLevel === 0 && c.targetLevel > 0;

function classify(c: CompetencyInput, rules: RuleConfig) {
  if (!isLevel(c.currentLevel) || !isLevel(c.targetLevel))
    return { gap: 0, flags: ["invalid_levels"] as GapFlag[], plannable: false };
  const gap = skillGap(c.currentLevel, c.targetLevel);
  const flags: GapFlag[] = [];
  const inScope = c.currentLevel > 0 || gap > 0;
  if (inScope && c.assessmentCount === 0) flags.push("not_assessed");
  const level0 = isLevel0Pair(c);
  if (level0) flags.push("level0_policy_unresolved");
  return { gap, flags, plannable: gap > 0 && (!level0 || rules.level0Policy === "include") };
}

function explain(c: CompetencyInput, gap: number, flags: GapFlag[], plannable: boolean, rules: RuleConfig): string {
  if (flags.includes("invalid_levels")) return `Levels ${c.currentLevel}/${c.targetLevel} are outside 0–4; the record is excluded.`;
  const base = `max(0, ${c.targetLevel} − ${c.currentLevel}) = ${gap}.`;
  const notes: string[] = [];
  if (flags.includes("level0_policy_unresolved"))
    notes.push(
      rules.level0Policy === "include"
        ? "Current level 0 with a target above 0 is planned because the Level 0 policy is set to include."
        : "Current level 0 with a target above 0 is not planned until the Level 0 definition is confirmed (U-01).",
    );
  if (flags.includes("not_assessed")) notes.push("No assessment supports the current level yet.");
  if (gap > 0 && plannable && !notes.length) notes.push("Open gap; it becomes a candidate action.");
  if (gap === 0) notes.push("On or above target.");
  return [base, ...notes].join(" ");
}

function rowFor(c: CompetencyInput, index: WorkforceIndex, rules: RuleConfig): SkillGapRow {
  const { gap, flags, plannable } = classify(c, rules);
  const process = index.processes.get(c.processId)!;
  return {
    employeeId: c.employeeId,
    employeeName: employeeName(index, c.employeeId),
    processId: c.processId,
    processName: processName(index, c.processId),
    criticalityRating: process.criticalityRating,
    currentLevel: c.currentLevel,
    targetLevel: c.targetLevel,
    gap,
    assessed: c.assessmentCount > 0,
    assessmentCount: c.assessmentCount,
    latestAssessmentDate: c.latestAssessmentDate,
    plannable,
    flags,
    processBelowMinimum: index.covBase(c.processId) < process.minQualifiedOperators,
    explanation: explain(c, gap, flags, plannable, rules),
  };
}

/** Skill gaps for every active employee × active process record, in employee then process order. */
export function computeGapRows(data: WorkforceData, rules: RuleConfig, index: WorkforceIndex) {
  const activeE = new Set(index.activeEmployees.map((e) => e.employeeId));
  const activeP = new Set(index.activeProcesses.map((p) => p.processId));
  const seen = new Set<string>();
  const rows: SkillGapRow[] = [];
  let inactiveSkipped = 0;
  for (const c of [...data.competencies].sort((a, b) => a.employeeId - b.employeeId || a.processId - b.processId)) {
    if (!activeE.has(c.employeeId) || !activeP.has(c.processId)) {
      inactiveSkipped++;
      continue;
    }
    const k = `${c.employeeId}:${c.processId}`;
    if (seen.has(k)) continue;
    seen.add(k);
    rows.push(rowFor(c, index, rules));
  }
  const missingPairs = activeE.size * activeP.size - seen.size;
  return { rows, inactiveSkipped, missingPairs };
}

export function gapWarnings(summary: SkillGapReport["summary"], rules: RuleConfig): EngineWarning[] {
  const warnings: EngineWarning[] = [];
  if (summary.level0Excluded)
    warnings.push({
      code: "level0_policy_unresolved",
      message: `${summary.level0Excluded} gap(s) start at level 0 and are not planned until the Level 0 definition is confirmed (U-01).`,
    });
  else if (rules.level0Policy === "include" && summary.level0Planned)
    warnings.push({
      code: "level0_policy_include",
      message: `${summary.level0Planned} gap(s) start at level 0 and are planned because the Level 0 policy is set to include (U-01 still open).`,
    });
  if (summary.notAssessed)
    warnings.push({ code: "not_assessed", message: `${summary.notAssessed} in-scope pair(s) have no recorded assessment.` });
  if (summary.invalidRecords)
    warnings.push({ code: "invalid_levels", message: `${summary.invalidRecords} competency record(s) have levels outside 0–4 and were excluded.` });
  if (summary.missingPairs)
    warnings.push({
      code: "missing_competency_records",
      message: `${summary.missingPairs} active employee–process pair(s) have no competency record; no gap is calculated for them (they are not treated as level 0).`,
    });
  return warnings;
}

export function summariseGaps(rows: SkillGapRow[], missingPairs: number, inactiveSkipped: number): SkillGapReport["summary"] {
  const open = rows.filter((r) => r.gap > 0);
  return {
    pairsEvaluated: rows.length,
    openGaps: open.length,
    totalGapLevels: open.reduce((sum, r) => sum + r.gap, 0),
    plannableGaps: rows.filter((r) => r.plannable).length,
    employeesWithGaps: new Set(open.map((r) => r.employeeId)).size,
    level0Excluded: rows.filter((r) => r.flags.includes("level0_policy_unresolved") && !r.plannable).length,
    level0Planned: rows.filter((r) => r.flags.includes("level0_policy_unresolved") && r.plannable).length,
    notAssessed: rows.filter((r) => r.flags.includes("not_assessed")).length,
    invalidRecords: rows.filter((r) => r.flags.includes("invalid_levels")).length,
    missingPairs,
    inactiveSkipped,
  };
}

/** FR-23 report. Throws PlanningInputError on an invalid threshold or policy. */
export function analyseSkillGaps(data: WorkforceData, rules: RuleConfig): SkillGapReport {
  assertValid(analysisRuleIssues(rules));
  const index = buildIndex(data, rules, null);
  const { rows, inactiveSkipped, missingPairs } = computeGapRows(data, rules, index);
  const summary = summariseGaps(rows, missingPairs, inactiveSkipped);
  return {
    qualifiedThreshold: rules.qualifiedThreshold,
    level0Policy: rules.level0Policy,
    rows,
    summary,
    warnings: [...index.warnings, ...gapWarnings(summary, rules)],
  };
}
