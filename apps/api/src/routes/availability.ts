// Employee availability per planning period (FR-30).
// Reads: settings.view. Writes: settings.manage (D-34).
import { Router } from "express";
import { z } from "zod";
import { HttpError } from "../lib/http-error.js";
import { prisma } from "../lib/prisma.js";
import { periodParam } from "../lib/validation.js";
import { requireAuth, requirePermission } from "../middleware/auth.js";
import type { EmployeeAvailability } from "@prisma/client";

export const availabilityRouter = Router();
availabilityRouter.use("/availability", requireAuth);

const readOnly = requirePermission("settings.view");
const readWrite = requirePermission("settings.manage");

const mapAvailability = (a: EmployeeAvailability) => ({
  availabilityId: a.availabilityId,
  employeeId: a.employeeId,
  planningPeriod: a.planningPeriod,
  shiftIdentifier: a.shiftIdentifier,
  availabilityStatus: a.availabilityStatus,
});

const SHIFT = z.enum(["A", "B"], { message: "Shift must be A or B." });
const STATUS = z.enum(["available", "partial", "on_leave", "unavailable"], {
  message: "Status must be available, partial, on_leave, or unavailable.",
});

const entrySchema = z.object({
  employeeId: z.number().int().positive("Employee ID must be positive."),
  shiftIdentifier: SHIFT,
  availabilityStatus: STATUS,
});

const batchSchema = z
  .array(entrySchema)
  .min(1, "Provide at least one entry.")
  .max(500, "Too many entries in one request.");

async function verifyActiveEmployees(employeeIds: number[]) {
  const unique = [...new Set(employeeIds)];
  const employees = await prisma.employee.findMany({
    where: { employeeId: { in: unique } },
    select: { employeeId: true, isActive: true },
  });
  const map = new Map(employees.map((e) => [e.employeeId, e]));
  for (const id of unique) {
    const e = map.get(id);
    if (!e) throw new HttpError(400, `Employee ${id} not found.`);
    if (!e.isActive) throw new HttpError(409, `Employee ${id} is inactive.`);
  }
}

function rejectDuplicateKeys(entries: z.infer<typeof entrySchema>[]) {
  const seen = new Set<string>();
  for (const e of entries) {
    const key = `${e.employeeId}|${e.shiftIdentifier}`;
    if (seen.has(key))
      throw new HttpError(400, `Duplicate entry for employee ${e.employeeId}, shift ${e.shiftIdentifier}.`);
    seen.add(key);
  }
}

async function getByPeriod(period: string) {
  const rows = await prisma.employeeAvailability.findMany({
    where: { planningPeriod: period },
    orderBy: [{ employeeId: "asc" }, { shiftIdentifier: "asc" }],
  });
  return rows.map(mapAvailability);
}

// GET /api/availability/:period
availabilityRouter.get("/availability/:period", readOnly, async (req, res) => {
  res.json(await getByPeriod(periodParam(req.params.period)));
});

// PUT /api/availability/:period
availabilityRouter.put("/availability/:period", readWrite, async (req, res) => {
  const period = periodParam(req.params.period);
  const entries = batchSchema.parse(req.body);

  rejectDuplicateKeys(entries);
  await verifyActiveEmployees(entries.map((e) => e.employeeId));

  // Upsert each entry using the @@unique([employeeId, planningPeriod, shiftIdentifier])
  // compound key added by migration 0009.
  await prisma.$transaction(
    entries.map((entry) =>
      prisma.employeeAvailability.upsert({
        where: {
          employeeId_planningPeriod_shiftIdentifier: {
            employeeId: entry.employeeId,
            planningPeriod: period,
            shiftIdentifier: entry.shiftIdentifier,
          },
        },
        update: { availabilityStatus: entry.availabilityStatus },
        create: {
          employeeId: entry.employeeId,
          planningPeriod: period,
          shiftIdentifier: entry.shiftIdentifier,
          availabilityStatus: entry.availabilityStatus,
        },
      }),
    ),
  );

  res.json(await getByPeriod(period));
});
