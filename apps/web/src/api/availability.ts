// Employee availability (FR-30) through the real API or the in-browser mock.
import type { EmployeeAvailability } from "@job-planner/shared";
import { authMode } from "./auth";
import { apiRequest } from "./http";
import * as mock from "./mock/server";

const real = authMode === "api";

export const getAvailability = (period: string): Promise<EmployeeAvailability[]> =>
  real ? apiRequest<EmployeeAvailability[]>(`/availability/${period}`) : mock.getAvailability(period);

export const saveAvailability = (
  period: string,
  entries: { employeeId: number; shiftIdentifier: string; availabilityStatus: string }[],
): Promise<EmployeeAvailability[]> =>
  real
    ? apiRequest<EmployeeAvailability[]>(`/availability/${period}`, { method: "PUT", body: entries })
    : mock.saveAvailability(period, entries);
