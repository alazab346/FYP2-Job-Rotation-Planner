// Saved monthly plans and Supervisor decisions (FR-34 to FR-38) through the real API. Only the API-mode
// planning page uses this module; mock mode keeps its in-browser demo workflow (api/mock/planning.ts).
import type { DecisionRequest, DecisionResponse, PlanDecisionRecord, SavedPlanDetail, SavedPlanList } from "@job-planner/shared";
import { apiRequest } from "./http";

/** Plans for one period, newest first (the active one, then superseded drafts). */
export const listPlans = (period: string): Promise<SavedPlanList> => apiRequest<SavedPlanList>(`/monthly-plans?period=${period}&limit=20`);

export const getPlan = (planId: number): Promise<SavedPlanDetail> => apiRequest<SavedPlanDetail>(`/monthly-plans/${planId}`);

export const generateDraft = (period: string, replaceDraft: boolean): Promise<SavedPlanDetail> =>
  apiRequest<SavedPlanDetail>("/monthly-plans", { method: "POST", body: { period, replaceDraft } });

export const decide = (planId: number, planItemId: number, body: DecisionRequest): Promise<DecisionResponse> =>
  apiRequest<DecisionResponse>(`/monthly-plans/${planId}/items/${planItemId}/decisions`, { method: "POST", body });

export const finalize = (planId: number, expectedVersion: number): Promise<SavedPlanDetail> =>
  apiRequest<SavedPlanDetail>(`/monthly-plans/${planId}/finalize`, { method: "POST", body: { expectedVersion } });

export const getItemHistory = (planId: number, planItemId: number): Promise<PlanDecisionRecord[]> =>
  apiRequest<PlanDecisionRecord[]>(`/monthly-plans/${planId}/items/${planItemId}/decisions`);
