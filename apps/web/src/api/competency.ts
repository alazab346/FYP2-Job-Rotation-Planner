// Competency matrix and assessments (FR-13, FR-14, FR-16, FR-18 to FR-22)
// through the real API, or the in-browser mock when VITE_AUTH_MODE=mock.
import type { Competency, CompetencyAssessment } from "@job-planner/shared";
import { authMode } from "./auth";
import { apiRequest } from "./http";
import * as mock from "./mock/server";
import type { AssessmentInput, AssessmentView, MyAssessment, MyCompetency } from "./mock/server";

const real = authMode === "api";

export const getCompetencies = () => (real ? apiRequest<Competency[]>("/competencies") : mock.getCompetencies());

export const setTargetLevel = (employeeId: number, processId: number, targetLevel: number) =>
  real
    ? apiRequest<Competency>(`/competencies/${employeeId}/${processId}/target`, { method: "PUT", body: { targetLevel } })
    : mock.setTargetLevel(employeeId, processId, targetLevel);

/** Newest first. The API pages this list; the screens show the latest 2000. */
export const getAssessments = () =>
  real ? apiRequest<AssessmentView[]>("/assessments?limit=2000") : mock.getAssessments();

/** The server records the signed-in supervisor as assessor; `assessedByUserId` is only used by the mock. */
export const recordAssessment = (input: AssessmentInput, assessedByUserId: number) =>
  real
    ? apiRequest<CompetencyAssessment>("/assessments", { method: "POST", body: input })
    : mock.recordAssessment(input, assessedByUserId);

export const getMyCompetencies = (employeeId: number | null) =>
  real ? apiRequest<MyCompetency[]>("/me/competencies") : mock.getMyCompetencies(employeeId);

export const getMyAssessments = (employeeId: number | null) =>
  real ? apiRequest<MyAssessment[]>("/me/assessments") : mock.getMyAssessments(employeeId);
