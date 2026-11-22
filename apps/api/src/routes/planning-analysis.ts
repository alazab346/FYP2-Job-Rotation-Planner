// Read-only planning-engine endpoints (FR-23 to FR-25, FR-29 to FR-33). The API prepares the input and
// calls packages/planner-engine; nothing is written to the database.
import { Router } from "express";
import { PlanningInputError, analyseCoverage, analyseSkillGaps, runPlanningPreview } from "@job-planner/planner-engine";
import { HttpError } from "../lib/http-error.js";
import { periodParam } from "../lib/validation.js";
import { requireAuth, requirePermission } from "../middleware/auth.js";
import { prepareAnalysis, preparePlanning } from "../services/planning-input.js";

export const planningAnalysisRouter = Router();
planningAnalysisRouter.use(["/analysis", "/planning"], requireAuth);

const gapsView = requirePermission("gaps.view");
const planningView = requirePermission("planning.view");

function assertConfigured(issues: string[]) {
  if (issues.length) throw new HttpError(422, `Planning configuration needs attention: ${issues.join(" ")}`);
}

/** Engine validation failures become 422 with the engine's own explanation. */
function runEngine<T>(run: () => T): T {
  try {
    return run();
  } catch (error) {
    if (error instanceof PlanningInputError) throw new HttpError(422, error.issues.join(" "));
    throw error;
  }
}

// GET /api/analysis/skill-gaps
planningAnalysisRouter.get("/analysis/skill-gaps", gapsView, async (_req, res) => {
  const prepared = await prepareAnalysis(null);
  assertConfigured(prepared.issues);
  const report = runEngine(() => analyseSkillGaps(prepared.input, prepared.rules));
  res.json({ ...report, warnings: [...prepared.warnings, ...report.warnings] });
});

// GET /api/analysis/coverage/:period
planningAnalysisRouter.get("/analysis/coverage/:period", gapsView, async (req, res) => {
  const period = periodParam(req.params.period);
  const prepared = await prepareAnalysis(period);
  assertConfigured(prepared.issues);
  const report = runEngine(() => analyseCoverage({ ...prepared.input, rules: prepared.rules }));
  res.json({ ...report, warnings: [...prepared.warnings, ...report.warnings] });
});

// GET /api/planning/preview/:period
planningAnalysisRouter.get("/planning/preview/:period", planningView, async (req, res) => {
  const period = periodParam(req.params.period);
  const prepared = await preparePlanning(period);
  assertConfigured(prepared.issues);
  const preview = runEngine(() => runPlanningPreview(prepared.input));
  res.json({ ...preview, warnings: [...prepared.warnings, ...preview.warnings] });
});
