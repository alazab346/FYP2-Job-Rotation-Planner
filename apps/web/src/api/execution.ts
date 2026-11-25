// Execution tracking and reassessment (FR-39, FR-40) through the real API. Only the API-mode execution page uses
// this module; mock mode keeps its in-browser demo (api/mock/planning.ts).
import type {
  ExecutionDetailsRequest,
  ExecutionEventRecord,
  ExecutionItem,
  ExecutionPlanView,
  ExecutionStatusRequest,
  ReassessmentRequest,
  ReassessmentResponse,
  StartTrackingRequest,
} from "@job-planner/shared";
import { apiRequest } from "./http";

export const getExecutionPlan = (period: string): Promise<ExecutionPlanView> => apiRequest<ExecutionPlanView>(`/execution?period=${period}`);

export const startTracking = (body: StartTrackingRequest): Promise<ExecutionItem> =>
  apiRequest<ExecutionItem>("/execution-records", { method: "POST", body });

export const changeStatus = (executionRecordId: number, body: ExecutionStatusRequest): Promise<ExecutionItem> =>
  apiRequest<ExecutionItem>(`/execution-records/${executionRecordId}/status`, { method: "PATCH", body });

export const updateDetails = (executionRecordId: number, body: ExecutionDetailsRequest): Promise<ExecutionItem> =>
  apiRequest<ExecutionItem>(`/execution-records/${executionRecordId}`, { method: "PATCH", body });

export const getEvents = (executionRecordId: number): Promise<ExecutionEventRecord[]> =>
  apiRequest<ExecutionEventRecord[]>(`/execution-records/${executionRecordId}/events`);

export const reassess = (executionRecordId: number, body: ReassessmentRequest): Promise<ReassessmentResponse> =>
  apiRequest<ReassessmentResponse>(`/execution-records/${executionRecordId}/reassessment`, { method: "POST", body });
