// Planning-engine reads (FR-23 to FR-25, FR-29 to FR-33) through the real API, or the engine run
// in the browser over the mock tables when VITE_AUTH_MODE=mock.
import type { CoverageReport, PlanPreview, SkillGapReport } from "@job-planner/planner-engine";
import { authMode } from "./auth";
import { apiRequest } from "./http";
import * as mock from "./mock/engine";

const real = authMode === "api";

export const getSkillGapReport = (): Promise<SkillGapReport> =>
  real ? apiRequest<SkillGapReport>("/analysis/skill-gaps") : mock.getSkillGapReport();

export const getCoverageReport = (period: string): Promise<CoverageReport> =>
  real ? apiRequest<CoverageReport>(`/analysis/coverage/${period}`) : mock.getCoverageReport(period);

export const getPlanPreview = (period: string): Promise<PlanPreview> =>
  real ? apiRequest<PlanPreview>(`/planning/preview/${period}`) : mock.getPlanPreview(period);
