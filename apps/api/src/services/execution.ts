// Execution tracking of finalised plan actions and post-execution reassessment (FR-39, FR-40;
// docs/decisions.md X-01 to X-12). Nothing here runs automatically: a Supervisor starts tracking, records each
// status change and, after completion, records a reassessment through the shared assessment service. Completing an
// action never changes a competency level.
import { Prisma } from "@prisma/client";
import { HttpError } from "../lib/http-error.js";
import { prisma } from "../lib/prisma.js";
import { fromIsoDate, toIsoDate, todayIso } from "../lib/dates.js";
import { assertAssessmentDate, recordAssessment } from "./assessments.js";
import { actor, actorSelect } from "./monthly-plans.js";
import type {
  ActionType,
  ExecutionCounts,
  ExecutionEventRecord,
  ExecutionEventType,
  ExecutionItem,
  ExecutionPlanView,
  ExecutionRecordStatus,
  ReassessmentOutcome,
  ReassessmentResponse,
  SavedPlanStatus,
} from "./monthly-plan-types.js";

export const EXECUTION_STATUSES: ExecutionRecordStatus[] = ["scheduled", "in_progress", "completed", "not_completed"];
/** Plan item statuses that are executable once the plan is finalised (X-01). */
const EXECUTABLE_ITEM: string[] = ["approved", "modified"];
/** Allowed status changes (provisional, X-03). Re-opening is refused once a reassessment exists. */
const TRANSITIONS: Record<ExecutionRecordStatus, ExecutionRecordStatus[]> = {
  scheduled: ["in_progress", "completed", "not_completed"],
  in_progress: ["completed", "not_completed"],
  completed: ["in_progress"],
  not_completed: ["scheduled"],
};
/** Changes that need a reason: not completing, and re-opening a closed record (X-04). */
const NEEDS_REASON = (from: ExecutionRecordStatus, to: ExecutionRecordStatus) => to === "not_completed" || from === "completed" || from === "not_completed";
export const MIN_EXECUTION_REASON = 10;
const TX_OPTIONS = { maxWait: 10_000, timeout: 30_000 };

type Tx = Prisma.TransactionClient;

const STATUS_TEXT: Record<ExecutionRecordStatus, string> = {
  scheduled: "scheduled",
  in_progress: "in progress",
  completed: "completed",
  not_completed: "not completed",
};

// ---------------------------------------------------------------- views

const recordInclude = {
  createdBy: actorSelect,
  updatedBy: actorSelect,
  assessments: { include: { assessedBy: actorSelect } },
  _count: { select: { events: true } },
} as const;

const itemInclude = {
  candidateAction: { include: { employee: { select: { name: true } }, process: { select: { name: true } } } },
  effectiveTrainer: { select: { employeeId: true, name: true } },
  executionRecord: { include: recordInclude },
} as const;
type ItemRow = Prisma.MonthlyPlanItemGetPayload<{ include: typeof itemInclude }>;

const outcomeOf = (assessed: number, atPlan: number): ReassessmentOutcome => (assessed > atPlan ? "improved" : assessed < atPlan ? "declined" : "unchanged");

function allowedTransitions(status: ExecutionRecordStatus, reassessed: boolean): ExecutionRecordStatus[] {
  return TRANSITIONS[status].filter((to) => !(reassessed && status === "completed"));
}

/** Current competency levels of the given employee–process pairs, in one query. */
async function currentLevels(pairs: { employeeId: number; processId: number }[]) {
  if (!pairs.length) return new Map<string, number>();
  const rows = await prisma.competency.findMany({
    where: { OR: pairs.map((p) => ({ employeeId: p.employeeId, processId: p.processId })) },
    select: { employeeId: true, processId: true, currentLevel: true },
  });
  return new Map(rows.map((r) => [`${r.employeeId}:${r.processId}`, r.currentLevel]));
}

function toItem(row: ItemRow, levels: Map<string, number>): ExecutionItem {
  const c = row.candidateAction;
  const r = row.executionRecord;
  const levelAtPlan = c.currentLevel ?? 0;
  const assessment = r?.assessments[0] ?? null;
  const status = r?.executionStatus as ExecutionRecordStatus | undefined;
  return {
    planItemId: row.planItemId,
    selectionOrder: row.selectionOrder ?? 0,
    employeeId: c.employeeId,
    employeeName: c.employee.name,
    processId: c.processId,
    processName: c.process.name,
    actionType: row.effectiveActionType as ActionType,
    trainer: row.effectiveTrainer,
    recommendedActionType: c.actionType as ActionType,
    decision: row.status as "approved" | "modified",
    levelAtPlan,
    targetLevel: c.targetLevel ?? 0,
    currentLevel: levels.get(`${c.employeeId}:${c.processId}`) ?? 0,
    execution: r
      ? {
          executionRecordId: r.executionRecordId,
          status: status!,
          scheduledDate: r.scheduledDate ? toIsoDate(r.scheduledDate) : null,
          startedDate: r.startedDate ? toIsoDate(r.startedDate) : null,
          completedDate: r.completedAt ? toIsoDate(r.completedAt) : null,
          notes: r.notes,
          evidenceNote: r.evidenceNote,
          version: r.version,
          createdAt: r.createdAt.toISOString(),
          updatedAt: r.updatedAt.toISOString(),
          createdBy: actor(r.createdBy),
          updatedBy: actor(r.updatedBy),
          eventCount: r._count.events,
        }
      : null,
    reassessment: assessment
      ? {
          assessmentId: assessment.assessmentId,
          assessedLevel: assessment.assessedLevel,
          assessedDate: toIsoDate(assessment.assessedDate),
          remarks: assessment.remarks,
          assessedBy: actor(assessment.assessedBy),
          outcome: outcomeOf(assessment.assessedLevel, levelAtPlan),
        }
      : null,
    allowedTransitions: status ? allowedTransitions(status, !!assessment) : [],
    canReassess: status === "completed" && !assessment,
  };
}

export const emptyExecutionCounts = (): ExecutionCounts => ({ executable: 0, notTracked: 0, scheduled: 0, in_progress: 0, completed: 0, not_completed: 0, reassessed: 0 });

export function countExecution(items: ExecutionItem[]): ExecutionCounts {
  const counts = emptyExecutionCounts();
  for (const i of items) {
    counts.executable++;
    if (!i.execution) counts.notTracked++;
    else counts[i.execution.status]++;
    if (i.reassessment) counts.reassessed++;
  }
  return counts;
}

/** Executable items (approved or modified) of the period's finalised plan, with their execution and reassessment. */
export async function listExecution(period: string): Promise<ExecutionPlanView> {
  const plan = await prisma.monthlyPlan.findUnique({
    where: { activePeriod: period },
    select: { monthlyPlanId: true, status: true, finalizedAt: true },
  });
  const summary = plan ? { monthlyPlanId: plan.monthlyPlanId, status: plan.status as SavedPlanStatus, finalizedAt: plan.finalizedAt?.toISOString() ?? null } : null;
  if (!plan || plan.status !== "finalized") return { period, plan: summary, items: [], counts: emptyExecutionCounts() };
  const rows = await prisma.monthlyPlanItem.findMany({
    where: { monthlyPlanId: plan.monthlyPlanId, status: { in: EXECUTABLE_ITEM } },
    include: itemInclude,
    orderBy: [{ selectionOrder: "asc" }, { planItemId: "asc" }],
  });
  const levels = await currentLevels(rows.map((r) => r.candidateAction));
  const items = rows.map((r) => toItem(r, levels));
  return { period, plan: summary, items, counts: countExecution(items) };
}

async function itemView(planItemId: number): Promise<ExecutionItem> {
  const row = await prisma.monthlyPlanItem.findUniqueOrThrow({ where: { planItemId }, include: itemInclude });
  return toItem(row, await currentLevels([row.candidateAction]));
}

// ---------------------------------------------------------------- shared validation

function optionalDate(value: string | null | undefined, label: string): Date | null | undefined {
  if (value === undefined || value === null) return value;
  const d = fromIsoDate(value);
  if (Number.isNaN(d.getTime()) || toIsoDate(d) !== value) throw new HttpError(400, `Enter a valid ${label}.`);
  return d;
}

/** A start or completion date: real, not in the future. Defaults to today. */
function effectiveDate(value: string | undefined, label: string): string {
  const date = value ?? todayIso();
  assertAssessmentDate(date, label);
  return date;
}

async function lockRecord(tx: Tx, executionRecordId: number, expectedVersion: number) {
  const rows = await tx.$queryRaw<{ execution_record_id: number }[]>`
    SELECT execution_record_id FROM execution_record WHERE execution_record_id = ${executionRecordId} FOR UPDATE`;
  if (!rows.length) throw new HttpError(404, "Execution record not found.");
  const record = await tx.executionRecord.findUniqueOrThrow({
    where: { executionRecordId },
    include: { assessments: { select: { assessmentId: true } }, monthlyPlanItem: { include: { candidateAction: true, monthlyPlan: { select: { status: true } } } } },
  });
  if (record.version !== expectedVersion)
    throw new HttpError(409, "This execution record was changed by someone else after you loaded it. Reload and try again.");
  return record;
}

const isUniqueViolation = (e: unknown) => e instanceof Prisma.PrismaClientKnownRequestError && e.code === "P2002";

// ---------------------------------------------------------------- start tracking

export async function startTracking(input: { planItemId: number; scheduledDate?: string | null; remarks?: string }, userId: number): Promise<ExecutionItem> {
  const scheduled = optionalDate(input.scheduledDate, "planned date");
  try {
    await prisma.$transaction(async (tx) => {
      const locked = await tx.$queryRaw<{ plan_item_id: number }[]>`
        SELECT plan_item_id FROM monthly_plan_item WHERE plan_item_id = ${input.planItemId} FOR UPDATE`;
      if (!locked.length) throw new HttpError(404, "Plan item not found.");
      const item = await tx.monthlyPlanItem.findUniqueOrThrow({
        where: { planItemId: input.planItemId },
        include: { monthlyPlan: { select: { status: true } }, executionRecord: { select: { executionRecordId: true } } },
      });
      if (item.monthlyPlan.status !== "finalized") throw new HttpError(409, "Only actions of a finalised plan can be executed. Finalise the plan first.");
      if (!EXECUTABLE_ITEM.includes(item.status)) throw new HttpError(409, "Only approved or modified actions can be executed.");
      if (item.executionRecord) throw new HttpError(409, "Execution of this action is already being tracked.");
      const decision = await tx.supervisorDecision.findFirst({
        where: { candidateActionId: item.candidateActionId, decision: { in: ["approved", "modified"] } },
        orderBy: [{ decidedAt: "desc" }, { decisionId: "desc" }],
        select: { decisionId: true },
      });
      if (!decision) throw new HttpError(409, "No approving decision was found for this action.");
      const record = await tx.executionRecord.create({
        data: {
          decisionId: decision.decisionId,
          monthlyPlanItemId: item.planItemId,
          executionStatus: "scheduled",
          scheduledDate: scheduled ?? null,
          notes: input.remarks?.trim() || null,
          createdByUserId: userId,
          updatedByUserId: userId,
        },
      });
      await tx.executionEvent.create({
        data: {
          executionRecordId: record.executionRecordId,
          eventType: "created",
          fromStatus: null,
          toStatus: "scheduled",
          effectiveDate: scheduled ?? null,
          remarks: input.remarks?.trim() || null,
          recordedByUserId: userId,
        },
      });
    }, TX_OPTIONS);
  } catch (error) {
    if (isUniqueViolation(error)) throw new HttpError(409, "Execution of this action is already being tracked.");
    throw error;
  }
  return itemView(input.planItemId);
}

// ---------------------------------------------------------------- status changes

export interface StatusChange {
  status: ExecutionRecordStatus;
  effectiveDate?: string;
  remarks?: string;
  evidenceNote?: string;
  expectedVersion: number;
}

export async function changeStatus(executionRecordId: number, input: StatusChange, userId: number): Promise<ExecutionItem> {
  const planItemId = await prisma.$transaction(async (tx) => {
    const record = await lockRecord(tx, executionRecordId, input.expectedVersion);
    const from = record.executionStatus as ExecutionRecordStatus;
    const to = input.status;
    const reassessed = record.assessments.length > 0;
    if (from === to) throw new HttpError(409, `This action is already ${STATUS_TEXT[to]}.`);
    if (from === "completed" && reassessed) throw new HttpError(409, "This action has been reassessed; its completion can no longer be re-opened.");
    if (!TRANSITIONS[from].includes(to)) throw new HttpError(409, `An action that is ${STATUS_TEXT[from]} cannot be set to ${STATUS_TEXT[to]}.`);
    const remarks = input.remarks?.trim() || null;
    if (NEEDS_REASON(from, to) && (remarks ?? "").length < MIN_EXECUTION_REASON)
      throw new HttpError(400, `Give a reason of at least ${MIN_EXECUTION_REASON} characters.`);

    const data: Prisma.ExecutionRecordUncheckedUpdateInput = { executionStatus: to, updatedByUserId: userId, version: { increment: 1 } };
    let dated: string | null = null;
    if (to === "in_progress") {
      if (from === "scheduled") {
        dated = effectiveDate(input.effectiveDate, "start");
        data.startedDate = fromIsoDate(dated);
      }
      data.completedAt = null;
    } else if (to === "completed") {
      dated = effectiveDate(input.effectiveDate, "completion");
      const started = record.startedDate ? toIsoDate(record.startedDate) : null;
      if (started && dated < started) throw new HttpError(400, `The completion date cannot be before the start date (${started}).`);
      if (!started) data.startedDate = fromIsoDate(dated);
      data.completedAt = fromIsoDate(dated);
    } else if (to === "not_completed") {
      data.completedAt = null;
    }
    if (input.evidenceNote !== undefined) data.evidenceNote = input.evidenceNote.trim() || null;
    if (remarks) data.notes = remarks;

    await tx.executionRecord.update({ where: { executionRecordId }, data });
    await tx.executionEvent.create({
      data: {
        executionRecordId,
        eventType: "status_changed",
        fromStatus: from,
        toStatus: to,
        effectiveDate: dated ? fromIsoDate(dated) : null,
        remarks,
        recordedByUserId: userId,
      },
    });
    return record.monthlyPlanItemId;
  }, TX_OPTIONS);
  return itemView(planItemId);
}

// ---------------------------------------------------------------- detail updates

export interface DetailsChange {
  scheduledDate?: string | null;
  evidenceNote?: string | null;
  remarks?: string;
  expectedVersion: number;
}

export async function updateDetails(executionRecordId: number, input: DetailsChange, userId: number): Promise<ExecutionItem> {
  const scheduled = optionalDate(input.scheduledDate, "planned date");
  const planItemId = await prisma.$transaction(async (tx) => {
    const record = await lockRecord(tx, executionRecordId, input.expectedVersion);
    const status = record.executionStatus as ExecutionRecordStatus;
    if (input.scheduledDate !== undefined && status !== "scheduled") throw new HttpError(409, "The planned date can only change before the action starts.");
    const data: Prisma.ExecutionRecordUncheckedUpdateInput = { updatedByUserId: userId, version: { increment: 1 } };
    const changes: string[] = [];
    if (scheduled !== undefined) {
      data.scheduledDate = scheduled;
      changes.push(`planned date ${scheduled ? toIsoDate(scheduled) : "cleared"}`);
    }
    if (input.evidenceNote !== undefined) {
      data.evidenceNote = input.evidenceNote?.trim() || null;
      changes.push("evidence note updated");
    }
    const remarks = input.remarks?.trim() || null;
    if (remarks) data.notes = remarks;
    if (!changes.length && !remarks) throw new HttpError(400, "Nothing to update.");
    await tx.executionRecord.update({ where: { executionRecordId }, data });
    await tx.executionEvent.create({
      data: {
        executionRecordId,
        eventType: "details_updated",
        fromStatus: status,
        toStatus: status,
        effectiveDate: scheduled ?? null,
        remarks: [changes.join(", "), remarks].filter(Boolean).join(". ") || null,
        recordedByUserId: userId,
      },
    });
    return record.monthlyPlanItemId;
  }, TX_OPTIONS);
  return itemView(planItemId);
}

// ---------------------------------------------------------------- history

export async function listEvents(executionRecordId: number): Promise<ExecutionEventRecord[]> {
  const exists = await prisma.executionRecord.findUnique({ where: { executionRecordId }, select: { executionRecordId: true } });
  if (!exists) throw new HttpError(404, "Execution record not found.");
  const events = await prisma.executionEvent.findMany({
    where: { executionRecordId },
    include: { recordedBy: actorSelect },
    orderBy: [{ recordedAt: "asc" }, { executionEventId: "asc" }],
  });
  return events.map((e) => ({
    executionEventId: e.executionEventId,
    eventType: e.eventType as ExecutionEventType,
    fromStatus: e.fromStatus as ExecutionRecordStatus | null,
    toStatus: e.toStatus as ExecutionRecordStatus,
    effectiveDate: e.effectiveDate ? toIsoDate(e.effectiveDate) : null,
    remarks: e.remarks,
    recordedAt: e.recordedAt.toISOString(),
    recordedBy: actor(e.recordedBy),
  }));
}

// ---------------------------------------------------------------- reassessment

export interface ReassessmentInput {
  assessedLevel: number;
  assessedDate: string;
  remarks?: string;
  expectedVersion: number;
}

/**
 * Records the post-execution reassessment of a completed action (FR-40) for the record's own employee and process.
 * The new level is whatever the assessor recorded: it may rise, stay or fall.
 */
export async function reassess(executionRecordId: number, input: ReassessmentInput, userId: number): Promise<ReassessmentResponse> {
  assertAssessmentDate(input.assessedDate);
  const result = await prisma.$transaction(async (tx) => {
    const record = await lockRecord(tx, executionRecordId, input.expectedVersion);
    const { employeeId, processId } = record.monthlyPlanItem.candidateAction;
    const [employee, process] = await Promise.all([
      tx.employee.findUnique({ where: { employeeId }, select: { isActive: true } }),
      tx.process.findUnique({ where: { processId }, select: { isActive: true } }),
    ]);
    if (!employee?.isActive || !process?.isActive) throw new HttpError(409, "The employee or process is inactive, so it cannot be reassessed.");
    const recorded = await recordAssessment(
      tx,
      { employeeId, processId, assessedLevel: input.assessedLevel, assessedDate: input.assessedDate, executionRecordId, remarks: input.remarks },
      userId,
    );
    return { planItemId: record.monthlyPlanItemId, previousLevel: recorded.previousLevel, currentLevel: recorded.currentLevel };
  }, TX_OPTIONS);
  return { item: await itemView(result.planItemId), previousLevel: result.previousLevel, currentLevel: result.currentLevel };
}
