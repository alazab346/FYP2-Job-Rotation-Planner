// Saved monthly plans and the Supervisor decision workflow (FR-34 to FR-38; docs/decisions.md W-01 to W-12).
// The planning engine stays the only source of scoring and constraint logic: drafts store its output, and every
// approval or modification is revalidated with revalidateActions against the current inputs.
import { Prisma } from "@prisma/client";
import {
  revalidateActions,
  runPlanningPreview,
  type CandidateResult,
  type PlannedAction,
  type RevalidationResult,
  type RuleId,
} from "@job-planner/planner-engine";
import type {
  ActionType,
  DecisionCommand,
  DecisionResponse,
  PlanActorRef,
  PlanDecisionKind,
  PlanDecisionRecord,
  PlanItemCounts,
  PlanItemStatus,
  PlanRevalidation,
  SavedCandidate,
  SavedPlanDetail,
  SavedPlanItem,
  SavedPlanList,
  SavedPlanStatus,
  SavedPlanSummary,
} from "./monthly-plan-types.js";
import { HttpError } from "../lib/http-error.js";
import { prisma } from "../lib/prisma.js";
import { displayNameFrom } from "../lib/session.js";
import { assertConfigured, runEngine } from "./engine-errors.js";
import { preparePlanning, prepareRevalidation } from "./planning-input.js";

export const PLAN_STATUSES: SavedPlanStatus[] = ["draft", "in_review", "finalized", "superseded"];
export const ITEM_STATUSES: PlanItemStatus[] = ["pending", "approved", "modified", "rejected", "needs_review"];
/** Items whose effective action is accepted and therefore occupies capacity in the plan. */
const ACCEPTED: PlanItemStatus[] = ["approved", "modified"];
const OPEN_PLAN: SavedPlanStatus[] = ["draft", "in_review"];
/** Minimum length of a rejection or modification reason (W-07). */
export const MIN_REASON_LENGTH = 10;
const TX_OPTIONS = { maxWait: 10_000, timeout: 60_000 };

const STATUS_TEXT: Record<SavedPlanStatus, string> = {
  draft: "a draft",
  in_review: "under review",
  finalized: "finalised",
  superseded: "superseded",
};

/** What a candidate row stores in `evidence` (the engine's output at generation time). */
interface CandidateEvidence {
  score: SavedCandidate["score"];
  checks: SavedCandidate["checks"];
  explanation: string[];
  selection: SavedCandidate["selection"];
}

type Tx = Prisma.TransactionClient;
type RuleRow = { constraintId: number; constraintType: string; parameterValue: string | null; isActive: boolean };

// ---------------------------------------------------------------- shared helpers

export const actorSelect = { select: { userId: true, fullName: true, loginIdentifier: true, employee: { select: { name: true } } } } as const;
export type ActorRow = { userId: number; fullName: string | null; loginIdentifier: string; employee: { name: string } | null } | null;
export const actor = (u: ActorRow): PlanActorRef | null =>
  u ? { userId: u.userId, name: u.fullName ?? u.employee?.name ?? displayNameFrom(u.loginIdentifier) } : null;

const personSelect = { select: { employeeId: true, name: true } } as const;
const candidateInclude = { employee: { select: { name: true } }, process: { select: { name: true } }, trainer: personSelect } as const;
type CandidateRow = Prisma.CandidateActionGetPayload<{ include: typeof candidateInclude }>;

const toJson = (value: unknown) => value as Prisma.InputJsonValue;

function toCandidate(row: CandidateRow): SavedCandidate {
  const evidence = row.evidence as unknown as CandidateEvidence;
  return {
    candidateActionId: row.candidateActionId,
    employeeId: row.employeeId,
    employeeName: row.employee.name,
    processId: row.processId,
    processName: row.process.name,
    actionType: row.actionType as ActionType,
    trainer: row.trainer,
    currentLevel: row.currentLevel ?? 0,
    targetLevel: row.targetLevel ?? 0,
    priorityRank: row.priorityRank ?? 0,
    priorityScore: row.priorityScore,
    feasible: row.isFeasible,
    score: evidence.score,
    checks: evidence.checks,
    explanation: evidence.explanation,
    selection: evidence.selection,
  };
}

const revalidationJson = (r: RevalidationResult): PlanRevalidation => ({ feasible: r.feasible, reasons: r.reasons, checks: r.checks });

/** CONSTRAINT_RULE rows behind one engine rule, for ACTION_CONSTRAINT_CHECK traceability. */
function ruleRowsFor(rows: RuleRow[], ruleId: RuleId, processId: number): number[] {
  const active = rows.filter((r) => r.isActive).sort((a, b) => a.constraintId - b.constraintId);
  const first = (type: string) => active.filter((r) => r.constraintType === type).slice(0, 1).map((r) => r.constraintId);
  switch (ruleId) {
    case "H1":
      return [
        ...first("process_restriction"),
        ...active.filter((r) => r.constraintType === "safety_certification" && Number(r.parameterValue) === processId).map((r) => r.constraintId),
      ];
    case "H2":
      return first("prerequisite_level");
    case "H3":
      return first("availability");
    case "H4":
      return first("minimum_coverage");
    case "H5":
      return first("shift_compatibility");
    case "H6":
      return [...first("mentor_level"), ...first("mentor_capacity")];
    case "H7":
      return first("action_count_limit");
  }
}

function selectionOf(c: CandidateResult): SavedCandidate["selection"] {
  const d = c.decision;
  return d.status === "selected"
    ? { status: "selected", selectionOrder: d.selectionOrder }
    : { status: "rejected", stage: d.stage, code: d.code, reasons: d.reasons };
}

/** Takes the plan row lock that serialises every change to one plan (W-10). */
async function lockPlan(tx: Tx, monthlyPlanId: number) {
  const rows = await tx.$queryRaw<{ status: SavedPlanStatus; version: number; planning_period: string }[]>`
    SELECT status, version, planning_period FROM monthly_plan WHERE monthly_plan_id = ${monthlyPlanId} FOR UPDATE`;
  if (!rows.length) throw new HttpError(404, "Monthly plan not found.");
  return { status: rows[0].status, version: rows[0].version, period: rows[0].planning_period };
}

const isUniqueViolation = (e: unknown) => e instanceof Prisma.PrismaClientKnownRequestError && e.code === "P2002";

// ---------------------------------------------------------------- generate and save a draft (FR-34)

/**
 * Runs the engine for the period and saves the result as a draft: every candidate with its evidence and H1–H7
 * results, and the selected ones as plan items awaiting decision. An existing draft is replaced (superseded,
 * kept for audit) only when `replaceDraft` is true; a plan under review or finalised is never replaced.
 */
export async function generateDraft(period: string, userId: number, replaceDraft: boolean): Promise<number> {
  const prepared = await preparePlanning(period);
  assertConfigured(prepared.issues);
  const preview = runEngine(() => runPlanningPreview(prepared.input));
  const ruleRows = await prisma.constraintRule.findMany({ select: { constraintId: true, constraintType: true, parameterValue: true, isActive: true } });
  const candidates = [...preview.recommendations, ...preview.rejected].sort((a, b) => a.priorityRank - b.priorityRank);

  try {
    return await prisma.$transaction(async (tx) => {
      // Serialises generation per period; the unique active_period index is the database-level guarantee.
      await tx.$queryRaw`SELECT 1 FROM (SELECT pg_advisory_xact_lock(hashtext(${`monthly_plan:${period}`}))) AS locked`;
      const existing = await tx.monthlyPlan.findUnique({ where: { activePeriod: period } });
      if (existing) {
        if (existing.status !== "draft")
          throw new HttpError(409, `The ${period} plan is ${STATUS_TEXT[existing.status as SavedPlanStatus]} and can't be regenerated.`);
        if (!replaceDraft) throw new HttpError(409, `A draft plan for ${period} already exists. Regenerate it to replace the draft.`);
        const decided = await tx.supervisorDecision.count({ where: { candidateAction: { monthlyPlanId: existing.monthlyPlanId } } });
        if (decided) throw new HttpError(409, `The ${period} draft already has supervisor decisions and can't be regenerated.`);
        await tx.monthlyPlan.update({
          where: { monthlyPlanId: existing.monthlyPlanId },
          data: { status: "superseded", activePeriod: null, version: { increment: 1 } },
        });
      }

      const plan = await tx.monthlyPlan.create({
        data: { planningPeriod: period, configId: preview.config.scoringConfigId, status: "draft", generatedByUserId: userId, activePeriod: period },
      });
      const created = await tx.candidateAction.createManyAndReturn({
        data: candidates.map((c) => ({
          monthlyPlanId: plan.monthlyPlanId,
          employeeId: c.employeeId,
          processId: c.processId,
          trainerEmployeeId: c.trainer?.employeeId ?? null,
          actionType: c.actionType,
          planningPeriod: period,
          priorityScore: c.priorityScore,
          gapComponent: c.score.skillGap.contribution,
          backupRiskComponent: c.score.backupRisk.contribution,
          criticalityComponent: c.score.criticality.contribution,
          needComponent: c.score.operationalNeed.contribution,
          isFeasible: c.feasible,
          priorityRank: c.priorityRank,
          currentLevel: c.currentLevel,
          targetLevel: c.targetLevel,
          evidence: toJson({ score: c.score, checks: c.checks, explanation: c.explanation, selection: selectionOf(c) } satisfies CandidateEvidence),
        })),
        select: { candidateActionId: true, priorityRank: true },
      });
      const idByRank = new Map(created.map((r) => [r.priorityRank!, r.candidateActionId]));

      await tx.actionConstraintCheck.createMany({
        data: candidates.flatMap((c) =>
          c.checks
            .filter((check) => check.result === "pass" || check.result === "fail")
            .flatMap((check) =>
              ruleRowsFor(ruleRows, check.ruleId, c.processId).map((constraintId) => ({
                candidateActionId: idByRank.get(c.priorityRank)!,
                constraintId,
                checkResult: check.result === "pass",
                details: `${check.ruleId}: ${check.reason}`,
              })),
            ),
        ),
      });
      await tx.monthlyPlanItem.createMany({
        data: preview.recommendations.map((c) => ({
          monthlyPlanId: plan.monthlyPlanId,
          candidateActionId: idByRank.get(c.priorityRank)!,
          effectiveActionType: c.actionType,
          effectiveTrainerEmployeeId: c.trainer?.employeeId ?? null,
          status: "pending",
          selectionOrder: c.decision.status === "selected" ? c.decision.selectionOrder : null,
        })),
      });
      return plan.monthlyPlanId;
    }, TX_OPTIONS);
  } catch (error) {
    if (isUniqueViolation(error)) throw new HttpError(409, `Another plan for ${period} was saved at the same time. Reload and try again.`);
    throw error;
  }
}

// ---------------------------------------------------------------- reads (FR-44)

const emptyCounts = (): PlanItemCounts => ({ total: 0, pending: 0, approved: 0, modified: 0, rejected: 0, needs_review: 0 });

type PlanRow = Prisma.MonthlyPlanGetPayload<{ include: { generatedBy: typeof actorSelect; finalizedBy: typeof actorSelect } }>;

function toSummary(plan: PlanRow, counts: PlanItemCounts): SavedPlanSummary {
  return {
    monthlyPlanId: plan.monthlyPlanId,
    planningPeriod: plan.planningPeriod,
    status: plan.status as SavedPlanStatus,
    version: plan.version,
    scoringConfigId: plan.configId,
    generatedAt: plan.generatedAt.toISOString(),
    generatedBy: actor(plan.generatedBy),
    finalizedAt: plan.finalizedAt?.toISOString() ?? null,
    finalizedBy: actor(plan.finalizedBy),
    counts,
  };
}

export async function listPlans(filter: { period?: string; status?: SavedPlanStatus; limit: number; offset: number }): Promise<SavedPlanList> {
  const where: Prisma.MonthlyPlanWhereInput = { planningPeriod: filter.period, status: filter.status };
  const [total, plans] = await Promise.all([
    prisma.monthlyPlan.count({ where }),
    prisma.monthlyPlan.findMany({
      where,
      include: { generatedBy: actorSelect, finalizedBy: actorSelect },
      orderBy: [{ planningPeriod: "desc" }, { generatedAt: "desc" }, { monthlyPlanId: "desc" }],
      take: filter.limit,
      skip: filter.offset,
    }),
  ]);
  const grouped = plans.length
    ? await prisma.monthlyPlanItem.groupBy({
        by: ["monthlyPlanId", "status"],
        where: { monthlyPlanId: { in: plans.map((p) => p.monthlyPlanId) } },
        _count: { _all: true },
      })
    : [];
  const counts = new Map<number, PlanItemCounts>();
  for (const g of grouped) {
    const c = counts.get(g.monthlyPlanId) ?? emptyCounts();
    c[g.status as PlanItemStatus] = g._count._all;
    c.total += g._count._all;
    counts.set(g.monthlyPlanId, c);
  }
  return { total, items: plans.map((p) => toSummary(p, counts.get(p.monthlyPlanId) ?? emptyCounts())) };
}

const decisionInclude = { decidedBy: actorSelect, modifiedTrainer: personSelect } as const;
type DecisionRow = Prisma.SupervisorDecisionGetPayload<{ include: typeof decisionInclude }>;

function toDecision(d: DecisionRow, planItemId: number): PlanDecisionRecord {
  return {
    decisionId: d.decisionId,
    planItemId,
    decision: d.decision as PlanDecisionKind,
    actionType: (d.modifiedActionType as ActionType | null) ?? null,
    trainer: d.modifiedTrainer,
    justification: d.justification,
    decidedAt: d.decidedAt.toISOString(),
    decidedBy: actor(d.decidedBy),
    revalidation: (d.revalidation as unknown as PlanRevalidation | null) ?? null,
  };
}

const itemInclude = { effectiveTrainer: personSelect, candidateAction: { include: candidateInclude } } as const;
type ItemRow = Prisma.MonthlyPlanItemGetPayload<{ include: typeof itemInclude }>;
const itemOrder: Prisma.MonthlyPlanItemOrderByWithRelationInput[] = [{ selectionOrder: "asc" }, { planItemId: "asc" }];

async function toItems(items: ItemRow[]): Promise<SavedPlanItem[]> {
  const itemByCandidate = new Map(items.map((i) => [i.candidateActionId, i.planItemId]));
  const decisions = items.length
    ? await prisma.supervisorDecision.findMany({
        where: { candidateActionId: { in: [...itemByCandidate.keys()] } },
        include: decisionInclude,
        orderBy: [{ decidedAt: "asc" }, { decisionId: "asc" }],
      })
    : [];
  const byCandidate = new Map<number, DecisionRow[]>();
  for (const d of decisions) byCandidate.set(d.candidateActionId, [...(byCandidate.get(d.candidateActionId) ?? []), d]);
  return items.map((i) => {
    const history = byCandidate.get(i.candidateActionId) ?? [];
    const latest = history.at(-1);
    return {
      planItemId: i.planItemId,
      selectionOrder: i.selectionOrder ?? 0,
      status: i.status as PlanItemStatus,
      version: i.version,
      effectiveActionType: i.effectiveActionType as ActionType,
      effectiveTrainer: i.effectiveTrainer,
      modificationNotes: i.modificationNotes,
      candidate: toCandidate(i.candidateAction),
      latestDecision: latest ? toDecision(latest, i.planItemId) : null,
      decisionCount: history.length,
    };
  });
}

export async function getPlanDetail(monthlyPlanId: number): Promise<SavedPlanDetail> {
  const [plan, notSelected] = await Promise.all([
    prisma.monthlyPlan.findUnique({
      where: { monthlyPlanId },
      include: { generatedBy: actorSelect, finalizedBy: actorSelect, items: { include: itemInclude, orderBy: itemOrder } },
    }),
    prisma.candidateAction.findMany({
      where: { monthlyPlanId, monthlyPlanItems: { none: {} } },
      include: candidateInclude,
      orderBy: [{ priorityRank: "asc" }, { candidateActionId: "asc" }],
    }),
  ]);
  if (!plan) throw new HttpError(404, "Monthly plan not found.");
  const items = await toItems(plan.items);
  const counts = emptyCounts();
  for (const i of items) {
    counts[i.status]++;
    counts.total++;
  }
  return { ...toSummary(plan, counts), items, notSelected: notSelected.map(toCandidate) };
}

async function getItem(planItemId: number): Promise<SavedPlanItem> {
  const item = await prisma.monthlyPlanItem.findUniqueOrThrow({ where: { planItemId }, include: itemInclude });
  return (await toItems([item]))[0];
}

/** Decision history of a plan, or of one item, oldest first (FR-38). */
export async function decisionHistory(monthlyPlanId: number, planItemId?: number): Promise<PlanDecisionRecord[]> {
  const plan = await prisma.monthlyPlan.findUnique({ where: { monthlyPlanId }, select: { monthlyPlanId: true } });
  if (!plan) throw new HttpError(404, "Monthly plan not found.");
  const items = await prisma.monthlyPlanItem.findMany({
    where: { monthlyPlanId, ...(planItemId ? { planItemId } : {}) },
    select: { planItemId: true, candidateActionId: true },
  });
  if (planItemId && !items.length) throw new HttpError(404, "Plan item not found.");
  const itemByCandidate = new Map(items.map((i) => [i.candidateActionId, i.planItemId]));
  const decisions = await prisma.supervisorDecision.findMany({
    where: { candidateActionId: { in: [...itemByCandidate.keys()] } },
    include: decisionInclude,
    orderBy: [{ decidedAt: "asc" }, { decisionId: "asc" }],
  });
  return decisions.map((d) => toDecision(d, itemByCandidate.get(d.candidateActionId)!));
}

// ---------------------------------------------------------------- decisions (FR-35 to FR-38)

export interface DecisionInput {
  decision: DecisionCommand;
  reason?: string;
  actionType?: ActionType;
  trainerEmployeeId?: number | null;
  expectedVersion: number;
}

/** Accepted items in selection order, as the engine should replay them before the item being decided. */
async function acceptedActions(tx: Tx, monthlyPlanId: number, exceptItemId?: number): Promise<(PlannedAction & { planItemId: number })[]> {
  const rows = await tx.monthlyPlanItem.findMany({
    where: { monthlyPlanId, status: { in: ACCEPTED }, ...(exceptItemId ? { planItemId: { not: exceptItemId } } : {}) },
    include: { candidateAction: { select: { employeeId: true, processId: true } } },
    orderBy: itemOrder,
  });
  return rows.map((r) => ({
    key: String(r.planItemId),
    planItemId: r.planItemId,
    employeeId: r.candidateAction.employeeId,
    processId: r.candidateAction.processId,
    actionType: r.effectiveActionType as ActionType,
    trainerId: r.effectiveTrainerEmployeeId,
  }));
}

async function currentInputs(period: string) {
  const prepared = await prepareRevalidation(period);
  assertConfigured(prepared.issues);
  return prepared.input;
}

/**
 * Records one Supervisor decision on a plan item. Approvals and modifications are revalidated (H1–H7) against
 * current inputs and every other accepted item in the plan; a failure returns the item to review (FR-36) and is
 * itself recorded. Every call appends to the decision history; nothing is overwritten.
 */
export async function decideItem(monthlyPlanId: number, planItemId: number, input: DecisionInput, userId: number): Promise<DecisionResponse> {
  const result = await prisma.$transaction(async (tx) => {
    const plan = await lockPlan(tx, monthlyPlanId);
    const item = await tx.monthlyPlanItem.findUnique({ where: { planItemId }, include: { candidateAction: true } });
    if (!item || item.monthlyPlanId !== monthlyPlanId) throw new HttpError(404, "Plan item not found.");
    if (!OPEN_PLAN.includes(plan.status)) throw new HttpError(409, `This plan is ${STATUS_TEXT[plan.status]}; its decisions can no longer change.`);
    if (item.version !== input.expectedVersion)
      throw new HttpError(409, "This action was changed by someone else after you loaded it. Reload the plan and review it again.");

    const candidate = item.candidateAction;
    const original = { actionType: candidate.actionType as ActionType, trainerId: candidate.trainerEmployeeId };
    const status = item.status as PlanItemStatus;
    const reason = input.reason?.trim() || null;

    let target: { actionType: ActionType; trainerId: number | null | undefined } | null = null;
    if (input.decision === "approve") {
      if (status === "approved") throw new HttpError(409, "This action is already approved.");
      target = { ...original };
    } else if (input.decision === "modify") {
      const actionType = input.actionType!;
      const trainerId = actionType === "job_rotation" ? null : input.trainerEmployeeId;
      const sameAsOriginal =
        actionType === original.actionType && (actionType === "job_rotation" || trainerId === undefined || trainerId === original.trainerId);
      if (sameAsOriginal) throw new HttpError(400, "That is the original recommendation. Approve it instead of modifying it.");
      if (status === "modified" && actionType === item.effectiveActionType && (trainerId === undefined || trainerId === item.effectiveTrainerEmployeeId))
        throw new HttpError(409, "This modification is already recorded.");
      target = { actionType, trainerId };
    } else if (status === "rejected") {
      throw new HttpError(409, "This action is already rejected.");
    }

    let outcome: PlanDecisionKind;
    let revalidation: RevalidationResult | null = null;
    let itemData: Prisma.MonthlyPlanItemUpdateInput;
    if (!target) {
      outcome = "rejected";
      itemData = {
        status: "rejected",
        effectiveActionType: original.actionType,
        effectiveTrainer: original.trainerId ? { connect: { employeeId: original.trainerId } } : { disconnect: true },
        modificationNotes: null,
      };
    } else {
      const inputs = await currentInputs(plan.period);
      const planned: PlannedAction[] = [
        ...(await acceptedActions(tx, monthlyPlanId, planItemId)),
        {
          key: "target",
          employeeId: candidate.employeeId,
          processId: candidate.processId,
          actionType: target.actionType,
          ...(target.trainerId === undefined ? {} : { trainerId: target.trainerId }),
        },
      ];
      revalidation = runEngine(() => revalidateActions(inputs, planned)).at(-1)!;
      if (revalidation.feasible) {
        outcome = input.decision === "approve" ? "approved" : "modified";
        itemData = {
          status: outcome,
          effectiveActionType: target.actionType,
          effectiveTrainer: revalidation.trainerId ? { connect: { employeeId: revalidation.trainerId } } : { disconnect: true },
          modificationNotes: outcome === "modified" ? reason : null,
        };
      } else {
        outcome = "returned_for_review";
        itemData = { status: "needs_review" };
      }
    }

    await tx.monthlyPlanItem.update({ where: { planItemId }, data: { ...itemData, version: { increment: 1 } } });
    const requestedTrainer = revalidation?.trainerId ?? (target?.trainerId || null);
    await tx.supervisorDecision.create({
      data: {
        candidateActionId: candidate.candidateActionId,
        decidedByUserId: userId,
        decision: outcome,
        modifiedActionType: target?.actionType ?? null,
        modifiedTrainerEmployeeId: target ? requestedTrainer : null,
        justification: reason,
        revalidation: revalidation ? toJson(revalidationJson(revalidation)) : Prisma.DbNull,
      },
    });
    const updatedPlan = await tx.monthlyPlan.update({
      where: { monthlyPlanId },
      data: { status: plan.status === "draft" ? "in_review" : plan.status, version: { increment: 1 } },
      select: { status: true, version: true },
    });
    return { outcome, planStatus: updatedPlan.status as SavedPlanStatus, planVersion: updatedPlan.version };
  }, TX_OPTIONS);
  return { ...result, item: await getItem(planItemId) };
}

// ---------------------------------------------------------------- finalise (plan ready for execution)

/**
 * Closes the plan for execution (Phase 3). Every item must be decided, and the accepted actions must still pass
 * H1–H7 together against current inputs; otherwise nothing changes and the conflicting actions are named.
 */
export async function finalizePlan(monthlyPlanId: number, expectedVersion: number, userId: number): Promise<SavedPlanDetail> {
  await prisma.$transaction(async (tx) => {
    const plan = await lockPlan(tx, monthlyPlanId);
    if (plan.status === "finalized") throw new HttpError(409, "This plan is already finalised.");
    if (plan.status === "superseded") throw new HttpError(409, "This plan was superseded by a newer draft and can't be finalised.");
    if (plan.status === "draft") throw new HttpError(409, "Record a decision on every recommended action before finalising the plan.");
    if (plan.version !== expectedVersion) throw new HttpError(409, "The plan changed after you loaded it. Reload it and check the decisions again.");

    const open = await tx.monthlyPlanItem.count({ where: { monthlyPlanId, status: { in: ["pending", "needs_review"] } } });
    if (open) throw new HttpError(409, `${open} recommended action(s) still need a decision (pending or returned for review).`);

    const accepted = await acceptedActions(tx, monthlyPlanId);
    if (accepted.length) {
      const inputs = await currentInputs(plan.period);
      const failures = runEngine(() => revalidateActions(inputs, accepted)).filter((r) => !r.feasible);
      if (failures.length) {
        const labels = await tx.monthlyPlanItem.findMany({
          where: { planItemId: { in: failures.map((f) => Number(f.key)) } },
          select: { planItemId: true, selectionOrder: true, candidateAction: { select: { employee: { select: { name: true } }, process: { select: { name: true } } } } },
        });
        const label = new Map(labels.map((l) => [String(l.planItemId), `#${l.selectionOrder} ${l.candidateAction.employee.name} · ${l.candidateAction.process.name}`]));
        throw new HttpError(
          409,
          `The plan can't be finalised: ${failures.length} accepted action(s) no longer pass the hard constraints with the current data. ` +
            failures.map((f) => `${label.get(f.key)}: ${f.reasons.join(" ")}`).join(" | ") +
            " Review these actions again.",
        );
      }
    }
    await tx.monthlyPlan.update({
      where: { monthlyPlanId },
      data: { status: "finalized", finalizedAt: new Date(), finalizedByUserId: userId, version: { increment: 1 } },
    });
  }, TX_OPTIONS);
  return getPlanDetail(monthlyPlanId);
}
