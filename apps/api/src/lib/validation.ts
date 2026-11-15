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
