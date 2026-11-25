// Planning periods are calendar months stored as "YYYY-MM".
//
// The business date is today's date unless the server runs in local demonstration mode (APP_REFERENCE_DATE,
// docs/decisions.md X-15). The server tells the browser through GET /api/planning-settings and the app sets it once
// before the first page renders (BusinessDateGate); the browser never decides it. It drives month defaults and date
// limits only.

let referenceDate: string | null = null;

/** Sets (or, with null, clears) the demonstration business date reported by the server. */
export function setReferenceDate(value: string | null): void {
  referenceDate = value && /^\d{4}-\d{2}-\d{2}$/.test(value) ? value : null;
}

/** The business date as a local Date at midnight. */
export function businessNow(): Date {
  if (!referenceDate) return new Date();
  const [y, m, d] = referenceDate.split("-").map(Number);
  return new Date(y, m - 1, d);
}

/** "2026-12" -> "December 2026" */
export function formatPeriod(period: string): string {
  const [year, month] = period.split("-").map(Number);
  return new Date(year, month - 1, 1).toLocaleDateString("en-GB", { month: "long", year: "numeric" });
}

function toPeriod(date: Date): string {
  return `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, "0")}`;
}

/** The business month and the next `count - 1` months. */
export function upcomingPeriods(count = 4, from = businessNow()): string[] {
  return Array.from({ length: count }, (_, i) => toPeriod(new Date(from.getFullYear(), from.getMonth() + i, 1)));
}

/** Next month after the business date: the month a monthly plan is normally prepared for. */
export function defaultPlanningPeriod(from = businessNow()): string {
  return toPeriod(new Date(from.getFullYear(), from.getMonth() + 1, 1));
}

function toIsoDate(d: Date): string {
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
}

/** The business date as "YYYY-MM-DD" (today, or the demonstration date). */
export function todayIso(): string {
  return toIsoDate(businessNow());
}

/** The real calendar date in this browser, regardless of demonstration mode (for the demonstration notice only). */
export function realTodayIso(): string {
  return toIsoDate(new Date());
}

// ---------------------------------------------------------------- period arithmetic and validation

/** Planning periods are accepted from January 2000 to December 2100 (the API enforces the same bounds). */
export const MIN_PERIOD = "2000-01";
export const MAX_PERIOD = "2100-12";

const PERIOD_RE = /^(\d{4})-(0[1-9]|1[0-2])$/;

/** True for a real "YYYY-MM" month inside the supported bounds. */
export function isValidPeriod(value: unknown): value is string {
  return typeof value === "string" && PERIOD_RE.test(value) && value >= MIN_PERIOD && value <= MAX_PERIOD;
}

/** "2027-02" -> { year: 2027, month: 2 } */
export function splitPeriod(period: string): { year: number; month: number } {
  const [year, month] = period.split("-").map(Number);
  return { year, month };
}

export function joinPeriod(year: number, month: number): string {
  return `${String(year).padStart(4, "0")}-${String(month).padStart(2, "0")}`;
}

/** Moves a period by whole months, across year boundaries ("2026-12" + 1 = "2027-01"). Not clamped. */
export function shiftPeriod(period: string, months: number): string {
  const { year, month } = splitPeriod(period);
  const index = year * 12 + (month - 1) + months;
  return joinPeriod(Math.floor(index / 12), (((index % 12) + 12) % 12) + 1);
}

/** Keeps a period inside the supported bounds. */
export function clampPeriod(period: string): string {
  return period < MIN_PERIOD ? MIN_PERIOD : period > MAX_PERIOD ? MAX_PERIOD : period;
}

/** The business month ("YYYY-MM"): this month, or the demonstration month. */
export function currentPeriod(from = businessNow()): string {
  return toPeriod(from);
}

/** A real calendar date in "YYYY-MM-DD" form (rejects 2027-02-30 and 2027-2-5). */
export function isValidIsoDate(value: unknown): value is string {
  if (typeof value !== "string" || !/^\d{4}-\d{2}-\d{2}$/.test(value)) return false;
  const d = new Date(`${value}T00:00:00Z`);
  return !Number.isNaN(d.getTime()) && d.toISOString().slice(0, 10) === value;
}

/** Adds whole days to a "YYYY-MM-DD" date without clock or daylight-saving effects. */
export function addDays(date: string, days: number): string {
  const d = new Date(`${date}T00:00:00Z`);
  d.setUTCDate(d.getUTCDate() + days);
  return d.toISOString().slice(0, 10);
}

/** Last calendar day of a month, leap years included ("2028-02" -> "2028-02-29"). */
export function lastDayOfPeriod(period: string): string {
  const { year, month } = splitPeriod(period);
  return new Date(Date.UTC(year, month, 0)).toISOString().slice(0, 10);
}

/** Why a date is not acceptable, or null when it is (a real calendar date within the limits). */
export function dateProblem(value: string, limits: { min?: string; max?: string } = {}): string | null {
  if (value === "") return null;
  if (!isValidIsoDate(value)) return "Enter a real date.";
  if (limits.max && value > limits.max) return limits.max === todayIso() ? "The date cannot be in the future." : `The date cannot be after ${limits.max}.`;
  if (limits.min && value < limits.min) return `The date cannot be before ${limits.min}.`;
  return null;
}
