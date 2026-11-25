// "As of date" view of competency levels. The server reconstructs each level from the assessment history; these pure
// helpers validate the date from the URL and combine a snapshot with the current competency rows. Targets are today's
// values (they are not stored historically), so views built from a snapshot must say so.
import { isValidIsoDate } from "./period";

export interface SnapshotRow {
  competencyId: number;
  employeeId: number;
  processId: number;
  /** Level on the as-of date; null when nothing had been assessed yet. */
  level: number | null;
  assessedDate: string | null;
  targetLevel: number;
}

export interface CompetencySnapshotView {
  asOf: string;
  items: SnapshotRow[];
  limitations: string[];
}

export const MIN_AS_OF = "2000-01-01";

/** Reads ?asOf= : a real date from 2000-01-01 up to the business date. Anything else is rejected, never replaced. */
export function parseAsOf(raw: string | null, today: string): { asOf: string | null; rejected: string | null } {
  if (raw === null || raw === "") return { asOf: null, rejected: null };
  return isValidIsoDate(raw) && raw >= MIN_AS_OF && raw <= today ? { asOf: raw, rejected: null } : { asOf: null, rejected: raw };
}

/**
 * Current rows with the level they had on the as-of date. Pairs with no assessment on or before that date are left out
 * and counted, never shown with today's level.
 */
export function applySnapshot<T extends { competencyId: number; currentLevel: number }>(
  current: T[],
  snapshot: SnapshotRow[],
): { rows: (T & { assessedDate: string })[]; unassessed: number } {
  const byId = new Map(snapshot.map((s) => [s.competencyId, s]));
  const rows: (T & { assessedDate: string })[] = [];
  let unassessed = 0;
  for (const c of current) {
    const s = byId.get(c.competencyId);
    if (!s || s.level === null || s.assessedDate === null) unassessed++;
    else rows.push({ ...c, currentLevel: s.level, assessedDate: s.assessedDate });
  }
  return { rows, unassessed };
}

/** Mock-mode equivalent of the server rule: newest assessment on or before the date (ties: highest id). */
export function snapshotFromAssessments(
  competencies: { competencyId: number; employeeId: number; processId: number; targetLevel: number }[],
  assessments: { assessmentId: number; competencyId: number; assessedLevel: number; assessedDate: string }[],
  asOf: string,
): CompetencySnapshotView {
  const latest = new Map<number, (typeof assessments)[number]>();
  for (const a of assessments) {
    if (a.assessedDate > asOf) continue;
    const seen = latest.get(a.competencyId);
    if (!seen || a.assessedDate > seen.assessedDate || (a.assessedDate === seen.assessedDate && a.assessmentId > seen.assessmentId)) latest.set(a.competencyId, a);
  }
  return {
    asOf,
    items: competencies.map((c) => {
      const a = latest.get(c.competencyId);
      return { competencyId: c.competencyId, employeeId: c.employeeId, processId: c.processId, level: a ? a.assessedLevel : null, assessedDate: a ? a.assessedDate : null, targetLevel: c.targetLevel };
    }),
    limitations: [
      "Levels are the newest recorded assessment on or before the selected date.",
      "Targets are today's values: they are not stored historically.",
      "Restrictions, certifications and process eligibility are not reconstructed for past dates.",
    ],
  };
}
