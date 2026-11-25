// Report data in one neutral shape for the Reports tabs and the printable report, from the real API (saved plans,
// engine coverage) or from the in-browser mock. The adapters only rename fields; they calculate nothing.
import type { ActionType, PlanItemStatus } from "@job-planner/shared";
import { authMode } from "./auth";
import { getCoverageReport } from "./analysis";
import * as monthlyPlans from "./monthly-plans";
import * as mockPlanning from "./mock/planning";
import * as mockServer from "./mock/server";

const real = authMode === "api";

export interface ReportPlanItem {
  planItemId: number;
  rank: number;
  status: PlanItemStatus;
  effectiveActionType: ActionType;
  decisionNote: string | null;
  candidate: {
    employeeId: number;
    employeeName: string;
    processName: string;
    actionType: ActionType;
    trainerName: string | null;
    currentLevel: number;
    targetLevel: number;
    priorityScore: number;
  };
}

export interface ReportPlan {
  generatedDate: string;
  /** Saved-plan status in API mode ("draft", "in_review", "finalized"); null in mock mode. */
  status: string | null;
  items: ReportPlanItem[];
  excludedCount: number;
}

export interface ReportCoverage {
  threshold: number;
  /** How qualified, available and the deficit are defined in this mode. */
  basis: string;
  processes: {
    processId: number;
    name: string;
    criticalityRating: number;
    minQualifiedOperators: number;
    qualifiedCount: number;
    availableQualifiedCount: number;
    coverageDeficit: number;
    atRisk: boolean;
    nearlyQualified: { name: string }[];
  }[];
}

async function realPlan(period: string): Promise<ReportPlan | null> {
  const active = (await monthlyPlans.listPlans(period)).items.find((p) => p.status !== "superseded");
  if (!active) return null;
  const plan = await monthlyPlans.getPlan(active.monthlyPlanId);
  return {
    generatedDate: plan.generatedAt.slice(0, 10),
    status: plan.status,
    excludedCount: plan.notSelected.length,
    items: plan.items.map((i) => ({
      planItemId: i.planItemId,
      rank: i.selectionOrder,
      status: i.status,
      effectiveActionType: i.effectiveActionType,
      decisionNote: i.latestDecision?.justification ?? null,
      candidate: {
        employeeId: i.candidate.employeeId,
        employeeName: i.candidate.employeeName,
        processName: i.candidate.processName,
        actionType: i.candidate.actionType,
        trainerName: i.candidate.trainer?.name ?? null,
        currentLevel: i.candidate.currentLevel,
        targetLevel: i.candidate.targetLevel,
        priorityScore: i.candidate.priorityScore,
      },
    })),
  };
}

async function mockPlan(period: string): Promise<ReportPlan | null> {
  const plan = await mockPlanning.getPlan(period);
  if (!plan) return null;
  return {
    generatedDate: plan.plan.generatedDate,
    status: null,
    excludedCount: plan.excluded.length,
    items: plan.items.map((i) => ({
      planItemId: i.planItemId,
      rank: i.rank,
      status: i.status,
      effectiveActionType: i.effectiveActionType,
      decisionNote: i.decision?.notes ?? null,
      candidate: {
        employeeId: i.candidate.employeeId,
        employeeName: i.candidate.employeeName,
        processName: i.candidate.processName,
        actionType: i.candidate.actionType,
        trainerName: i.candidate.trainerName,
        currentLevel: i.candidate.currentLevel,
        targetLevel: i.candidate.targetLevel,
        priorityScore: i.candidate.priorityScore,
      },
    })),
  };
}

/** The period's plan as shown in reports: the active saved plan (API) or the demo plan (mock). */
export const getReportPlan = (period: string): Promise<ReportPlan | null> => (real ? realPlan(period) : mockPlan(period));

async function realCoverage(period: string): Promise<ReportCoverage> {
  const report = await getCoverageReport(period);
  return {
    threshold: report.qualifiedThreshold,
    basis: `Qualified = level ${report.qualifiedThreshold}+, no active restriction, certified where required; available = qualified and available in the month. Deficit and at-risk use qualified (baseline) coverage.`,
    processes: report.processes.map((p) => ({
      processId: p.processId,
      name: p.processName,
      criticalityRating: p.criticalityRating,
      minQualifiedOperators: p.minQualifiedOperators,
      qualifiedCount: p.baseline.qualifiedCount,
      availableQualifiedCount: p.monthly.qualifiedCount,
      coverageDeficit: p.baseline.deficit,
      atRisk: p.baseline.atBackupRisk,
      nearlyQualified: p.nearlyQualified.map((n) => ({ name: n.employeeName })),
    })),
  };
}

async function mockCoverage(period: string): Promise<ReportCoverage> {
  const c = await mockServer.getCoverage(period);
  return {
    threshold: c.threshold,
    basis: `Qualified = level ${c.threshold}+; available excludes leave. Deficit = max(0, required − available qualified).`,
    processes: c.processes.map((p) => ({
      processId: p.processId,
      name: p.name,
      criticalityRating: p.criticalityRating,
      minQualifiedOperators: p.minQualifiedOperators,
      qualifiedCount: p.qualifiedCount,
      availableQualifiedCount: p.availableQualifiedCount,
      coverageDeficit: p.coverageDeficit,
      atRisk: p.atRisk,
      nearlyQualified: p.nearlyQualified.map((n) => ({ name: n.name })),
    })),
  };
}

export const getReportCoverage = (period: string): Promise<ReportCoverage> => (real ? realCoverage(period) : mockCoverage(period));
