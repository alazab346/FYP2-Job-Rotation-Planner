// Employee–process eligibility (FR-30) through the real API or the in-browser mock.
import type { EmployeeProcessEligibility } from "@job-planner/shared";
import { authMode } from "./auth";
import { apiRequest } from "./http";
import * as mock from "./mock/server";

const real = authMode === "api";

export const getEligibility = (): Promise<EmployeeProcessEligibility[]> =>
  real ? apiRequest<EmployeeProcessEligibility[]>("/eligibility") : mock.getEligibility();

export const setEligibility = (
  employeeId: number,
  processId: number,
  eligibilityType: string,
  status: string,
): Promise<EmployeeProcessEligibility> =>
  real
    ? apiRequest(`/eligibility/${employeeId}/${processId}`, {
        method: "PUT",
        body: { eligibilityType, status },
      })
    : mock.setEligibility(employeeId, processId, eligibilityType, status);
