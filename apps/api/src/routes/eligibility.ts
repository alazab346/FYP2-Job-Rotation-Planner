// Employee–process eligibility (FR-30).
// Reads: settings.view. Writes: settings.manage (D-34).
import { Router } from "express";
import { z } from "zod";
import { HttpError } from "../lib/http-error.js";
import { prisma } from "../lib/prisma.js";
import { idParam } from "../lib/validation.js";
import { requireAuth, requirePermission } from "../middleware/auth.js";
import type { EmployeeProcessEligibility } from "@prisma/client";

export const eligibilityRouter = Router();
eligibilityRouter.use("/eligibility", requireAuth);

const readOnly = requirePermission("settings.view");
const readWrite = requirePermission("settings.manage");

const mapEligibility = (e: EmployeeProcessEligibility) => ({
  eligibilityId: e.eligibilityId,
  employeeId: e.employeeId,
  processId: e.processId,
  eligibilityType: e.eligibilityType,
  status: e.status,
});

const ELIGIBILITY_TYPE = z.enum(["certification", "process_restriction"], {
  message: "Type must be certification or process_restriction.",
});
const CERTIFICATION_STATUS = z.enum(["certified", "not_certified", "pending"]);
const RESTRICTION_STATUS = z.enum(["active", "inactive"]);

const putSchema = z
  .object({
    eligibilityType: ELIGIBILITY_TYPE,
    status: z.string().trim().min(1, "Status is required.").max(30),
  })
  .superRefine((data, ctx) => {
    if (data.eligibilityType === "certification" && !CERTIFICATION_STATUS.safeParse(data.status).success) {
      ctx.addIssue({ code: z.ZodIssueCode.custom, path: ["status"], message: "Certification status must be certified, not_certified, or pending." });
    }
    if (data.eligibilityType === "process_restriction" && !RESTRICTION_STATUS.safeParse(data.status).success) {
      ctx.addIssue({ code: z.ZodIssueCode.custom, path: ["status"], message: "Restriction status must be active or inactive." });
    }
  });

// GET /api/eligibility
eligibilityRouter.get("/eligibility", readOnly, async (_req, res) => {
  const rows = await prisma.employeeProcessEligibility.findMany({
    orderBy: [{ employeeId: "asc" }, { processId: "asc" }],
  });
  res.json(rows.map(mapEligibility));
});

// PUT /api/eligibility/:employeeId/:processId
eligibilityRouter.put("/eligibility/:employeeId/:processId", readWrite, async (req, res) => {
  const employeeId = idParam(req.params.employeeId);
  const processId = idParam(req.params.processId);
  const input = putSchema.parse(req.body);

  const [employee, process] = await Promise.all([
    prisma.employee.findUnique({ where: { employeeId }, select: { employeeId: true, isActive: true } }),
    prisma.process.findUnique({ where: { processId }, select: { processId: true, isActive: true } }),
  ]);
  if (!employee) throw new HttpError(400, `Employee ${employeeId} not found.`);
  if (!employee.isActive) throw new HttpError(409, `Employee ${employeeId} is inactive.`);
  if (!process) throw new HttpError(400, `Process ${processId} not found.`);
  if (!process.isActive) throw new HttpError(409, `Process ${processId} is inactive.`);

  // Upsert using the @@unique([employeeId, processId]) compound key
  // added by migration 0009.
  const result = await prisma.employeeProcessEligibility.upsert({
    where: {
      employeeId_processId: { employeeId, processId },
    },
    update: { eligibilityType: input.eligibilityType, status: input.status },
    create: { employeeId, processId, eligibilityType: input.eligibilityType, status: input.status },
  });
  res.json(mapEligibility(result));
});
