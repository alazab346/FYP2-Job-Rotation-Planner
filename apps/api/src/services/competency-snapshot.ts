// Historical competency levels "as of" a date, reconstructed from the assessment history (read-only).
// A competency's level on a date is its newest assessment dated on or before that date (ties: highest id), which is
// the same rule that sets the current level. Targets, restrictions and eligibility are not stored historically, so
// the snapshot reports today's targets and says so; nothing is written.
import { HttpError } from "../lib/http-error.js";
import { prisma } from "../lib/prisma.js";
import { toIsoDate, todayIso } from "../lib/dates.js";
import { isCalendarDate } from "../lib/validation.js";

export interface SnapshotRow {
  competencyId: number;
  employeeId: number;
  processId: number;
  /** Level on the as-of date; null when no assessment on or before that date exists. */
  level: number | null;
  /** Date of the assessment that set that level. */
  assessedDate: string | null;
  /** Today's target (targets are not stored historically). */
  targetLevel: number;
}

export interface CompetencySnapshot {
  asOf: string;
  items: SnapshotRow[];
  limitations: string[];
}

/** The earliest as-of date accepted (the same lower bound as planning periods). */
export const MIN_AS_OF = "2000-01-01";

export function validateAsOf(value: unknown): string {
  if (!isCalendarDate(value)) throw new HttpError(400, "Use a real as-of date in YYYY-MM-DD format.");
  if (value < MIN_AS_OF) throw new HttpError(400, `The as-of date cannot be before ${MIN_AS_OF}.`);
  if (value > todayIso()) throw new HttpError(400, "The as-of date cannot be in the future; use the current matrix for today's levels.");
  return value;
}

export async function competencySnapshot(
  asOfInput: string,
  filter: { employeeId?: number; processId?: number; departmentId?: number },
): Promise<CompetencySnapshot> {
  const asOf = validateAsOf(asOfInput);
  const where = {
    employeeId: filter.employeeId,
    processId: filter.processId,
    employee: filter.departmentId ? { departmentId: filter.departmentId } : undefined,
  };
  const [competencies, assessments] = await Promise.all([
    prisma.competency.findMany({
      where,
      select: { competencyId: true, employeeId: true, processId: true, targetLevel: true },
      orderBy: [{ employeeId: "asc" }, { processId: "asc" }],
    }),
    // One newest-on-or-before row per competency (Prisma applies `distinct` after the ordering).
    prisma.competencyAssessment.findMany({
      where: { assessedDate: { lte: new Date(`${asOf}T00:00:00Z`) }, competency: where },
      orderBy: [{ assessedDate: "desc" }, { assessmentId: "desc" }],
      distinct: ["competencyId"],
      select: { competencyId: true, assessedLevel: true, assessedDate: true },
    }),
  ]);
  const latest = new Map(assessments.map((a) => [a.competencyId, a]));
  return {
    asOf,
    items: competencies.map((c) => {
      const a = latest.get(c.competencyId);
      return {
        competencyId: c.competencyId,
        employeeId: c.employeeId,
        processId: c.processId,
        level: a ? a.assessedLevel : null,
        assessedDate: a ? toIsoDate(a.assessedDate) : null,
        targetLevel: c.targetLevel,
      };
    }),
    limitations: [
      "Levels are the newest recorded assessment on or before the selected date.",
      "Targets are today's values: they are not stored historically.",
      "Restrictions, certifications and process eligibility are not reconstructed for past dates.",
    ],
  };
}
