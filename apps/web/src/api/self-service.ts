// Employee self-service and progress data through the real API, or the in-browser mock when VITE_AUTH_MODE=mock.
// Both modes return the same shapes, so the pages do not change.
import type { MyActionView, MyProfileView, PlanningSettingsView, ProgressReport } from "@job-planner/shared";
import { authMode } from "./auth";
import { apiRequest } from "./http";
import type { DateRange } from "@/lib/date-range";
import { realTodayIso, setReferenceDate } from "@/lib/period";
import * as mockPlanning from "./mock/planning";
import * as mockServer from "./mock/server";

const real = authMode === "api";

/** FR-20, FR-21: own accepted actions (real API: finalised plans only, X-10). */
export const getMyActions = (employeeId: number | null): Promise<MyActionView[]> =>
  real ? apiRequest<MyActionView[]>("/me/actions") : mockPlanning.getMyActions(employeeId);

/** FR-11, FR-12: own profile; contact details are the own account's email and phone. */
export const getMyProfile = (employeeId: number | null): Promise<MyProfileView> =>
  real ? apiRequest<MyProfileView>("/me/profile") : mockServer.getMyProfile(employeeId);

export const updateMyProfile = (employeeId: number | null, input: { contactPhone: string; contactEmail: string }): Promise<MyProfileView> =>
  real ? apiRequest<MyProfileView>("/me/profile", { method: "PATCH", body: input }) : mockServer.updateMyProfile(employeeId, input);

/**
 * Planning settings plus the business date. Loading them also applies the server's demonstration date (if any) to the
 * period helpers, so month defaults and date limits follow it from the first render. Mock mode never has one.
 */
export async function getPlanningSettings(): Promise<PlanningSettingsView> {
  if (!real) {
    setReferenceDate(null);
    return { ...(await mockServer.getPlanningSettings()), businessDate: realTodayIso(), demonstrationMode: false };
  }
  const settings = await apiRequest<PlanningSettingsView>("/planning-settings");
  setReferenceDate(settings.demonstrationMode ? settings.businessDate : null);
  return settings;
}

/** FR-45: progress over time (real API: reconstructed from the assessment history and evaluated by the engine). */
export async function getProgress(range?: DateRange | null): Promise<ProgressReport> {
  if (real) return apiRequest<ProgressReport>(range ? `/analytics/progress?from=${range.from}&to=${range.to}` : "/analytics/progress");
  const report = await mockPlanning.getProgress(range?.from);
  return range ? { ...report, months: report.months.filter((m) => m.period <= range.to) } : report;
}
