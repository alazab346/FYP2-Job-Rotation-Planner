// Read-only analytics (FR-41 to FR-45). Dashboard overview: dashboard.view. Progress report: reports.view.
import { Router } from "express";
import { z } from "zod";
import { periodParam } from "../lib/validation.js";
import { requireAuth, requirePermission } from "../middleware/auth.js";
import { overview, progress } from "../services/analytics.js";

export const analyticsRouter = Router();
analyticsRouter.use("/analytics", requireAuth);

const overviewQuery = z.object({ period: z.string() });
const progressQuery = z.object({ from: z.string().optional(), to: z.string().optional() });

// GET /api/analytics/overview?period=YYYY-MM
analyticsRouter.get("/analytics/overview", requirePermission("dashboard.view"), async (req, res) => {
  res.json(await overview(periodParam(overviewQuery.parse(req.query).period)));
});

// GET /api/analytics/progress?from=YYYY-MM&to=YYYY-MM
analyticsRouter.get("/analytics/progress", requirePermission("reports.view"), async (req, res) => {
  const q = progressQuery.parse(req.query);
  res.json(await progress(q.from, q.to));
});
