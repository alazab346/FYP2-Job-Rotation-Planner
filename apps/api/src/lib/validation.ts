import { z } from "zod";
import { isValidEmail } from "./email-policy.js";
import { HttpError } from "./http-error.js";

/** Parses a positive integer route parameter such as :id. */
export function idParam(value: unknown): number {
  const id = Number(value);
  if (!Number.isInteger(id) || id <= 0) throw new HttpError(400, "Invalid id.");
  return id;
}

export const nameField = (label: string) =>
  z.string().trim().min(1, `Enter a ${label} name.`).max(100, "Use 100 characters or fewer.");

export const statusSchema = z.object({ isActive: z.boolean() });

// ---------------------------------------------------------------- operational need (FR-26, O-02)

const PERIOD_RE = /^\d{4}-(0[1-9]|1[0-2])$/;

/** Planning periods are accepted from January 2000 to December 2100 (the web app's month picker uses the same bounds). */
export const MIN_PERIOD = "2000-01";
export const MAX_PERIOD = "2100-12";

/** True for a real "YYYY-MM" month inside the supported bounds. */
export const isPlanningPeriod = (value: unknown): value is string =>
  typeof value === "string" && PERIOD_RE.test(value) && value >= MIN_PERIOD && value <= MAX_PERIOD;

/** True for a real calendar date in "YYYY-MM-DD" form (rejects 2027-02-30 and 2027-2-5). */
export const isCalendarDate = (value: unknown): value is string => {
  if (typeof value !== "string" || !/^\d{4}-\d{2}-\d{2}$/.test(value)) return false;
  const d = new Date(`${value}T00:00:00Z`);
  return !Number.isNaN(d.getTime()) && d.toISOString().slice(0, 10) === value;
};

/** Zod field: a planning period "YYYY-MM" within the supported bounds. */
export const periodField = z.string().refine(isPlanningPeriod, `Use a planning period in YYYY-MM format (${MIN_PERIOD} to ${MAX_PERIOD}).`);

/** Zod field: a real calendar date "YYYY-MM-DD". */
export const calendarDateField = z.string().refine(isCalendarDate, "Use a real date in YYYY-MM-DD format.");

/** Validates a YYYY-MM planning period route parameter. */
export function periodParam(value: unknown): string {
  if (!isPlanningPeriod(value)) throw new HttpError(400, `Invalid planning period. Use YYYY-MM format (${MIN_PERIOD} to ${MAX_PERIOD}).`);
  return value;
}

/** Need levels 1–5; placeholder scale pending HICOM confirmation (O-02). */
export const MIN_NEED_LEVEL = 1;
export const MAX_NEED_LEVEL = 5;

export const needLevelField = z
  .number()
  .int("Need level must be a whole number.")
  .min(MIN_NEED_LEVEL, `Need level must be at least ${MIN_NEED_LEVEL}.`)
  .max(MAX_NEED_LEVEL, `Need level must be at most ${MAX_NEED_LEVEL}.`);

// ---------------------------------------------------------------- accounts (D-35)

/** 8–72 characters (bcrypt only uses 72 bytes), at least one letter and one number. */
export const passwordField = z
  .string()
  .min(8, "Use at least 8 characters.")
  .max(72, "Use 72 characters or fewer.")
  .regex(/[A-Za-z]/, "Include at least one letter.")
  .regex(/\d/, "Include at least one number.");

const emptyToNull = (v: unknown) => (typeof v === "string" && v.trim() === "" ? null : v);

export const profileFields = {
  fullName: z.preprocess(emptyToNull, z.string().trim().max(100, "Use 100 characters or fewer.").nullable()),
  email: z.preprocess(
    emptyToNull,
    z.string().trim().toLowerCase().max(255, "Enter a valid email address.").refine(isValidEmail, "Enter a valid email address.").nullable(),
  ),
  phone: z.preprocess(
    emptyToNull,
    z
      .string()
      .trim()
      .regex(/^[+0-9 ()-]{6,30}$/, "Enter a valid phone number.")
      .nullable(),
  ),
};
