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
