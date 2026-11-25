// Live dashboard figures (FR-45) through the real API. Mock mode shows the illustrative dashboard instead.
import type { AnalyticsOverview } from "@job-planner/shared";
import { apiRequest } from "./http";

export const getOverview = (period: string): Promise<AnalyticsOverview> => apiRequest<AnalyticsOverview>(`/analytics/overview?period=${period}`);
