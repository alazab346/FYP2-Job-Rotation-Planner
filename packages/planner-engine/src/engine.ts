import { generateCandidates, needsForPeriod, type Candidate } from "./candidates.js";
import { evaluateAction, initialState } from "./constraints/index.js";
import { buildIndex, employeeName, processName, type WorkforceIndex } from "./context.js";
import { certificationWarnings, coverageDeficit, initialMonthlyCoverage } from "./coverage.js";
import { explainCandidate } from "./explain.js";
import { computeGapRows, gapWarnings, summariseGaps } from "./gap.js";
import { resolveScales } from "./score.js";
import { selectActions, type EvaluatedCandidate, type SelectionOutcome } from "./select.js";
import type { CandidateResult, EngineWarning, PlanPreview, PlanningInput, ProcessSnapshot, RuleId, RuleConfig, TrainerAssignment } from "./types.js";
import { assertValid, periodIssues, planningRuleIssues, scaleIssues, scoringIssues } from "./validate.js";

function trainerAssignment(index: WorkforceIndex, trainerId: number | null, processId: number): TrainerAssignment | null {
  if (trainerId === null) return null;
  return {
    employeeId: trainerId,
    employeeName: employeeName(index, trainerId),
    level: index.level(trainerId, processId),
    shiftIdentifier: index.availability(trainerId).shift,
  };
}

function toResult(index: WorkforceIndex, c: EvaluatedCandidate, sel: SelectionOutcome, needs: Map<number, number>): CandidateResult {
  const trainer = trainerAssignment(index, sel.trainerId, c.processId);
  return {
    candidateId: c.candidateId,
    employeeId: c.employeeId,
    employeeName: employeeName(index, c.employeeId),
    processId: c.processId,
    processName: processName(index, c.processId),
    actionType: c.actionType,
    currentLevel: c.currentLevel,
    targetLevel: c.targetLevel,
    gap: c.gap,
    priorityScore: c.score.total,
    priorityRank: c.priorityRank,
    score: c.score,
    trainer,
    checks: sel.checks,
    feasible: c.feasibility.feasible,
    decision: sel.decision,
    explanation: explainCandidate(index, c, trainer, sel.checks, sel.decision, needs.get(c.processId) ?? null),
  };
}

function inactiveRules(rules: RuleConfig): RuleId[] {
  const off: [RuleId, boolean][] = [
    ["H1", !rules.restriction.active && !rules.certification.active],
    ["H2", !rules.prerequisite.active],
    ["H3", !rules.availability.active],
    ["H4", !rules.minimumCoverage.active],
    ["H5", !rules.shiftCompatibility.active],
    ["H6", !rules.trainer.active],
    ["H7", !rules.actionLimit.active],
  ];
  return off.filter(([, isOff]) => isOff).map(([id]) => id);
}

function planningWarnings(index: WorkforceIndex, candidates: Candidate[], needs: Map<number, number>): EngineWarning[] {
  const warnings: EngineWarning[] = [];
  const off = inactiveRules(index.rules);
  if (off.length) warnings.push({ code: "inactive_rules", message: `Hard constraint(s) ${off.join(", ")} are inactive and not enforced.` });
  const processIds = [...new Set(candidates.map((c) => c.processId))].sort((a, b) => a - b);
  const noNeed = processIds.filter((p) => !needs.has(p));
  if (noNeed.length)
    warnings.push({
      code: "missing_operational_need",
      message: `No operational need recorded for ${index.period} in ${noNeed.map((p) => processName(index, p)).join(", ")}; that factor counts as 0.`,
    });
  if (index.rules.trainer.active) {
    const noTrainer = processIds.filter((p) => index.trainerPool(p).length === 0);
    if (noTrainer.length)
      warnings.push({
        code: "no_internal_trainer",
        message: `No internal trainer at level ${index.rules.trainer.minLevel}+ in ${noTrainer.map((p) => processName(index, p)).join(", ")}; training there fails H6 (U-13).`,
      });
  }
  const missing = index.activeEmployees.filter((e) => index.availability(e.employeeId).status === null).length;
  if (missing)
    warnings.push({
      code: missing === index.activeEmployees.length ? "no_availability_data" : "missing_availability",
      message: `${missing} active employee(s) have no availability record for ${index.period}; they fail H3 and do not count as available.`,
    });
  return [...warnings, ...certificationWarnings(index)];
}

function snapshots(index: WorkforceIndex, needs: Map<number, number>): ProcessSnapshot[] {
  const monthly = initialMonthlyCoverage(index);
  return index.activeProcesses.map((p) => ({
    processId: p.processId,
    processName: p.name,
    minQualifiedOperators: p.minQualifiedOperators,
    criticalityRating: p.criticalityRating,
    baselineQualified: index.covBase(p.processId),
    baselineDeficit: coverageDeficit(index.covBase(p.processId), p.minQualifiedOperators),
    monthlyAvailableQualified: monthly.get(p.processId) ?? 0,
    needLevel: needs.get(p.processId) ?? null,
  }));
}

/**
 * FR-29 to FR-33: gap → score → H1–H6 feasibility → greedy selection with H7, for one planning period.
 * Pure and deterministic; nothing is stored. Throws PlanningInputError on invalid input or configuration.
 */
export function runPlanningPreview(input: PlanningInput): PlanPreview {
  assertValid([...periodIssues(input.period), ...planningRuleIssues(input.rules), ...scoringIssues(input.scoring), ...scaleIssues(input.scales)]);
  const scoring = input.scoring!;
  const index = buildIndex(input, input.rules, input.period);
  const { rows, inactiveSkipped, missingPairs } = computeGapRows(input, input.rules, index);
  const gapSummary = summariseGaps(rows, missingPairs, inactiveSkipped);
  const needs = needsForPeriod(input.operationalNeeds, input.period);
  const scales = resolveScales(input.scales, input.processes);

  const candidates = generateCandidates(index, rows.filter((r) => r.plannable), needs, scoring, scales);
  const start = initialState(index);
  const evaluated: EvaluatedCandidate[] = candidates.map((c) => ({ ...c, feasibility: evaluateAction(index, c, start) }));
  const outcomes = selectActions(index, evaluated);
  const results = evaluated.map((c) => toResult(index, c, outcomes.get(c.candidateId)!, needs));

  const recommendations = results
    .filter((r) => r.decision.status === "selected")
    .sort((a, b) => (a.decision.status === "selected" && b.decision.status === "selected" ? a.decision.selectionOrder - b.decision.selectionOrder : 0));
  const rejected = results.filter((r) => r.decision.status === "rejected");
  const atFeasibility = rejected.filter((r) => r.decision.status === "rejected" && r.decision.stage === "feasibility").length;
  const limit = input.rules.actionLimit;

  return {
    period: input.period,
    provisional: true,
    config: {
      scoringConfigId: scoring.configId,
      effectiveDate: scoring.effectiveDate,
      normalizationMethod: scoring.normalizationMethod,
      weights: {
        skillGap: scoring.skillGapWeight,
        backupRisk: scoring.backupRiskWeight,
        criticality: scoring.criticalityWeight,
        operationalNeed: scoring.operationalNeedWeight,
      },
      scales,
      rules: input.rules,
    },
    summary: {
      openGaps: gapSummary.openGaps,
      plannableGaps: gapSummary.plannableGaps,
      candidates: results.length,
      feasible: results.filter((r) => r.feasible).length,
      selected: recommendations.length,
      rejectedAtFeasibility: atFeasibility,
      rejectedAtSelection: rejected.length - atFeasibility,
      actionLimit: limit.active ? limit.maxActions : null,
      limitReached: limit.active && recommendations.length >= limit.maxActions,
    },
    recommendations,
    rejected,
    processes: snapshots(index, needs),
    warnings: [...index.warnings, ...gapWarnings(gapSummary, input.rules), ...planningWarnings(index, candidates, needs)],
  };
}
