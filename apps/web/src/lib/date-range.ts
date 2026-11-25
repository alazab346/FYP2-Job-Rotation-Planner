// Date and month ranges for reports and history filters. A range is either daily ("YYYY-MM-DD", for records that
// really have a date, such as assessments) or monthly ("YYYY-MM", for monthly aggregates such as the progress report).
// Monthly data is never turned into daily figures, so the day-based presets are only offered for daily ranges.
import { addDays, currentPeriod, isValidIsoDate, isValidPeriod, lastDayOfPeriod, shiftPeriod, splitPeriod, joinPeriod, MAX_PERIOD, MIN_PERIOD } from "./period";

export type RangeGranularity = "day" | "month";
export type PresetId = "today" | "thisWeek" | "lastWeek" | "last7" | "last14" | "last30" | "thisMonth" | "lastMonth" | "thisYear" | "lastYear" | "nextYear";

/** Inclusive range. Values are "YYYY-MM-DD" for day ranges and "YYYY-MM" for month ranges. */
export interface DateRange {
  from: string;
  to: string;
}

/**
 * Week definition used everywhere in the application: Monday to Sunday (ISO 8601). "This week" runs from the Monday on or
 * before the business date to the following Sunday; "Last week" is the seven days before that.
 */
export const WEEK_STARTS_ON = "Monday";

/** The Monday of the week that contains a "YYYY-MM-DD" date. */
export function weekStart(date: string): string {
  const dow = new Date(`${date}T00:00:00Z`).getUTCDay(); // 0 = Sunday
  return addDays(date, -((dow + 6) % 7));
}

const LABELS: Record<PresetId, string> = {
  today: "Today",
  thisWeek: "This week (Mon–Sun)",
  lastWeek: "Last week (Mon–Sun)",
  last7: "Last 7 days",
  last14: "Last 14 days",
  last30: "Last 30 days",
  thisMonth: "This month",
  lastMonth: "Last month",
  thisYear: "This year",
  lastYear: "Last year",
  nextYear: "Next year",
};

const DAY_PRESETS: PresetId[] = ["today", "thisWeek", "lastWeek", "last7", "last14", "last30", "thisMonth", "lastMonth", "thisYear", "lastYear", "nextYear"];
const MONTH_PRESETS: PresetId[] = ["thisMonth", "lastMonth", "thisYear", "lastYear", "nextYear"];

/** The presets offered for a granularity (day-based presets are never offered for monthly data). */
export function presetsFor(granularity: RangeGranularity): { id: PresetId; label: string }[] {
  return (granularity === "day" ? DAY_PRESETS : MONTH_PRESETS).map((id) => ({ id, label: LABELS[id] }));
}

/** Resolves a preset against a business date ("YYYY-MM-DD"). */
export function resolvePreset(id: PresetId, granularity: RangeGranularity, today: string): DateRange {
  const thisPeriod = currentPeriod(new Date(`${today}T12:00:00`));
  const { year } = splitPeriod(thisPeriod);
  const period = (from: string, to: string): DateRange => ({ from, to });
  const days = (n: number): DateRange => ({ from: addDays(today, -(n - 1)), to: today });
  const monthRange = (a: string, b: string): DateRange =>
    granularity === "month" ? period(a, b) : { from: `${a}-01`, to: lastDayOfPeriod(b) };
  switch (id) {
    case "today":
      return { from: today, to: today };
    case "thisWeek": {
      const start = weekStart(today);
      return { from: start, to: addDays(start, 6) };
    }
    case "lastWeek": {
      const start = addDays(weekStart(today), -7);
      return { from: start, to: addDays(start, 6) };
    }
    case "last7":
      return days(7);
    case "last14":
      return days(14);
    case "last30":
      return days(30);
    case "thisMonth":
      return monthRange(thisPeriod, thisPeriod);
    case "lastMonth": {
      const last = shiftPeriod(thisPeriod, -1);
      return monthRange(last, last);
    }
    case "thisYear":
      return monthRange(joinPeriod(year, 1), joinPeriod(year, 12));
    case "lastYear":
      return monthRange(joinPeriod(year - 1, 1), joinPeriod(year - 1, 12));
    case "nextYear":
      return monthRange(joinPeriod(year + 1, 1), joinPeriod(year + 1, 12));
  }
}

/** Months in an inclusive month range. */
export function monthCount(from: string, to: string): number {
  const a = splitPeriod(from);
  const b = splitPeriod(to);
  return (b.year - a.year) * 12 + (b.month - a.month) + 1;
}

/** Why a range cannot be used, or null when it can. `maxMonths` applies to month ranges (the API reporting window). */
export function validateRange(range: DateRange, granularity: RangeGranularity, maxMonths?: number): string | null {
  const valid = granularity === "day" ? isValidIsoDate : isValidPeriod;
  if (!valid(range.from)) return granularity === "day" ? "Enter a valid start date." : "Choose a valid start month.";
  if (!valid(range.to)) return granularity === "day" ? "Enter a valid end date." : "Choose a valid end month.";
  if (range.from > range.to) return granularity === "day" ? "The start date must not be after the end date." : "The start month must not be after the end month.";
  if (granularity === "month" && maxMonths && monthCount(range.from, range.to) > maxMonths)
    return `Choose a range of at most ${maxMonths} months (this one covers ${monthCount(range.from, range.to)}).`;
  return null;
}

/** Whether a day range covers exactly one day. */
export const isSingleDay = (range: DateRange) => range.from === range.to;

/** Whether a record's date falls in the range (day ranges compare "YYYY-MM-DD", month ranges the "YYYY-MM" prefix). */
export function inRange(date: string, range: DateRange, granularity: RangeGranularity): boolean {
  const key = granularity === "day" ? date : date.slice(0, 7);
  return key >= range.from && key <= range.to;
}

const monthName = (period: string) => {
  const { year, month } = splitPeriod(period);
  return new Date(year, month - 1, 1).toLocaleDateString("en-GB", { month: "short", year: "numeric" });
};

/** A readable description that states the granularity ("Dec 2026 – Feb 2027 (monthly data)"). */
export function describeRange(range: DateRange, granularity: RangeGranularity): string {
  if (granularity === "month") {
    const text = range.from === range.to ? monthName(range.from) : `${monthName(range.from)} – ${monthName(range.to)}`;
    return `${text} (monthly data)`;
  }
  return range.from === range.to ? range.from : `${range.from} to ${range.to}`;
}

/** Reads a range from URL parameters; null when either is missing or invalid. */
export function rangeFromParams(from: string | null, to: string | null, granularity: RangeGranularity): DateRange | null {
  if (!from || !to) return null;
  const range = { from, to };
  return validateRange(range, granularity) === null ? range : null;
}

export { MAX_PERIOD, MIN_PERIOD };
