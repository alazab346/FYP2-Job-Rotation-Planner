import { z } from "zod";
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

/** Validates a YYYY-MM planning period route parameter. */
export function periodParam(value: unknown): string {
  if (typeof value !== "string" || !PERIOD_RE.test(value))
    throw new HttpError(400, "Invalid planning period. Use YYYY-MM format.");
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
    z.string().trim().toLowerCase().email("Enter a valid email address.").max(255).nullable(),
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
