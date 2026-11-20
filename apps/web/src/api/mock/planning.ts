// PROVISIONAL MOCK PLANNER: a stand-in for packages/planner-engine so the
// planning screens can be built. It follows the FYP1 method (weighted
// priority score -> hard-constraint filter -> greedy selection) but is NOT the
// tested engine (AGENTS.md rule 16). Replace with the engine via the API.

import type {
  ActionConstraintCheck,
  ActionType,
  CandidateAction,
  DecisionOutcome,
  ExecutionRecord,
  ExecutionStatus,
  MonthlyPlan,
  MonthlyPlanItem,
  PlanningPeriod,
  SupervisorDecision,
} from "@job-planner/shared";
import { todayIso } from "@/lib/period";
import {
  assessments,
  availability,
  competencies,
  constraintRules,
  eligibility,
  employees,
  operationalNeeds,
  planningSettings,
  processes,
  scoringConfigurations,
  userDisplayNames,
} from "./data";

const LATENCY_MS = 300;
const respond = <T,>(value: T): Promise<T> =>
  new Promise((resolve) => setTimeout(() => resolve(structuredClone(value)), LATENCY_MS));
const fail = (message: string): Promise<never> =>
  new Promise((_, reject) => setTimeout(() => reject(new Error(message)), LATENCY_MS));
const nextId = <T,>(rows: T[], key: keyof T) => Math.max(0, ...rows.map((r) => Number(r[key]))) + 1;

// ---------------------------------------------------------------- stored rows (mock "tables")

const candidateActions: CandidateAction[] = [];
const constraintChecks: ActionConstraintCheck[] = [];
const monthlyPlans: MonthlyPlan[] = [];
const planItems: MonthlyPlanItem[] = [];
const decisions: SupervisorDecision[] = [];

/**
 * Score breakdown per candidate (NFR-2). TECH_STACK.md requires it, but the
 * ERD's CANDIDATE_ACTION has only priorityScore: open question to log.
 */
const breakdowns = new Map<number, ScoreBreakdown>();
/** Why a candidate was not selected (feasibility or greedy limits). */
const exclusionReasons = new Map<number, string>();
/** Modified items whose re-check failed: back to supervisor review (FR-36). */
/** Levels at generation time, so a later reassessment doesn't rewrite the plan. */
const levelsAtGeneration = new Map<number, { current: number; target: number }>();
const executionRecords: ExecutionRecord[] = [];
/** Constraint results exactly as evaluated at generation time (traceability). */
const checkResults = new Map<number, CheckView[]>();
const reviewFailures = new Map<number, { actionType: ActionType; notes: string; failed: string[] }>();

// ---------------------------------------------------------------- view types

export interface FactorScore {
  raw: number;
  normalised: number;
  weight: number;
  contribution: number;
}

export interface ScoreBreakdown {
  configId: number;
  normalizationMethod: string;
  gap: FactorScore;
  backupRisk: FactorScore;
  criticality: FactorScore;
  need: FactorScore;
}

export interface CheckView {
  constraintType: string;
  result: "pass" | "fail" | "not_evaluated";
  detail: string;
}

export interface CandidateView {
  actionId: number;
  employeeId: number;
  employeeName: string;
  processId: number;
  processName: string;
  currentLevel: number;
  targetLevel: number;
  actionType: ActionType;
  trainerName: string | null;
  priorityScore: number;
  breakdown: ScoreBreakdown;
  checks: CheckView[];
  isFeasible: boolean;
  exclusionReason: string | null;
}

export type ItemStatus = "pending" | "approved" | "modified" | "rejected" | "needs_review";

export interface PlanItemView {
  planItemId: number;
  rank: number;
  candidate: CandidateView;
  effectiveActionType: ActionType;
  modificationNotes: string | null;
  status: ItemStatus;
  decision: (SupervisorDecision & { decidedByName: string }) | null;
  /** Present when a modification failed its re-check (FR-36). */
  review: { actionType: ActionType; notes: string; failed: string[] } | null;
}

export interface PlanView {
  plan: MonthlyPlan;
  provisional: true;
  items: PlanItemView[];
  excluded: CandidateView[];
  capacity: number;
  perEmployeeLimit: number;
}

// ---------------------------------------------------------------- helpers

const rule = (type: string) => constraintRules.find((r) => r.constraintType === type);
const ruleOn = (type: string) => rule(type)?.isActive ?? false;
const ruleNumber = (type: string, fallback: number) => {
  const n = Number(rule(type)?.parameterValue);
  return Number.isFinite(n) ? n : fallback;
};
const availabilityOf = (employeeId: number, period: string) =>
  availability.find((a) => a.employeeId === employeeId && a.planningPeriod === period);
const isAvailable = (employeeId: number, period: string) =>
  (availabilityOf(employeeId, period)?.availabilityStatus ?? "available") === "available";
const levelOf = (employeeId: number, processId: number) =>
  competencies.find((c) => c.employeeId === employeeId && c.processId === processId)?.currentLevel ?? 0;
const userName = (userId: number) =>
  employees.find((e) => e.userId === userId)?.name ?? userDisplayNames[userId] ?? `User ${userId}`;
const nameOf = (employeeId: number) => employees.find((e) => e.employeeId === employeeId)?.name ?? "—";

function currentConfig() {
  const today = todayIso();
  return [...scoringConfigurations]
    .sort((a, b) => b.effectiveDate.localeCompare(a.effectiveDate) || b.configId - a.configId)
    .find((c) => c.effectiveDate <= today) ?? scoringConfigurations[0];
}

function coverageDeficits(period: string) {
  const threshold = planningSettings.qualifiedBackupLevel;
  const map = new Map<number, { deficit: number; availableQualified: number; min: number }>();
  for (const p of processes.filter((x) => x.isActive)) {
    const availableQualified = employees.filter(
      (e) => e.isActive && levelOf(e.employeeId, p.processId) >= threshold && isAvailable(e.employeeId, period),
    ).length;
    map.set(p.processId, {
      deficit: Math.max(0, p.minQualifiedOperators - availableQualified),
      availableQualified,
      min: p.minQualifiedOperators,
    });
  }
  return map;
}

function pickTrainer(employeeId: number, processId: number, period: string) {
  const minLevel = ruleNumber("trainer_availability", 4);
  const shift = availabilityOf(employeeId, period)?.shiftIdentifier;
  const options = employees
    .filter((e) => e.isActive && e.employeeId !== employeeId && isAvailable(e.employeeId, period))
    .filter((e) => levelOf(e.employeeId, processId) >= minLevel)
    .sort(
      (a, b) =>
        Number(availabilityOf(b.employeeId, period)?.shiftIdentifier === shift) -
          Number(availabilityOf(a.employeeId, period)?.shiftIdentifier === shift) ||
        levelOf(b.employeeId, processId) - levelOf(a.employeeId, processId) ||
        a.employeeId - b.employeeId,
    );
  return options[0] ?? null;
}

/** Hard-constraint checks for one action (FR-31, and FR-36 when re-checking a modification). */
function evaluate(
  employeeId: number,
  processId: number,
  actionType: ActionType,
  trainerId: number | null,
  period: string,
): CheckView[] {
  const checks: CheckView[] = [];
  const add = (type: string, ok: boolean | null, detail: string) => {
    if (!ruleOn(type)) return;
    checks.push({ constraintType: type, result: ok === null ? "not_evaluated" : ok ? "pass" : "fail", detail });
  };
  const current = levelOf(employeeId, processId);

  const prereq = ruleNumber("prerequisite_competency", 2);
  add(
    "prerequisite_competency",
    actionType === "training" || current >= prereq,
    actionType === "training" ? "Training has no prerequisite level." : `Job rotation needs level ${prereq}+; current ${current}.`,
  );

  const status = availabilityOf(employeeId, period)?.availabilityStatus ?? "available";
  add("employee_availability", status === "available", `Availability this month: ${status.replace("_", " ")}.`);

  const eligRecord = eligibility.find((x) => x.employeeId === employeeId && x.processId === processId);
  const certified = eligRecord?.eligibilityType === "certification" && eligRecord.status === "certified";
  const restricted = eligRecord?.eligibilityType === "process_restriction" && eligRecord.status === "active";
  const eligPass = !restricted && (actionType === "training" || certified);
  add(
    "safety_certification",
    eligPass,
    restricted
      ? "Process restriction is active for this employee."
      : actionType === "training"
        ? "Classroom/supervised training: no certificate needed."
        : certified
          ? "Holds the process certification."
          : "No safety/certification eligibility for this process.",
  );

  add(
    "trainer_availability",
    trainerId !== null,
    trainerId !== null ? `Trainer/mentor: ${nameOf(trainerId)}.` : `No available trainer at level ${ruleNumber("trainer_availability", 4)}+.`,
  );

  if (trainerId !== null) {
    const a = availabilityOf(employeeId, period)?.shiftIdentifier;
    const b = availabilityOf(trainerId, period)?.shiftIdentifier;
    add("shift_compatibility", !a || !b || a === b, `Trainee shift ${a ?? "?"}, trainer shift ${b ?? "?"}.`);
  } else {
    add("shift_compatibility", null, "No trainer to compare shifts with.");
  }

  if (actionType === "job_rotation") {
    // Rotating out must not drop a process the employee covers below its minimum.
    const threshold = planningSettings.qualifiedBackupLevel;
    const deficits = coverageDeficits(period);
    const hurt = processes.filter((p) => {
      if (p.processId === processId || !p.isActive) return false;
      const cov = deficits.get(p.processId);
      return levelOf(employeeId, p.processId) >= threshold && isAvailable(employeeId, period) && cov && cov.availableQualified <= cov.min;
    });
    add(
      "minimum_staffing",
      hurt.length === 0,
      hurt.length ? `Would leave ${hurt.map((p) => p.name).join(", ")} below its minimum.` : "Home processes keep their minimum.",
    );
  } else {
    add("minimum_staffing", true, "Training does not remove the employee from their process.");
  }
  return checks;
}

function normalise(values: number[], method: string, scaleMax: number) {
  if (method === "max_scale") return values.map((v) => (scaleMax ? Math.min(1, v / scaleMax) : 0));
  const min = Math.min(...values);
  const max = Math.max(...values);
  return values.map((v) => (max === min ? (max > 0 ? 1 : 0) : (v - min) / (max - min)));
}

const round = (n: number) => Math.round(n * 1000) / 1000;

// ---------------------------------------------------------------- generation (FR-29, FR-31 to FR-34)

/** POST /api/plans/:period/generate */
export function generatePlan(period: PlanningPeriod): Promise<PlanView> {
  const existing = monthlyPlans.find((p) => p.planningPeriod === period);
  if (existing) {
    const items = planItems.filter((i) => i.planId === existing.planId);
    if (items.some((i) => decisions.some((d) => d.planItemId === i.planItemId)))
      return fail("This plan already has supervisor decisions; it can't be regenerated.");
    removePlan(existing.planId);
  }

  const config = currentConfig();
  const deficits = coverageDeficits(period);
  const activeIds = new Set(employees.filter((e) => e.isActive).map((e) => e.employeeId));
  const raw = competencies
    .filter((c) => activeIds.has(c.employeeId) && processes.some((p) => p.processId === c.processId && p.isActive))
    .map((c) => ({ c, gap: Math.max(0, c.targetLevel - c.currentLevel) }))
    .filter((x) => x.gap > 0)
    .map(({ c, gap }) => {
      const p = processes.find((x) => x.processId === c.processId)!;
      const need = operationalNeeds.find((n) => n.processId === p.processId && n.planningPeriod === period)?.needLevel ?? 0;
      return { c, p, gap, risk: deficits.get(p.processId)?.deficit ?? 0, crit: p.criticalityRating, need };
    });
  if (raw.length === 0) return fail("No open skill gaps: nothing to plan.");

  const m = config.normalizationMethod;
  const nGap = normalise(raw.map((r) => r.gap), m, 4);
  const nRisk = normalise(raw.map((r) => r.risk), m, Math.max(1, ...processes.map((p) => p.minQualifiedOperators)));
  const nCrit = normalise(raw.map((r) => r.crit), m, 5);
  const nNeed = normalise(raw.map((r) => r.need), m, 5);

  const plan: MonthlyPlan = { planId: nextId(monthlyPlans, "planId"), planningPeriod: period, generatedDate: todayIso() };
  monthlyPlans.push(plan);

  const scored = raw.map((r, i) => {
    const factor = (rawValue: number, normalised: number, weight: number): FactorScore => ({
      raw: rawValue,
      normalised: round(normalised),
      weight,
      contribution: round(normalised * weight),
    });
    const breakdown: ScoreBreakdown = {
      configId: config.configId,
      normalizationMethod: m,
      gap: factor(r.gap, nGap[i], config.skillGapWeight),
      backupRisk: factor(r.risk, nRisk[i], config.backupRiskWeight),
      criticality: factor(r.crit, nCrit[i], config.criticalityWeight),
      need: factor(r.need, nNeed[i], config.operationalNeedWeight),
    };
    const score = round(
      breakdown.gap.contribution + breakdown.backupRisk.contribution + breakdown.criticality.contribution + breakdown.need.contribution,
    );
    return { ...r, breakdown, score };
  });

  // Tie-break: priority desc, gap desc, criticality desc, employee id asc (TECH_STACK.md §8).
  scored.sort((a, b) => b.score - a.score || b.gap - a.gap || b.crit - a.crit || a.c.employeeId - b.c.employeeId);

  const prereq = ruleNumber("prerequisite_competency", 2);
  const capacity = ruleOn("development_capacity") ? ruleNumber("development_capacity", 12) : Infinity;
  const perEmployee = ruleOn("action_count_limit") ? ruleNumber("action_count_limit", 1) : Infinity;
  const perEmployeeCount = new Map<number, number>();
  let rank = 0;

  for (const s of scored) {
    const actionType: ActionType = s.c.currentLevel >= prereq ? "job_rotation" : "training";
    const trainer = pickTrainer(s.c.employeeId, s.p.processId, period);
    const checks = evaluate(s.c.employeeId, s.p.processId, actionType, trainer?.employeeId ?? null, period);
    const isFeasible = checks.every((c) => c.result !== "fail");
    const action: CandidateAction = {
      actionId: nextId(candidateActions, "actionId"),
      competencyId: s.c.competencyId,
      configId: config.configId,
      trainerEmployeeId: trainer?.employeeId ?? null,
      actionType,
      priorityScore: s.score,
      planningPeriod: period,
      isFeasible,
    };
    candidateActions.push(action);
    breakdowns.set(action.actionId, s.breakdown);
    checkResults.set(action.actionId, checks);
    levelsAtGeneration.set(action.actionId, { current: s.c.currentLevel, target: s.c.targetLevel });
    for (const check of checks.filter((c) => c.result !== "not_evaluated")) {
      constraintChecks.push({
        checkId: nextId(constraintChecks, "checkId"),
        actionId: action.actionId,
        constraintId: rule(check.constraintType)!.constraintId,
        result: check.result as "pass" | "fail",
        checkedDate: todayIso(),
      });
    }

    // Greedy selection (FR-33): highest feasible first, within limits.
    if (!isFeasible) {
      exclusionReasons.set(action.actionId, `Failed: ${checks.filter((c) => c.result === "fail").map((c) => label(c.constraintType)).join(", ")}`);
      continue;
    }
    if (rank >= capacity) {
      exclusionReasons.set(action.actionId, `Monthly capacity of ${capacity} actions reached`);
      continue;
    }
    if ((perEmployeeCount.get(s.c.employeeId) ?? 0) >= perEmployee) {
      exclusionReasons.set(action.actionId, `Limit of ${perEmployee} action(s) per employee per month`);
      continue;
    }
    perEmployeeCount.set(s.c.employeeId, (perEmployeeCount.get(s.c.employeeId) ?? 0) + 1);
    rank += 1;
    planItems.push({
      planItemId: nextId(planItems, "planItemId"),
      planId: plan.planId,
      actionId: action.actionId,
      effectiveActionType: actionType,
      modificationNotes: null,
    });
  }
  return getPlan(period) as Promise<PlanView>;
}

function removePlan(planId: number) {
  const items = planItems.filter((i) => i.planId === planId);
  const plan = monthlyPlans.find((p) => p.planId === planId)!;
  const actionIds = new Set(candidateActions.filter((a) => a.planningPeriod === plan.planningPeriod).map((a) => a.actionId));
  for (const i of items) planItems.splice(planItems.indexOf(i), 1);
  for (const id of actionIds) {
    breakdowns.delete(id);
    checkResults.delete(id);
    levelsAtGeneration.delete(id);
    exclusionReasons.delete(id);
  }
  for (let k = constraintChecks.length - 1; k >= 0; k--) if (actionIds.has(constraintChecks[k].actionId)) constraintChecks.splice(k, 1);
  for (let k = candidateActions.length - 1; k >= 0; k--) if (actionIds.has(candidateActions[k].actionId)) candidateActions.splice(k, 1);
  monthlyPlans.splice(monthlyPlans.indexOf(plan), 1);
}

const ruleLabels: Record<string, string> = {
  prerequisite_competency: "prerequisite competency",
  employee_availability: "availability",
  minimum_staffing: "minimum staffing",
  shift_compatibility: "shift compatibility",
  trainer_availability: "trainer availability",
  safety_certification: "safety/certification",
};
const label = (type: string) => ruleLabels[type] ?? type;

// ---------------------------------------------------------------- reads (FR-44)

function candidateView(action: CandidateAction): CandidateView {
  const c = competencies.find((x) => x.competencyId === action.competencyId)!;
  const p = processes.find((x) => x.processId === c.processId)!;
  return {
    actionId: action.actionId,
    employeeId: c.employeeId,
    employeeName: nameOf(c.employeeId),
    processId: p.processId,
    processName: p.name,
    currentLevel: levelsAtGeneration.get(action.actionId)?.current ?? c.currentLevel,
    targetLevel: levelsAtGeneration.get(action.actionId)?.target ?? c.targetLevel,
    actionType: action.actionType,
    trainerName: action.trainerEmployeeId ? nameOf(action.trainerEmployeeId) : null,
    priorityScore: action.priorityScore,
    breakdown: breakdowns.get(action.actionId)!,
    checks: checkResults.get(action.actionId) ?? [],
    isFeasible: action.isFeasible,
    exclusionReason: exclusionReasons.get(action.actionId) ?? null,
  };
}

/** GET /api/plans/:period: null when no plan has been generated yet. */
export function getPlan(period: PlanningPeriod): Promise<PlanView | null> {
  const plan = monthlyPlans.find((p) => p.planningPeriod === period);
  if (!plan) return respond(null);
  const actions = candidateActions.filter((a) => a.planningPeriod === period);
  const items = planItems
    .filter((i) => i.planId === plan.planId)
    .map((item, index): PlanItemView => {
      const action = actions.find((a) => a.actionId === item.actionId)!;
      const decision = decisions.find((d) => d.planItemId === item.planItemId) ?? null;
      const review = reviewFailures.get(item.planItemId) ?? null;
      return {
        planItemId: item.planItemId,
        rank: index + 1,
        candidate: candidateView(action),
        effectiveActionType: item.effectiveActionType,
        modificationNotes: item.modificationNotes,
        status: review ? "needs_review" : decision ? decision.outcome : "pending",
        decision: decision && { ...decision, decidedByName: userName(decision.decidedByUserId) },
        review,
      };
    });
  const selected = new Set(items.map((i) => i.candidate.actionId));
  return respond({
    plan,
    provisional: true,
    items,
    excluded: actions.filter((a) => !selected.has(a.actionId)).map((a) => candidateView(a)),
    capacity: ruleOn("development_capacity") ? ruleNumber("development_capacity", 12) : 0,
    perEmployeeLimit: ruleOn("action_count_limit") ? ruleNumber("action_count_limit", 1) : 0,
  });
}

// ---------------------------------------------------------------- supervisor decisions (FR-35 to FR-38)

export interface DecisionInput {
  planItemId: number;
  outcome: DecisionOutcome;
  notes?: string;
  /** For "modified": the new effective action type. */
  actionType?: ActionType;
}

/**
 * PUT /api/plan-items/:id/decision. One decision per item (ERD: planItemId UNIQUE);
 * changing your mind updates it. A modification never touches the original
 * candidate action (FR-37) and is re-checked first (FR-36).
 */
export function decide(input: DecisionInput, userId: number): Promise<{ status: ItemStatus; failed: string[] }> {
  const item = planItems.find((i) => i.planItemId === input.planItemId);
  if (!item) return fail("Plan item not found.");
  if (executionRecords.some((r) => r.planItemId === input.planItemId))
    return fail("Execution has already been recorded for this action; the decision is final.");
  const action = candidateActions.find((a) => a.actionId === item.actionId)!;
  const notes = input.notes?.trim() || null;

  if (input.outcome === "rejected" && !notes) return fail("Give a reason for rejecting.");
  if (input.outcome === "modified") {
    if (!input.actionType) return fail("Choose the modified action.");
    if (!notes) return fail("Explain the modification.");
    const c = competencies.find((x) => x.competencyId === action.competencyId)!;
    const checks = evaluate(c.employeeId, c.processId, input.actionType, action.trainerEmployeeId, action.planningPeriod);
    const failed = checks.filter((x) => x.result === "fail").map((x) => label(x.constraintType));
    if (failed.length) {
      // FR-36: back to supervisor review; nothing is recorded as decided.
      reviewFailures.set(item.planItemId, { actionType: input.actionType, notes, failed });
      const existing = decisions.findIndex((d) => d.planItemId === item.planItemId);
      if (existing >= 0) decisions.splice(existing, 1);
      return respond({ status: "needs_review" as ItemStatus, failed });
    }
    item.effectiveActionType = input.actionType;
    item.modificationNotes = notes;
  } else {
    // Approving or rejecting keeps/returns the original action as effective.
    item.effectiveActionType = action.actionType;
    item.modificationNotes = null;
  }
  reviewFailures.delete(item.planItemId);

  const row: SupervisorDecision = {
    decisionId: decisions.find((d) => d.planItemId === item.planItemId)?.decisionId ?? nextId(decisions, "decisionId"),
    planItemId: item.planItemId,
    decidedByUserId: userId,
    outcome: input.outcome,
    notes,
    decisionDate: todayIso(),
  };
  const existing = decisions.findIndex((d) => d.planItemId === item.planItemId);
  if (existing >= 0) decisions[existing] = row;
  else decisions.push(row);
  return respond({ status: input.outcome as ItemStatus, failed: [] });
}

/** DELETE /api/plan-items/:id/decision: undo, back to pending. */
export function clearDecision(planItemId: number): Promise<void> {
  const item = planItems.find((i) => i.planItemId === planItemId);
  if (!item) return fail("Plan item not found.");
  if (executionRecords.some((r) => r.planItemId === planItemId))
    return fail("Execution has already been recorded for this action; the decision can't be undone.");
  const action = candidateActions.find((a) => a.actionId === item.actionId)!;
  const index = decisions.findIndex((d) => d.planItemId === planItemId);
  if (index >= 0) decisions.splice(index, 1);
  reviewFailures.delete(planItemId);
  item.effectiveActionType = action.actionType;
  item.modificationNotes = null;
  return respond(undefined);
}

// ---------------------------------------------------------------- execution & reassessment (FR-39, FR-40)

export interface ExecutionItemView {
  planItemId: number;
  rank: number;
  employeeId: number;
  employeeName: string;
  processId: number;
  processName: string;
  effectiveActionType: ActionType;
  outcome: "approved" | "modified";
  trainerName: string | null;
  levelAtPlan: number;
  targetLevel: number;
  currentLevel: number;
  execution: ExecutionRecord | null;
  reassessment: { assessedLevel: number; assessedDate: string } | null;
}

/** GET /api/execution?period=YYYY-MM: approved or revalidated (modified) actions only (FR-39). */
export function getExecution(period: PlanningPeriod): Promise<{ hasPlan: boolean; pendingDecisions: number; items: ExecutionItemView[] }> {
  const plan = monthlyPlans.find((p) => p.planningPeriod === period);
  if (!plan) return respond({ hasPlan: false, pendingDecisions: 0, items: [] });
  const all = planItems.filter((i) => i.planId === plan.planId);
  const items: ExecutionItemView[] = [];
  let pendingDecisions = 0;
  all.forEach((item, index) => {
    const decision = decisions.find((d) => d.planItemId === item.planItemId);
    if (!decision || reviewFailures.has(item.planItemId)) pendingDecisions += 1;
    if (!decision || decision.outcome === "rejected") return;
    const action = candidateActions.find((a) => a.actionId === item.actionId)!;
    const c = competencies.find((x) => x.competencyId === action.competencyId)!;
    const execution = executionRecords.find((r) => r.planItemId === item.planItemId) ?? null;
    const reassess = execution
      ? assessments
          .filter((a) => a.executionRecordId === execution.executionRecordId)
          .sort((a, b) => b.assessmentId - a.assessmentId)[0]
      : undefined;
    const snapshot = levelsAtGeneration.get(action.actionId);
    items.push({
      planItemId: item.planItemId,
      rank: index + 1,
      employeeId: c.employeeId,
      employeeName: nameOf(c.employeeId),
      processId: c.processId,
      processName: processes.find((p) => p.processId === c.processId)?.name ?? "—",
      effectiveActionType: item.effectiveActionType,
      outcome: decision.outcome,
      trainerName: action.trainerEmployeeId ? nameOf(action.trainerEmployeeId) : null,
      levelAtPlan: snapshot?.current ?? c.currentLevel,
      targetLevel: c.targetLevel,
      currentLevel: c.currentLevel,
      execution,
      reassessment: reassess ? { assessedLevel: reassess.assessedLevel, assessedDate: reassess.assessedDate } : null,
    });
  });
  return respond({ hasPlan: true, pendingDecisions, items });
}

/** PUT /api/plan-items/:id/execution (Supervisor), FR-39 */
export function setExecutionStatus(planItemId: number, executionStatus: ExecutionStatus): Promise<ExecutionRecord> {
  const decision = decisions.find((d) => d.planItemId === planItemId);
  if (!decision || decision.outcome === "rejected")
    return fail("Only approved or revalidated actions can be executed.");
  let record = executionRecords.find((r) => r.planItemId === planItemId);
  if (record && assessments.some((a) => a.executionRecordId === record!.executionRecordId))
    return fail("This action has been reassessed; its execution status is final.");
  const executionDate = executionStatus === "completed" || executionStatus === "not_completed" ? todayIso() : null;
  if (!record) {
    record = { executionRecordId: nextId(executionRecords, "executionRecordId"), planItemId, executionStatus, executionDate };
    executionRecords.push(record);
  } else {
    record.executionStatus = executionStatus;
    record.executionDate = executionDate;
  }
  return respond(record);
}

// ---------------------------------------------------------------- progress over time (FR-45)
// No progress table exists (ERD): everything is derived from the assessment
// history, monthly plans and execution records.

export interface ProgressMonth {
  period: string;
  /** Average current level over all active employee–process pairs at month end. */
  avgLevel: number;
  /** Sum of max(0, target − level) at month end, using today's targets. */
  totalGap: number;
  /** Qualified operators (level >= threshold) per process at month end. */
  qualified: Record<number, number>;
  assessments: number;
  improvements: number;
  actionsCompleted: number;
}

/** GET /api/progress?from=YYYY-MM */
export function getProgress(from = "2026-06"): Promise<{
  threshold: number;
  processes: { processId: number; name: string; minQualifiedOperators: number }[];
  months: ProgressMonth[];
}> {
  const threshold = planningSettings.qualifiedBackupLevel;
  const activeProcesses = processes.filter((p) => p.isActive);
  const pairs = competencies.filter(
    (c) => employees.some((e) => e.employeeId === c.employeeId && e.isActive) && activeProcesses.some((p) => p.processId === c.processId),
  );
  const end = todayIso().slice(0, 7);
  const months: string[] = [];
  for (let [y, m] = from.split("-").map(Number); `${y}-${String(m).padStart(2, "0")}` <= end; m === 12 ? ((m = 1), y++) : m++)
    months.push(`${y}-${String(m).padStart(2, "0")}`);

  const ordered = [...assessments].sort((a, b) => a.assessedDate.localeCompare(b.assessedDate) || a.assessmentId - b.assessmentId);
  const levelAt = (competencyId: number, monthEnd: string) => {
    let level = 0;
    for (const a of ordered) if (a.competencyId === competencyId && a.assessedDate <= monthEnd) level = a.assessedLevel;
    return level;
  };

  const result = months.map((period): ProgressMonth => {
    const monthEnd = `${period}-31`;
    const levels = pairs.map((c) => ({ c, level: levelAt(c.competencyId, monthEnd) }));
    const qualified: Record<number, number> = {};
    for (const p of activeProcesses)
      qualified[p.processId] = levels.filter((x) => x.c.processId === p.processId && x.level >= threshold).length;
    const inMonth = ordered.filter((a) => a.assessedDate.startsWith(period));
    const improvements = inMonth.filter((a) => {
      const before = ordered.filter((b) => b.competencyId === a.competencyId && b.assessedDate < a.assessedDate);
      return before.length > 0 && a.assessedLevel > before[before.length - 1].assessedLevel;
    }).length;
    return {
      period,
      avgLevel: Math.round((levels.reduce((s, x) => s + x.level, 0) / Math.max(1, levels.length)) * 100) / 100,
      totalGap: levels.reduce((s, x) => s + Math.max(0, x.c.targetLevel - x.level), 0),
      qualified,
      assessments: inMonth.length,
      improvements,
      actionsCompleted: executionRecords.filter((r) => r.executionStatus === "completed" && r.executionDate?.startsWith(period)).length,
    };
  });

  return respond({
    threshold,
    processes: activeProcesses.map((p) => ({ processId: p.processId, name: p.name, minQualifiedOperators: p.minQualifiedOperators })),
    months: result,
  });
}

// ---------------------------------------------------------------- my development actions (FR-15)

export interface MyAction {
  planItemId: number;
  period: string;
  processName: string;
  actionType: ActionType;
  outcome: "approved" | "modified";
  trainerName: string | null;
  levelAtPlan: number;
  targetLevel: number;
  executionStatus: ExecutionStatus | null;
  executionDate: string | null;
  reassessedLevel: number | null;
}

/**
 * GET /api/me/actions: the employee's OWN actions, and only once approved or
 * revalidated by the supervisor (FR-15, FR-17). Pending, rejected or
 * under-review recommendations are never shown to the employee.
 */
export function getMyActions(employeeId: number | null): Promise<MyAction[]> {
  if (employeeId === null) return fail("Your account is not linked to an employee record.");
  const out: MyAction[] = [];
  for (const plan of [...monthlyPlans].sort((a, b) => b.planningPeriod.localeCompare(a.planningPeriod))) {
    for (const item of planItems.filter((i) => i.planId === plan.planId)) {
      const decision = decisions.find((d) => d.planItemId === item.planItemId);
      if (!decision || decision.outcome === "rejected" || reviewFailures.has(item.planItemId)) continue;
      const action = candidateActions.find((a) => a.actionId === item.actionId)!;
      const c = competencies.find((x) => x.competencyId === action.competencyId)!;
      if (c.employeeId !== employeeId) continue;
      const execution = executionRecords.find((r) => r.planItemId === item.planItemId) ?? null;
      const reassess = execution
        ? assessments.filter((a) => a.executionRecordId === execution.executionRecordId).sort((a, b) => b.assessmentId - a.assessmentId)[0]
        : undefined;
      out.push({
        planItemId: item.planItemId,
        period: plan.planningPeriod,
        processName: processes.find((p) => p.processId === c.processId)?.name ?? "—",
        actionType: item.effectiveActionType,
        outcome: decision.outcome,
        trainerName: action.trainerEmployeeId ? nameOf(action.trainerEmployeeId) : null,
        levelAtPlan: levelsAtGeneration.get(action.actionId)?.current ?? c.currentLevel,
        targetLevel: c.targetLevel,
        executionStatus: execution?.executionStatus ?? null,
        executionDate: execution?.executionDate ?? null,
        reassessedLevel: reassess?.assessedLevel ?? null,
      });
    }
  }
  return respond(out);
}
