// Operational need per process per planning period (FR-26).
// Reads: settings.view. Writes: settings.manage (D-34).
// Need levels 1–5 are HICOM-dependent placeholders (O-02).
import { Router } from "express";
import { z } from "zod";
import { HttpError } from "../lib/http-error.js";
import { prisma } from "../lib/prisma.js";
import { needLevelField, periodParam } from "../lib/validation.js";
import { requireAuth, requirePermission } from "../middleware/auth.js";
import type { OperationalNeed } from "@prisma/client";

export const operationalNeedsRouter = Router();
operationalNeedsRouter.use("/operational-needs", requireAuth);

const readOnly = requirePermission("settings.view");
const readWrite = requirePermission("settings.manage");

const mapNeed = (n: OperationalNeed) => ({
  operationalNeedId: n.operationalNeedId,
  processId: n.processId,
  needLevel: n.needLevel,
  planningPeriod: n.planningPeriod,
});

const batchEntrySchema = z.object({
  processId: z.number().int("Process ID must be a whole number.").positive("Process ID must be positive."),
  needLevel: needLevelField,
});

const batchSchema = z
  .array(batchEntrySchema)
  .min(1, "Provide at least one entry.")
  .max(200, "Too many entries in one request.");

/** Reject duplicate process IDs within a single request body. */
function rejectDuplicateProcessIds(entries: { processId: number }[]): Set<number> {
  const seen = new Set<number>();
  for (const entry of entries) {
    if (seen.has(entry.processId))
      throw new HttpError(400, `Duplicate process ID ${entry.processId} in request.`);
    seen.add(entry.processId);
  }
  return seen;
}

/** Verify every referenced process exists and is active. */
async function verifyActiveProcesses(processIds: number[]) {
  const processes = await prisma.process.findMany({
    where: { processId: { in: processIds } },
    select: { processId: true, isActive: true },
  });
  const processMap = new Map(processes.map((p) => [p.processId, p]));
  for (const id of processIds) {
    const p = processMap.get(id);
    if (!p) throw new HttpError(400, `Process ${id} not found.`);
    if (!p.isActive) throw new HttpError(409, `Process ${id} is inactive.`);
  }
}

/** Return the full period list (matches the mock API's response contract). */
async function getOperationalNeedsByPeriod(period: string) {
  const rows = await prisma.operationalNeed.findMany({
    where: { planningPeriod: period },
    orderBy: { processId: "asc" },
  });
  return rows.map(mapNeed);
}

// GET /api/operational-needs/:period
operationalNeedsRouter.get("/operational-needs/:period", readOnly, async (req, res) => {
  res.json(await getOperationalNeedsByPeriod(periodParam(req.params.period)));
});

// PUT /api/operational-needs/:period
operationalNeedsRouter.put("/operational-needs/:period", readWrite, async (req, res) => {
  const period = periodParam(req.params.period);
  const entries = batchSchema.parse(req.body);

  const uniqueIds = rejectDuplicateProcessIds(entries);
  await verifyActiveProcesses([...uniqueIds]);

  // Upsert each entry atomically using the @@unique([processId, planningPeriod])
  // compound key. The database index prevents duplicate rows even under concurrent
  // requests, and Prisma's upsert is a single atomic operation per row.
  await prisma.$transaction(
    entries.map((entry) =>
      prisma.operationalNeed.upsert({
        where: { processId_planningPeriod: { processId: entry.processId, planningPeriod: period } },
        update: { needLevel: entry.needLevel },
        create: { processId: entry.processId, needLevel: entry.needLevel, planningPeriod: period },
      }),
    ),
  );

  res.json(await getOperationalNeedsByPeriod(period));
});
