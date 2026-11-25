import { businessToday } from "./business-date.js";

/** "YYYY-MM-DD" (a calendar date, stored in a DATE column) -> Date at UTC midnight. */
export const fromIsoDate = (value: string) => new Date(`${value}T00:00:00Z`);

/** DATE column value -> "YYYY-MM-DD". */
export const toIsoDate = (value: Date) => value.toISOString().slice(0, 10);

/**
 * The business date ("YYYY-MM-DD"): today's server date, or the demonstration reference date when APP_REFERENCE_DATE
 * is set (lib/business-date.ts). Use it for business-date validation only, never for security or audit timestamps.
 */
export const todayIso = () => businessToday();
