// Operational need (FR-26) through the real API or the in-browser mock.
import type { OperationalNeed } from "@job-planner/shared";
import { authMode } from "./auth";
import { apiRequest } from "./http";
import * as mock from "./mock/server";

const real = authMode === "api";

export const getOperationalNeeds = (period: string): Promise<OperationalNeed[]> =>
  real ? apiRequest<OperationalNeed[]>(`/operational-needs/${period}`) : mock.getOperationalNeeds(period);

export const saveOperationalNeeds = (
  period: string,
  entries: { processId: number; needLevel: number }[],
): Promise<OperationalNeed[]> =>
  real
    ? apiRequest<OperationalNeed[]>(`/operational-needs/${period}`, { method: "PUT", body: entries })
    : mock.saveOperationalNeeds(period, entries);
