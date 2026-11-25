// Scoring configuration versions (FR-27).
// Reads: settings.view. Writes: settings.manage (D-34).
// New configs are appended (never updated) so each version is immutable.
import { Router } from "express";
import { z } from "zod";
import { prisma } from "../lib/prisma.js";
import { calendarDateField } from "../lib/validation.js";
import { requireAuth, requirePermission } from "../middleware/auth.js";
import type { ScoringConfiguration } from "@prisma/client";

export const scoringConfigurationsRouter = Router();
scoringConfigurationsRouter.use("/scoring-configurations", requireAuth);

const readOnly = requirePermission("settings.view");
const readWrite = requirePermission("settings.manage");

const mapConfig = (c: ScoringConfiguration) => ({
  configId: c.configId,
  skillGapWeight: c.weightGap,
  backupRiskWeight: c.weightBackupRisk,
  criticalityWeight: c.weightCriticality,
  operationalNeedWeight: c.weightNeed,
  normalizationMethod: c.normalizationMethod,
  effectiveDate: c.effectiveDate.toISOString().slice(0, 10),
});

const WEIGHT = z.number().min(0, "Weight must be at least 0.").max(1, "Weight must be at most 1.");

const createSchema = z
  .object({
    skillGapWeight: WEIGHT,
    backupRiskWeight: WEIGHT,
    criticalityWeight: WEIGHT,
    operationalNeedWeight: WEIGHT,
    normalizationMethod: z.enum(["min_max", "max_scale"]),
    effectiveDate: calendarDateField,
  })
  .refine(
    (d) => Math.abs(d.skillGapWeight + d.backupRiskWeight + d.criticalityWeight + d.operationalNeedWeight - 1) < 0.001,
    { message: "Weights must sum to 1." },
  );

// GET /api/scoring-configurations
scoringConfigurationsRouter.get("/scoring-configurations", readOnly, async (_req, res) => {
  const rows = await prisma.scoringConfiguration.findMany({
    orderBy: [{ effectiveDate: "desc" }, { configId: "desc" }],
  });
  res.json(rows.map(mapConfig));
});

// POST /api/scoring-configurations
scoringConfigurationsRouter.post("/scoring-configurations", readWrite, async (req, res) => {
  const input = createSchema.parse(req.body);
  const created = await prisma.scoringConfiguration.create({
    data: {
      weightGap: input.skillGapWeight,
      weightBackupRisk: input.backupRiskWeight,
      weightCriticality: input.criticalityWeight,
      weightNeed: input.operationalNeedWeight,
      normalizationMethod: input.normalizationMethod,
      effectiveDate: new Date(input.effectiveDate),
    },
  });
  res.status(201).json(mapConfig(created));
});
