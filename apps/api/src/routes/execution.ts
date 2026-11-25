// Execution tracking and post-execution reassessment (FR-39, FR-40). Every route needs execution.manage;
// reassessment also needs competency.assess. Business rules live in services/execution.ts.
import { Router } from "express";
import { z } from "zod";
import { calendarDateField, idParam, periodParam } from "../lib/validation.js";
import { requireAuth, requirePermission } from "../middleware/auth.js";
import { EXECUTION_STATUSES, changeStatus, listEvents, listExecution, reassess, startTracking, updateDetails } from "../services/execution.js";

export const executionRouter = Router();
executionRouter.use(["/execution", "/execution-records"], requireAuth);

const canManage = requirePermission("execution.manage");
const canAssess = requirePermission("competency.assess");

const isoDate = calendarDateField;
const remarks = z.string().trim().max(1000, "Use 1000 characters or fewer.");
const version = z.number({ error: "Send the version you loaded." }).int().min(1);

const listQuery = z.object({ period: z.string() });
const startBody = z.object({ planItemId: z.number().int().positive(), scheduledDate: isoDate.nullable().optional(), remarks: remarks.optional() }).strict();
const statusBody = z
  .object({
    status: z.enum(EXECUTION_STATUSES as [string, ...string[]]),
    effectiveDate: isoDate.optional(),
    remarks: remarks.optional(),
    evidenceNote: z.string().trim().max(2000, "Use 2000 characters or fewer.").optional(),
    expectedVersion: version,
  })
  .strict();
const detailsBody = z
  .object({
    scheduledDate: isoDate.nullable().optional(),
    evidenceNote: z.string().trim().max(2000, "Use 2000 characters or fewer.").nullable().optional(),
    remarks: remarks.optional(),
    expectedVersion: version,
  })
  .strict();
const reassessBody = z
  .object({
    assessedLevel: z.number().int().min(0, "Level must be 0–4.").max(4, "Level must be 0–4."),
    assessedDate: isoDate,
    remarks: remarks.optional(),
    expectedVersion: version,
  })
  .strict();

// GET /api/execution?period=YYYY-MM: executable actions of the period's finalised plan
executionRouter.get("/execution", canManage, async (req, res) => {
  const { period } = listQuery.parse(req.query);
  res.json(await listExecution(periodParam(period)));
});

// POST /api/execution-records: start tracking one approved or modified action
executionRouter.post("/execution-records", canManage, async (req, res) => {
  res.status(201).json(await startTracking(startBody.parse(req.body), req.user!.userId));
});

// PATCH /api/execution-records/:id/status
executionRouter.patch("/execution-records/:id/status", canManage, async (req, res) => {
  const body = statusBody.parse(req.body);
  res.json(await changeStatus(idParam(req.params.id), { ...body, status: body.status as (typeof EXECUTION_STATUSES)[number] }, req.user!.userId));
});

// PATCH /api/execution-records/:id: planned date, evidence note, remarks
executionRouter.patch("/execution-records/:id", canManage, async (req, res) => {
  res.json(await updateDetails(idParam(req.params.id), detailsBody.parse(req.body), req.user!.userId));
});

// GET /api/execution-records/:id/events
executionRouter.get("/execution-records/:id/events", canManage, async (req, res) => {
  res.json(await listEvents(idParam(req.params.id)));
});

// POST /api/execution-records/:id/reassessment
executionRouter.post("/execution-records/:id/reassessment", canManage, canAssess, async (req, res) => {
  res.status(201).json(await reassess(idParam(req.params.id), reassessBody.parse(req.body), req.user!.userId));
});

