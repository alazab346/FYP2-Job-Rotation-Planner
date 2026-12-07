import type { PrivacyRequestAdminView, PrivacyRequestType, PrivacyRequestView } from "@job-planner/shared";
import { apiRequest } from "./http";

export const getMyPrivacyRequests = () => apiRequest<PrivacyRequestView[]>("/privacy-requests");

export const submitPrivacyRequest = (requestType: PrivacyRequestType, reason?: string) =>
  apiRequest<PrivacyRequestView>("/privacy-requests", { method: "POST", body: { requestType, reason } });

export const getAdminPrivacyRequests = () => apiRequest<PrivacyRequestAdminView[]>("/admin/privacy-requests");

export const reviewPrivacyRequest = (requestId: number, status: "approved" | "rejected" | "completed", reviewNote?: string) =>
  apiRequest<PrivacyRequestAdminView>(`/admin/privacy-requests/${requestId}`, { method: "PATCH", body: { status, reviewNote } });
