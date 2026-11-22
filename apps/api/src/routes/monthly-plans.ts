// Saved monthly plans and Supervisor decisions (FR-34 to FR-38). Reads: planning.view. Generation:
// planning.generate. Decisions and finalisation: planning.decide. Business rules live in services/monthly-plans.ts.
import { Router } from "express";
import { z } from "zod";
import { idParam } from "../lib/validation.js";
import { requireAuth, requirePermission } from "../middleware/auth.js";
import {
  MIN_REASON_LENGTH,
  PLAN_STATUSES,
  decideItem,
  decisionHistory,
  finalizePlan,
  generateDraft,
  getPlanDetail,
  listPlans,
} from "../services/monthly-plans.js";

export const monthlyPlansRouter = Router();
monthlyPlansRouter.use("/monthly-plans", requireAuth);

const canView = requirePermission("planning.view");
const canGenerate = requirePermission("planning.generate");
const canDecide = requirePermission("planning.decide");

const period = z.string().regex(/^\d{4}-(0[1-9]|1[0-2])$/, "Use a planning period in YYYY-MM format.");
const version = z.number({ error: "Send the version you loaded." }).int().min(1);

const listQuery = z.object({
  period: period.optional(),
  status: z.enum(PLAN_STATUSES as [string, ...string[]]).optional(),
  limit: z.coerce.number().int().min(1).max(100).default(20),
  offset: z.coerce.number().int().min(0).default(0),
});

const generateBody = z.object({ period, replaceDraft: z.boolean().default(false) }).strict();

const decisionBody = z
  .object({
    decision: z.enum(["approve", "modify", "reject"]),
    reason: z.string().trim().max(1000, "Use 1000 characters or fewer.").optional(),
    actionType: z.enum(["training", "job_rotation"]).optional(),
    trainerEmployeeId: z.number().int().positive().nullable().optional(),
    expectedVersion: version,
  })
  .strict()
  .superRefine((v, ctx) => {
    const needsReason = v.decision !== "approve";
    if (needsReason && (v.reason ?? "").length < MIN_REASON_LENGTH)
      ctx.addIssue({ code: "custom", path: ["reason"], message: `Give a reason of at least ${MIN_REASON_LENGTH} characters.` });
    if (v.decision === "modify" && !v.actionType) ctx.addIssue({ code: "custom", path: ["actionType"], message: "Choose the modified action type." });
    if (v.decision !== "modify" && (v.actionType !== undefined || v.trainerEmployeeId !== undefined))
      ctx.addIssue({ code: "custom", path: ["decision"], message: "Only a modification can change the action type or trainer." });
    if (v.actionType === "job_rotation" && v.trainerEmployeeId != null)
      ctx.addIssue({ code: "custom", path: ["trainerEmployeeId"], message: "Job rotation has no trainer." });
  });

const finalizeBody = z.object({ expectedVersion: version }).strict();

// GET /api/monthly-plans?period=&status=&limit=&offset=
monthlyPlansRouter.get("/monthly-plans", canView, async (req, res) => {
  const q = listQuery.parse(req.query);
  res.json(await listPlans({ period: q.period, status: q.status as never, limit: q.limit, offset: q.offset }));
});

// POST /api/monthly-plans: run the engine and save a draft
monthlyPlansRouter.post("/monthly-plans", canGenerate, async (req, res) => {
  const body = generateBody.parse(req.body);
  const id = await generateDraft(body.period, req.user!.userId, body.replaceDraft);
  res.status(201).json(await getPlanDetail(id));
});

// GET /api/monthly-plans/:planId
monthlyPlansRouter.get("/monthly-plans/:planId", canView, async (req, res) => {
  res.json(await getPlanDetail(idParam(req.params.planId)));
});

// GET /api/monthly-plans/:planId/decisions: the plan's whole decision history
monthlyPlansRouter.get("/monthly-plans/:planId/decisions", canView, async (req, res) => {
  res.json(await decisionHistory(idParam(req.params.planId)));
});

// GET /api/monthly-plans/:planId/items/:itemId/decisions
monthlyPlansRouter.get("/monthly-plans/:planId/items/:itemId/decisions", canView, async (req, res) => {
  res.json(await decisionHistory(idParam(req.params.planId), idParam(req.params.itemId)));
});

// POST /api/monthly-plans/:planId/items/:itemId/decisions: approve, modify or reject one recommended action
monthlyPlansRouter.post("/monthly-plans/:planId/items/:itemId/decisions", canDecide, async (req, res) => {
  const body = decisionBody.parse(req.body);
  res.json(await decideItem(idParam(req.params.planId), idParam(req.params.itemId), body, req.user!.userId));
});

// POST /api/monthly-plans/:planId/finalize
monthlyPlansRouter.post("/monthly-plans/:planId/finalize", canDecide, async (req, res) => {
  const body = finalizeBody.parse(req.body);
  res.json(await finalizePlan(idParam(req.params.planId), body.expectedVersion, req.user!.userId));
});
