// TanStack Query hooks: the only way pages read or change server data.
import { useMutation, useQuery, useQueryClient, type QueryKey } from "@tanstack/react-query";
import { fetchHealth } from "./client";
import * as api from "./mock/server";
import * as masterData from "./master-data";
import * as operationalNeeds from "./operational-needs";
import * as scoringConfigurations from "./scoring-configurations";
import * as constraintRules from "./constraint-rules";
import * as availability from "./availability";
import * as eligibility from "./eligibility";
import * as analysis from "./analysis";
import * as users from "./users";
import * as competency from "./competency";
import * as permissions from "./permissions";
import * as account from "./account";
import * as planning from "./mock/planning";
import * as monthlyPlans from "./monthly-plans";
import * as executionApi from "./execution";
import * as dashboard from "./dashboard";
import * as reports from "./reports";
import * as selfService from "./self-service";
import * as privacyApi from "./privacy-requests";
import { authMode, getAuthOptions } from "./auth";
import type { DateRange } from "@/lib/date-range";
import type { SavedPlanStatus } from "@job-planner/shared";
import type { DecisionRequest, ExecutionDetailsRequest, ExecutionStatusRequest, ReassessmentRequest, StartTrackingRequest } from "@job-planner/shared";

export const queryKeys = {
  health: ["health"] as const,
  departments: ["departments"] as const,
  processes: ["processes"] as const,
  workstations: ["workstations"] as const,
  employees: ["employees"] as const,
  competencies: ["competencies"] as const,
  roles: ["roles"] as const,
  permissions: ["permissions"] as const,
  account: ["account"] as const,
  users: ["users"] as const,
  operationalNeeds: (period: string) => ["operational-needs", period] as const,
  scoringConfigurations: ["scoring-configurations"] as const,
  constraintRules: ["constraint-rules"] as const,
  availability: (period: string) => ["availability", period] as const,
  eligibility: ["eligibility"] as const,
  assessments: ["assessments"] as const,
  planningSettings: ["planning-settings"] as const,
  coverage: (period: string) => ["coverage", period] as const,
  skillGapReport: ["analysis", "skill-gaps"] as const,
  coverageReport: (period: string) => ["analysis", "coverage", period] as const,
  planPreview: (period: string) => ["planning-preview", period] as const,
  plan: (period: string) => ["plan", period] as const,
  savedPlans: (period: string) => ["monthly-plans", "list", period] as const,
  savedPlan: (planId: number) => ["monthly-plans", "detail", planId] as const,
  itemHistory: (planId: number, planItemId: number) => ["monthly-plans", "history", planId, planItemId] as const,
  executionPlan: (period: string) => ["execution-live", period] as const,
  executionEvents: (executionRecordId: number) => ["execution-live", "events", executionRecordId] as const,
  overview: (period: string) => ["dashboard", period] as const,
  reportPlan: (period: string) => ["report-plan", period] as const,
  reportCoverage: (period: string) => ["report-coverage", period] as const,
  execution: (period: string) => ["execution", period] as const,
  progress: ["progress"] as const,
  me: (employeeId: number | null) => ["me", employeeId] as const,
  privacyRequests: ["privacy-requests"] as const,
  adminPrivacyRequests: ["admin-privacy-requests"] as const,
};

/** Real request to the Express API (GET /api/health). */
export function useApiHealth() {
  return useQuery({
    queryKey: queryKeys.health,
    queryFn: fetchHealth,
    retry: false,
    refetchInterval: 30_000,
  });
}

// ---------------------------------------------------------------- reads

export const useDepartments = () => useQuery({ queryKey: queryKeys.departments, queryFn: masterData.getDepartments });
export const useProcesses = () => useQuery({ queryKey: queryKeys.processes, queryFn: masterData.getProcesses });
export const useWorkstations = () => useQuery({ queryKey: queryKeys.workstations, queryFn: masterData.getWorkstations });
export const useEmployees = () => useQuery({ queryKey: queryKeys.employees, queryFn: masterData.getEmployees });
/** Historical competency levels on a date; nothing is fetched while `asOf` is null. */
export const useCompetencySnapshot = (asOf: string | null) =>
  useQuery({ queryKey: [...queryKeys.competencies, "snapshot", asOf], queryFn: () => competency.getCompetencySnapshot(asOf!), enabled: asOf !== null, retry: false });
export const useCompetencies = (enabled = true) => useQuery({ queryKey: queryKeys.competencies, queryFn: competency.getCompetencies, enabled });
export const useRoles = () => useQuery({ queryKey: queryKeys.roles, queryFn: users.getRoles, staleTime: Infinity });
export const useUsers = () => useQuery({ queryKey: queryKeys.users, queryFn: users.getUsers });

// ---------------------------------------------------------------- writes

/** A mutation that refreshes the given queries when it succeeds. */
function useInvalidatingMutation<TVariables, TResult>(
  mutationFn: (variables: TVariables) => Promise<TResult>,
  keys: QueryKey[],
) {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn,
    onSuccess: () => Promise.all(keys.map((queryKey) => queryClient.invalidateQueries({ queryKey }))),
  });
}

type Update<T> = { id: number; input: T };
type StatusChange = { id: number; isActive: boolean };

export const useSaveDepartment = () =>
  useInvalidatingMutation(
    ({ id, input }: Partial<Update<api.DepartmentInput>> & { input: api.DepartmentInput }) =>
      id ? masterData.updateDepartment(id, input) : masterData.createDepartment(input),
    [queryKeys.departments],
  );
export const useSetDepartmentActive = () =>
  useInvalidatingMutation(({ id, isActive }: StatusChange) => masterData.setDepartmentActive(id, isActive), [queryKeys.departments]);

export const useSaveEmployee = () =>
  useInvalidatingMutation(
    ({ id, input }: Partial<Update<api.EmployeeInput>> & { input: api.EmployeeInput }) =>
      id ? masterData.updateEmployee(id, input) : masterData.createEmployee(input),
    [queryKeys.employees],
  );
export const useSetEmployeeActive = () =>
  useInvalidatingMutation(({ id, isActive }: StatusChange) => masterData.setEmployeeActive(id, isActive), [queryKeys.employees]);

export const useSaveProcess = () =>
  useInvalidatingMutation(
    ({ id, input }: Partial<Update<api.ProcessInput>> & { input: api.ProcessInput }) =>
      id ? masterData.updateProcess(id, input) : masterData.createProcess(input),
    [queryKeys.processes],
  );
export const useSetProcessActive = () =>
  useInvalidatingMutation(({ id, isActive }: StatusChange) => masterData.setProcessActive(id, isActive), [queryKeys.processes]);

export const useSaveWorkstation = () =>
  useInvalidatingMutation(
    ({ id, input }: Partial<Update<api.WorkstationInput>> & { input: api.WorkstationInput }) =>
      id ? masterData.updateWorkstation(id, input) : masterData.createWorkstation(input),
    [queryKeys.workstations],
  );
export const useSetWorkstationActive = () =>
  useInvalidatingMutation(
    ({ id, isActive }: StatusChange) => masterData.setWorkstationActive(id, isActive),
    [queryKeys.workstations],
  );

// Account changes can link/unlink employee records, so both lists refresh.
export const useCreateUser = () =>
  useInvalidatingMutation((input: api.UserCreateInput) => users.createUser(input), [queryKeys.users, queryKeys.employees]);
export const useUpdateUser = () =>
  useInvalidatingMutation(
    ({ id, input, actingUserId }: Update<api.UserUpdateInput> & { actingUserId: number }) =>
      users.updateUser(id, input, actingUserId),
    [queryKeys.users, queryKeys.employees],
  );
export const useSetUserActive = () =>
  useInvalidatingMutation(
    ({ id, isActive, actingUserId }: StatusChange & { actingUserId: number }) =>
      users.setUserActive(id, isActive, actingUserId),
    [queryKeys.users],
  );
export const useRegisterEmployee = () =>
  useInvalidatingMutation((input: api.RegistrationInput) => users.registerEmployee(input), [queryKeys.users, queryKeys.employees]);

// ---------------------------------------------------------------- planning inputs (FR-26, FR-27, FR-30)

export const useOperationalNeeds = (period: string) =>
  useQuery({ queryKey: queryKeys.operationalNeeds(period), queryFn: () => operationalNeeds.getOperationalNeeds(period) });
export function useSaveOperationalNeeds(period: string) {
  return useInvalidatingMutation(
    (entries: { processId: number; needLevel: number }[]) => operationalNeeds.saveOperationalNeeds(period, entries),
    [queryKeys.operationalNeeds(period)],
  );
}

export const useScoringConfigurations = () =>
  useQuery({ queryKey: queryKeys.scoringConfigurations, queryFn: scoringConfigurations.getScoringConfigurations });
export const useCreateScoringConfiguration = () =>
  useInvalidatingMutation(
    (input: scoringConfigurations.ScoringInput) => scoringConfigurations.createScoringConfiguration(input),
    [queryKeys.scoringConfigurations],
  );

export const useConstraintRules = () =>
  useQuery({ queryKey: queryKeys.constraintRules, queryFn: constraintRules.getConstraintRules });
export const useUpdateConstraintRule = () =>
  useInvalidatingMutation(
    ({ id, input }: { id: number; input: Parameters<typeof constraintRules.updateConstraintRule>[1] }) =>
      constraintRules.updateConstraintRule(id, input),
    [queryKeys.constraintRules],
  );

export const useAvailability = (period: string) =>
  useQuery({ queryKey: queryKeys.availability(period), queryFn: () => availability.getAvailability(period) });
export function useSaveAvailability(period: string) {
  return useInvalidatingMutation(
    (entries: Parameters<typeof availability.saveAvailability>[1]) => availability.saveAvailability(period, entries),
    [queryKeys.availability(period)],
  );
}

export const useEligibility = () => useQuery({ queryKey: queryKeys.eligibility, queryFn: eligibility.getEligibility });
export const useSetEligibility = () =>
  useInvalidatingMutation(
    ({ employeeId, processId, eligibilityType, status }: { employeeId: number; processId: number; eligibilityType: string; status: string }) =>
      eligibility.setEligibility(employeeId, processId, eligibilityType, status),
    [queryKeys.eligibility],
  );

// ---------------------------------------------------------------- competency (FR-18 to FR-22)

export const useAssessments = () => useQuery({ queryKey: queryKeys.assessments, queryFn: competency.getAssessments });
export const useSetTargetLevel = () =>
  useInvalidatingMutation(
    ({ employeeId, processId, targetLevel }: { employeeId: number; processId: number; targetLevel: number }) =>
      competency.setTargetLevel(employeeId, processId, targetLevel),
    [queryKeys.competencies, ["analysis"], ["planning-preview"]],
  );
export const useRecordAssessment = () =>
  useInvalidatingMutation(
    ({ input, assessedByUserId }: { input: api.AssessmentInput; assessedByUserId: number }) =>
      competency.recordAssessment(input, assessedByUserId),
    // FR-40: a new level changes gaps, coverage and the execution view.
    [queryKeys.competencies, queryKeys.assessments, ["coverage"], ["execution"], ["progress"], ["analysis"], ["planning-preview"]],
  );

// ---------------------------------------------------------------- gap & coverage (FR-23 to FR-25)

/** Public sign-in options (self-registration on or off); fetched before anyone signs in. */
export const useAuthOptions = () => useQuery({ queryKey: ["auth-options"], queryFn: getAuthOptions, staleTime: 5 * 60_000, retry: false });

export const usePlanningSettings = () =>
  useQuery({ queryKey: queryKeys.planningSettings, queryFn: selfService.getPlanningSettings, retry: false });
/** Coverage depends on competencies, availability and processes: refetched whenever it is shown. */
export const useCoverage = (period: string) =>
  useQuery({ queryKey: queryKeys.coverage(period), queryFn: () => api.getCoverage(period), staleTime: 0 });

// Planning engine (packages/planner-engine): calculated on every read, never stored.
export const useSkillGapReport = () =>
  useQuery({ queryKey: queryKeys.skillGapReport, queryFn: analysis.getSkillGapReport, staleTime: 0, retry: false });
export const useCoverageReport = (period: string) =>
  useQuery({ queryKey: queryKeys.coverageReport(period), queryFn: () => analysis.getCoverageReport(period), staleTime: 0, retry: false });
export const usePlanPreview = (period: string) =>
  useQuery({ queryKey: queryKeys.planPreview(period), queryFn: () => analysis.getPlanPreview(period), staleTime: 0, retry: false });

// ---------------------------------------------------------------- monthly planning (FR-29 to FR-38, FR-44)

export const usePlan = (period: string) =>
  useQuery({ queryKey: queryKeys.plan(period), queryFn: () => planning.getPlan(period), staleTime: 0 });
export const useGeneratePlan = (period: string) =>
  useInvalidatingMutation(() => planning.generatePlan(period), [queryKeys.plan(period)]);
export const useDecide = (period: string) =>
  useInvalidatingMutation(
    ({ input, userId }: { input: planning.DecisionInput; userId: number }) => planning.decide(input, userId),
    [queryKeys.plan(period)],
  );
export const useClearDecision = (period: string) =>
  useInvalidatingMutation((planItemId: number) => planning.clearDecision(planItemId), [queryKeys.plan(period)]);

// ---------------------------------------------------------------- saved monthly plans (API mode, FR-34 to FR-38)

export const useSavedPlans = (period: string) =>
  useQuery({ queryKey: queryKeys.savedPlans(period), queryFn: () => monthlyPlans.listPlans(period), staleTime: 0 });
/**
 * Months that already have a saved plan, for the period selectors (API mode only). A user who may not list plans, or
 * an unreachable API, simply gets no extra months.
 */
export const useSavedPlanPeriods = (status?: SavedPlanStatus, enabled = true): string[] =>
  useQuery({
    queryKey: ["monthly-plans", "periods", status ?? "any"],
    queryFn: () => monthlyPlans.listPlanPeriods(status).catch(() => [] as string[]),
    enabled: authMode === "api" && enabled,
    staleTime: 30_000,
  }).data ?? [];
export const useSavedPlan = (planId: number | null) =>
  useQuery({ queryKey: queryKeys.savedPlan(planId ?? 0), queryFn: () => monthlyPlans.getPlan(planId!), enabled: planId !== null, staleTime: 0 });
export const useItemHistory = (planId: number, planItemId: number) =>
  useQuery({ queryKey: queryKeys.itemHistory(planId, planItemId), queryFn: () => monthlyPlans.getItemHistory(planId, planItemId), staleTime: 0 });

/** Workflow writes refresh every saved-plan query on success and on error (a 409 means the data moved on). */
function useWorkflowMutation<TVariables, TResult>(mutationFn: (variables: TVariables) => Promise<TResult>) {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn,
    onSettled: () => Promise.all([["monthly-plans"], ["report-plan"], ["dashboard"], ["execution-live"], ["me"]].map((queryKey) => queryClient.invalidateQueries({ queryKey }))),
  });
}
export const useGenerateDraft = (period: string) => useWorkflowMutation((replaceDraft: boolean) => monthlyPlans.generateDraft(period, replaceDraft));
export const useDecideItem = (planId: number) =>
  useWorkflowMutation(({ planItemId, body }: { planItemId: number; body: DecisionRequest }) => monthlyPlans.decide(planId, planItemId, body));
export const useFinalizePlan = (planId: number) => useWorkflowMutation((expectedVersion: number) => monthlyPlans.finalize(planId, expectedVersion));

// ---------------------------------------------------------------- execution & reassessment, API mode (FR-39, FR-40)

export const useExecutionPlan = (period: string) =>
  useQuery({ queryKey: queryKeys.executionPlan(period), queryFn: () => executionApi.getExecutionPlan(period), staleTime: 0, retry: false });
export const useExecutionEvents = (executionRecordId: number) =>
  useQuery({ queryKey: queryKeys.executionEvents(executionRecordId), queryFn: () => executionApi.getEvents(executionRecordId), staleTime: 0 });

/** Execution writes refresh execution, dashboard and employee views on success and on error (a 409 means the data moved on). */
function useExecutionMutation<TVariables, TResult>(mutationFn: (variables: TVariables) => Promise<TResult>, extra: QueryKey[] = []) {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn,
    onSettled: () =>
      Promise.all([["execution-live"], ["dashboard"], ["me"], ["progress"], ...extra].map((queryKey) => queryClient.invalidateQueries({ queryKey }))),
  });
}
export const useStartTracking = () => useExecutionMutation((body: StartTrackingRequest) => executionApi.startTracking(body));
export const useChangeExecutionStatus = () =>
  useExecutionMutation(({ id, body }: { id: number; body: ExecutionStatusRequest }) => executionApi.changeStatus(id, body));
export const useUpdateExecutionDetails = () =>
  useExecutionMutation(({ id, body }: { id: number; body: ExecutionDetailsRequest }) => executionApi.updateDetails(id, body));
/** A reassessment changes the current level: gaps, coverage, the matrix and the next plan preview all refresh (FR-40). */
export const useReassess = () =>
  useExecutionMutation(({ id, body }: { id: number; body: ReassessmentRequest }) => executionApi.reassess(id, body), [
    queryKeys.competencies,
    queryKeys.assessments,
    ["analysis"],
    ["planning-preview"],
    ["report-coverage"],
  ]);

// ---------------------------------------------------------------- dashboard & reports (FR-41 to FR-45)

export const useOverview = (period: string, enabled = true) =>
  useQuery({ queryKey: queryKeys.overview(period), queryFn: () => dashboard.getOverview(period), staleTime: 0, retry: false, enabled });
export const useReportPlan = (period: string) =>
  useQuery({ queryKey: queryKeys.reportPlan(period), queryFn: () => reports.getReportPlan(period), staleTime: 0, retry: false });
export const useReportCoverage = (period: string, enabled = true) =>
  useQuery({ queryKey: queryKeys.reportCoverage(period), queryFn: () => reports.getReportCoverage(period), staleTime: 0, retry: false, enabled });

// ---------------------------------------------------------------- execution, mock mode (FR-39, FR-40)

export const useExecution = (period: string) =>
  useQuery({ queryKey: queryKeys.execution(period), queryFn: () => planning.getExecution(period), staleTime: 0 });
export const useSetExecutionStatus = (period: string) =>
  useInvalidatingMutation(
    ({ planItemId, status }: { planItemId: number; status: Parameters<typeof planning.setExecutionStatus>[1] }) =>
      planning.setExecutionStatus(planItemId, status),
    [queryKeys.execution(period), queryKeys.plan(period)],
  );

// ---------------------------------------------------------------- progress (FR-45)

/** Progress over time; `range` is a month range ("YYYY-MM"), or none for the default window. */
export const useProgress = (range?: DateRange | null) =>
  useQuery({ queryKey: [...queryKeys.progress, range?.from ?? "default", range?.to ?? "default"], queryFn: () => selfService.getProgress(range), staleTime: 0, retry: false });

// ---------------------------------------------------------------- employee self-service (FR-11 to FR-17)
// The signed-in employee's id comes from the session; the real API reads it from the JWT.

export const useMyProfile = (employeeId: number | null) =>
  useQuery({ queryKey: [...queryKeys.me(employeeId), "profile"], queryFn: () => selfService.getMyProfile(employeeId) });
export const useUpdateMyProfile = (employeeId: number | null) =>
  useInvalidatingMutation(
    (input: { contactPhone: string; contactEmail: string }) => selfService.updateMyProfile(employeeId, input),
    [[...queryKeys.me(employeeId), "profile"]],
  );
export const useMyCompetencies = (employeeId: number | null) =>
  useQuery({ queryKey: [...queryKeys.me(employeeId), "competencies"], queryFn: () => competency.getMyCompetencies(employeeId), staleTime: 0 });
export const useMyAssessments = (employeeId: number | null) =>
  useQuery({ queryKey: [...queryKeys.me(employeeId), "assessments"], queryFn: () => competency.getMyAssessments(employeeId), staleTime: 0 });
export const useMyActions = (employeeId: number | null) =>
  useQuery({ queryKey: [...queryKeys.me(employeeId), "actions"], queryFn: () => selfService.getMyActions(employeeId), staleTime: 0 });

// ---------------------------------------------------------------- roles & permissions (D-34)

export const usePermissions = () => useQuery({ queryKey: queryKeys.permissions, queryFn: permissions.getPermissions });
export const useSaveRolePermissions = () =>
  useInvalidatingMutation(
    ({ roleId, permissionKeys }: { roleId: number; permissionKeys: import("@job-planner/shared").PermissionKey[] }) =>
      permissions.saveRolePermissions(roleId, permissionKeys),
    [queryKeys.permissions],
  );

// ---------------------------------------------------------------- my account & passwords (D-35)

export const useAccount = () => useQuery({ queryKey: queryKeys.account, queryFn: account.getAccount });
export const useUpdateAccount = () =>
  useInvalidatingMutation((input: account.ProfileUpdate) => account.updateAccount(input), [queryKeys.account, queryKeys.users]);
export const useChangePassword = () =>
  useMutation({
    mutationFn: ({ currentPassword, newPassword }: { currentPassword: string; newPassword: string }) =>
      account.changePassword(currentPassword, newPassword),
  });
export const useResetUserPassword = () =>
  useInvalidatingMutation(
    ({ id, newPassword }: { id: number; newPassword: string }) => users.resetUserPassword(id, newPassword),
    [queryKeys.users],
  );
export const useDeletionCheck = (id: number | null) =>
  useQuery({ queryKey: ["users", id, "deletion-check"], queryFn: () => users.getDeletionCheck(id!), enabled: id !== null, staleTime: 0 });
export const useDeleteUser = () =>
  useInvalidatingMutation((id: number) => users.deleteUser(id), [queryKeys.users, queryKeys.employees]);

// ---------------------------------------------------------------- privacy requests (compliance)

export const useMyPrivacyRequests = () =>
  useQuery({ queryKey: queryKeys.privacyRequests, queryFn: privacyApi.getMyPrivacyRequests });
export const useSubmitPrivacyRequest = () =>
  useInvalidatingMutation(
    ({ requestType, reason }: { requestType: import("@job-planner/shared").PrivacyRequestType; reason?: string }) =>
      privacyApi.submitPrivacyRequest(requestType, reason),
    [queryKeys.privacyRequests],
  );
export const useAdminPrivacyRequests = (enabled = true) =>
  useQuery({ queryKey: queryKeys.adminPrivacyRequests, queryFn: privacyApi.getAdminPrivacyRequests, enabled });
export const useReviewPrivacyRequest = () =>
  useInvalidatingMutation(
    ({ requestId, status, reviewNote }: { requestId: number; status: "approved" | "rejected" | "completed"; reviewNote?: string }) =>
      privacyApi.reviewPrivacyRequest(requestId, status, reviewNote),
    [queryKeys.adminPrivacyRequests, queryKeys.privacyRequests],
  );
