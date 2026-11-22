// Constraint rules used by the planning engine (FR-30).
// Reads: settings.view. Writes: settings.manage (D-34).
import { Router } from "express";
import { z } from "zod";
import { HttpError } from "../lib/http-error.js";
import { prisma } from "../lib/prisma.js";
import { idParam } from "../lib/validation.js";
import { requireAuth, requirePermission } from "../middleware/auth.js";
import { MENTOR_CAPACITY_MAX, MENTOR_CAPACITY_MIN, parseMentorCapacity } from "../services/planning-rules.js";
import type { ConstraintRule } from "@prisma/client";

export const constraintRulesRouter = Router();
constraintRulesRouter.use("/constraint-rules", requireAuth);

const readOnly = requirePermission("settings.view");
const readWrite = requirePermission("settings.manage");

const mapRule = (r: ConstraintRule) => ({
  constraintId: r.constraintId,
  constraintType: r.constraintType,
  description: r.description,
  parameterValue: r.parameterValue ?? "",
  isActive: r.isActive,
});

const patchSchema = z.object({
  description: z.string().trim().min(1, "Description must not be empty.").max(2000).optional(),
  parameterValue: z.string().max(200).optional(),
  isActive: z.boolean().optional(),
});

// GET /api/constraint-rules
constraintRulesRouter.get("/constraint-rules", readOnly, async (_req, res) => {
  const rows = await prisma.constraintRule.findMany({
    orderBy: { constraintId: "asc" },
  });
  res.json(rows.map(mapRule));
});

// PATCH /api/constraint-rules/:id
constraintRulesRouter.patch("/constraint-rules/:id", readWrite, async (req, res) => {
  const id = idParam(req.params.id);
  const input = patchSchema.parse(req.body);

  if (Object.keys(input).length === 0) {
    throw new HttpError(400, "Provide at least one field to update.");
  }

  const existing = await prisma.constraintRule.findUnique({ where: { constraintId: id } });
  if (!existing) throw new HttpError(404, `Constraint rule ${id} not found.`);

  if (existing.constraintType === "mentor_capacity" && input.parameterValue !== undefined && parseMentorCapacity(input.parameterValue) === null)
    throw new HttpError(400, `Trainer capacity must be a whole number from ${MENTOR_CAPACITY_MIN} to ${MENTOR_CAPACITY_MAX} learners per trainer per month.`);

  const data: Record<string, unknown> = {};
  if (input.description !== undefined) data.description = input.description;
  if (input.parameterValue !== undefined) data.parameterValue = input.parameterValue || null;
  if (input.isActive !== undefined) data.isActive = input.isActive;

  const updated = await prisma.constraintRule.update({
    where: { constraintId: id },
    data,
  });
  res.json(mapRule(updated));
});
