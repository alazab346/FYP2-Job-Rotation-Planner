// Recording competency assessments (FR-16, FR-40; ENGINEERING_RULES.md rules 7 and 15). The single place where a
// competency's current level changes. Used by POST /api/assessments and by execution reassessment.
//
// - Levels are 0-4 and the newest assessment (by date, then id) decides the current level, so a back-dated
//   ordinary assessment only adds history.
// - An assessment linked to an execution record is a reassessment (X-07): the execution must be completed,
//   belong to the same employee and process, not be reassessed already, and the reassessment must be dated on
//   or after the completion date and must be the newest assessment of that competency. Completing an action
//   never changes a level by itself.
import { Prisma } from "@prisma/client";
import { HttpError } from "../lib/http-error.js";
import { isDemonstrationMode } from "../lib/business-date.js";
import { fromIsoDate, toIsoDate, todayIso } from "../lib/dates.js";

type Tx = Prisma.TransactionClient;

export interface AssessmentInput {
  employeeId: number;
  processId: number;
  assessedLevel: number;
  /** "YYYY-MM-DD", already validated as a real date that is not in the future. */
  assessedDate: string;
  executionRecordId?: number | null;
  remarks?: string | null;
}

export interface RecordedAssessment {
  assessmentId: number;
  competencyId: number;
  assessedByUserId: number;
  executionRecordId: number | null;
  assessedLevel: number;
  assessedDate: string;
  remarks: string | null;
  previousLevel: number;
  currentLevel: number;
}

/**
 * A real calendar date ("YYYY-MM-DD", no roll-over such as 02-30) that is not after the business date: today, or the
 * demonstration reference date when one is configured (lib/business-date.ts).
 */
export function assertAssessmentDate(value: string, label = "assessment") {
  const d = fromIsoDate(value);
  if (Number.isNaN(d.getTime()) || toIsoDate(d) !== value) throw new HttpError(400, "Enter a valid date.");
  const today = todayIso();
  if (value > today)
    throw new HttpError(400, isDemonstrationMode() ? `The ${label} date cannot be after the demonstration date (${today}).` : `The ${label} date cannot be in the future.`);
}

/** Checks the execution link of a reassessment, with the execution record row locked. */
async function checkExecutionLink(tx: Tx, executionRecordId: number, input: AssessmentInput) {
  const locked = await tx.$queryRaw<{ execution_record_id: number }[]>`
    SELECT execution_record_id FROM execution_record WHERE execution_record_id = ${executionRecordId} FOR UPDATE`;
  if (!locked.length) throw new HttpError(404, "Execution record not found.");
  const record = await tx.executionRecord.findUniqueOrThrow({
    where: { executionRecordId },
    include: { monthlyPlanItem: { include: { candidateAction: { select: { employeeId: true, processId: true } } } }, assessments: { select: { assessmentId: true } } },
  });
  const target = record.monthlyPlanItem.candidateAction;
  if (target.employeeId !== input.employeeId || target.processId !== input.processId)
    throw new HttpError(409, "This execution record belongs to a different employee or process.");
  if (record.executionStatus !== "completed") throw new HttpError(409, "Only a completed action can be reassessed.");
  if (record.assessments.length) throw new HttpError(409, "This action has already been reassessed.");
  if (record.completedAt && input.assessedDate < toIsoDate(record.completedAt))
    throw new HttpError(409, `The reassessment date cannot be before the completion date (${toIsoDate(record.completedAt)}).`);
  return record;
}

/**
 * Records one assessment inside the caller's transaction and returns the resulting current level. The competency
 * row is locked so concurrent assessments cannot race.
 */
export async function recordAssessment(tx: Tx, input: AssessmentInput, assessedByUserId: number): Promise<RecordedAssessment> {
  const linked = input.executionRecordId ? await checkExecutionLink(tx, input.executionRecordId, input) : null;

  const competency = await tx.competency.upsert({
    where: { employeeId_processId: { employeeId: input.employeeId, processId: input.processId } },
    update: {},
    create: { employeeId: input.employeeId, processId: input.processId, currentLevel: 0, targetLevel: 0 },
  });
  await tx.$queryRaw`SELECT competency_id FROM competency WHERE competency_id = ${competency.competencyId} FOR UPDATE`;
  const previousLevel = (await tx.competency.findUniqueOrThrow({ where: { competencyId: competency.competencyId }, select: { currentLevel: true } })).currentLevel;

  if (linked) {
    const newest = await tx.competencyAssessment.findFirst({
      where: { competencyId: competency.competencyId },
      orderBy: [{ assessedDate: "desc" }, { assessmentId: "desc" }],
      select: { assessedDate: true },
    });
    if (newest && input.assessedDate < toIsoDate(newest.assessedDate))
      throw new HttpError(
        409,
        `A newer assessment is already recorded (${toIsoDate(newest.assessedDate)}). A reassessment must be the latest assessment, so date it on or after that day.`,
      );
  }

  let assessment;
  try {
    assessment = await tx.competencyAssessment.create({
      data: {
        competencyId: competency.competencyId,
        assessedByUserId,
        executionRecordId: input.executionRecordId ?? null,
        assessedLevel: input.assessedLevel,
        assessedDate: fromIsoDate(input.assessedDate),
        remarks: input.remarks?.trim() || null,
      },
    });
  } catch (error) {
    if (error instanceof Prisma.PrismaClientKnownRequestError && error.code === "P2002") throw new HttpError(409, "This action has already been reassessed.");
    throw error;
  }
  // The newest assessment decides the current level; a back-dated ordinary entry only adds history.
  const latest = await tx.competencyAssessment.findFirstOrThrow({
    where: { competencyId: competency.competencyId },
    orderBy: [{ assessedDate: "desc" }, { assessmentId: "desc" }],
    select: { assessedLevel: true },
  });
  await tx.competency.update({ where: { competencyId: competency.competencyId }, data: { currentLevel: latest.assessedLevel } });

  if (linked) {
    // Same transaction: the execution history records the reassessment and the record's version moves on.
    await tx.executionRecord.update({
      where: { executionRecordId: linked.executionRecordId },
      data: { version: { increment: 1 }, updatedByUserId: assessedByUserId },
    });
    await tx.executionEvent.create({
      data: {
        executionRecordId: linked.executionRecordId,
        eventType: "reassessed",
        fromStatus: "completed",
        toStatus: "completed",
        effectiveDate: fromIsoDate(input.assessedDate),
        remarks: `Reassessed at level ${input.assessedLevel} (was ${previousLevel}).${input.remarks?.trim() ? ` ${input.remarks.trim()}` : ""}`,
        recordedByUserId: assessedByUserId,
      },
    });
  }

  return {
    assessmentId: assessment.assessmentId,
    competencyId: assessment.competencyId,
    assessedByUserId: assessment.assessedByUserId,
    executionRecordId: assessment.executionRecordId,
    assessedLevel: assessment.assessedLevel,
    assessedDate: toIsoDate(assessment.assessedDate),
    remarks: assessment.remarks,
    previousLevel,
    currentLevel: latest.assessedLevel,
  };
}
