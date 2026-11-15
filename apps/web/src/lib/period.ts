// Planning periods are calendar months stored as "YYYY-MM".

/** "2026-12" -> "December 2026" */
export function formatPeriod(period: string): string {
  const [year, month] = period.split("-").map(Number);
  return new Date(year, month - 1, 1).toLocaleDateString("en-GB", { month: "long", year: "numeric" });
}

function toPeriod(date: Date): string {
  return `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, "0")}`;
}

/** The current month and the next `count - 1` months. */
export function upcomingPeriods(count = 4, from = new Date()): string[] {
  return Array.from({ length: count }, (_, i) => toPeriod(new Date(from.getFullYear(), from.getMonth() + i, 1)));
}

/** Next month: the month a monthly plan is normally prepared for. */
export function defaultPlanningPeriod(from = new Date()): string {
  return toPeriod(new Date(from.getFullYear(), from.getMonth() + 1, 1));
}

/** Today as "YYYY-MM-DD" in local time. */
export function todayIso(): string {
  const d = new Date();
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
}
