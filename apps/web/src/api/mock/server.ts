// Mock backend. Each function mirrors a future REST endpoint, so when the
// Express API exists only src/api/ changes and the pages stay the same.
// The mock "database" lives in memory: changes reset when the page reloads.

import type {
  AppUser,
  Competency,
  CompetencyAssessment,
  CompetencyLevel,
  ConstraintRule,
  EmployeeAvailability,
  EmployeeProcessEligibility,
  NormalizationMethod,
  OperationalNeed,
  PlanningPeriod,
  ScoringConfiguration,
  Department,
  Employee,
  Process,
  SessionUser,
  Workstation,
} from "@job-planner/shared";
import {
  assessments,
  availability,
  employeeContacts,
  competencies,
  constraintRules,
  eligibility,
  operationalNeeds,
  planningSettings,
  scoringConfigurations,
  departments,
  employees,
  accountDefaults,
  passwords,
  processes,
  roles,
  userDisplayNames,
  users,
  workstations,
} from "./data";
import { todayIso } from "@/lib/period";
import { DEFAULT_ROLE_PERMISSIONS } from "@/lib/permissions";

const LATENCY_MS = 250;

function respond<T>(value: T): Promise<T> {
  // structuredClone so callers can't mutate the mock "database"
  return new Promise((resolve) => setTimeout(() => resolve(structuredClone(value)), LATENCY_MS));
}

function fail(message: string): Promise<never> {
  return new Promise((_, reject) => setTimeout(() => reject(new Error(message)), LATENCY_MS));
}

const nextId = <T>(rows: T[], key: keyof T) => Math.max(0, ...rows.map((r) => Number(r[key]))) + 1;
const sameName = (a: string, b: string) => a.trim().toLowerCase() === b.trim().toLowerCase();

// ---------------------------------------------------------------- auth

/** POST /api/auth/login */
export function login(loginIdentifier: string, password: string): Promise<SessionUser> {
  const user = users.find((u) => u.loginIdentifier === loginIdentifier.trim().toLowerCase());
  if (!password || !user || passwords[user.userId] !== password) return fail("Invalid login ID or password.");
  if (user.accountStatus !== "active") return fail("This account is deactivated.");

  const role = roles.find((r) => r.roleId === user.roleId)!.roleName;
  const employee = employees.find((e) => e.userId === user.userId) ?? null;

  return respond({
    userId: user.userId,
    loginIdentifier: user.loginIdentifier,
    role,
    displayName: employee?.name ?? userDisplayNames[user.userId] ?? user.loginIdentifier,
    employeeId: employee?.employeeId ?? null,
    permissions: DEFAULT_ROLE_PERMISSIONS[role],
    fullName: user.fullName,
    email: user.email,
    mustChangePassword: false,
  });
}

// ---------------------------------------------------------------- reads

/** GET /api/departments */
export const getDepartments = (): Promise<Department[]> => respond(departments);
/** GET /api/processes */
export const getProcesses = (): Promise<Process[]> => respond(processes);
/** GET /api/workstations */
export const getWorkstations = (): Promise<Workstation[]> => respond(workstations);
/** GET /api/employees */
export const getEmployees = (): Promise<Employee[]> => respond(employees);
/** GET /api/roles */
export const getRoles = () => respond(roles);
/** GET /api/users (never includes passwords) */
export const getUsers = (): Promise<AppUser[]> => respond(users);
/** GET /api/competencies */
export const getCompetencies = (): Promise<Competency[]> => respond(competencies);

// ---------------------------------------------------------------- departments (FR-5)

export interface DepartmentInput {
  name: string;
}

/** POST /api/departments */
export function createDepartment(input: DepartmentInput): Promise<Department> {
  if (departments.some((d) => sameName(d.name, input.name))) return fail("A department with this name already exists.");
  const row: Department = {
    departmentId: nextId(departments, "departmentId"),
    name: input.name.trim(),
    dataOrigin: "synthetic",
    isActive: true,
  };
  departments.push(row);
  return respond(row);
}

/** PATCH /api/departments/:id */
export function updateDepartment(id: number, input: DepartmentInput): Promise<Department> {
  const row = departments.find((d) => d.departmentId === id);
  if (!row) return fail("Department not found.");
  if (departments.some((d) => d.departmentId !== id && sameName(d.name, input.name)))
    return fail("A department with this name already exists.");
  row.name = input.name.trim();
  return respond(row);
}

/** PATCH /api/departments/:id/status */
export function setDepartmentActive(id: number, isActive: boolean): Promise<Department> {
  const row = departments.find((d) => d.departmentId === id);
  if (!row) return fail("Department not found.");
  if (!isActive) {
    const activeEmployees = employees.filter((e) => e.departmentId === id && e.isActive).length;
    const activeProcesses = processes.filter((p) => p.departmentId === id && p.isActive).length;
    if (activeEmployees || activeProcesses)
      return fail(
        `Deactivate or move its ${activeEmployees} active employee(s) and ${activeProcesses} active process(es) first.`,
      );
  }
  row.isActive = isActive;
  return respond(row);
}

// ---------------------------------------------------------------- employees (FR-6)

export interface EmployeeInput {
  name: string;
  departmentId: number;
}

function checkActiveDepartment(departmentId: number): string | null {
  const department = departments.find((d) => d.departmentId === departmentId);
  if (!department) return "Department not found.";
  if (!department.isActive) return "The selected department is inactive.";
  return null;
}

/** POST /api/employees */
export function createEmployee(input: EmployeeInput): Promise<Employee> {
  const problem = checkActiveDepartment(input.departmentId);
  if (problem) return fail(problem);
  const row: Employee = {
    employeeId: nextId(employees, "employeeId"),
    userId: null,
    departmentId: input.departmentId,
    name: input.name.trim(),
    dataOrigin: "synthetic",
    isActive: true,
  };
  employees.push(row);
  return respond(row);
}

/** PATCH /api/employees/:id */
export function updateEmployee(id: number, input: EmployeeInput): Promise<Employee> {
  const row = employees.find((e) => e.employeeId === id);
  if (!row) return fail("Employee not found.");
  if (input.departmentId !== row.departmentId) {
    const problem = checkActiveDepartment(input.departmentId);
    if (problem) return fail(problem);
  }
  row.name = input.name.trim();
  row.departmentId = input.departmentId;
  return respond(row);
}

/** PATCH /api/employees/:id/status */
export function setEmployeeActive(id: number, isActive: boolean): Promise<Employee> {
  const row = employees.find((e) => e.employeeId === id);
  if (!row) return fail("Employee not found.");
  if (isActive) {
    const problem = checkActiveDepartment(row.departmentId);
    if (problem) return fail(`Cannot reactivate: ${problem.toLowerCase()}`);
  }
  row.isActive = isActive;
  return respond(row);
}

// ---------------------------------------------------------------- processes (FR-7, FR-9, FR-10)

export interface ProcessInput {
  name: string;
  departmentId: number;
  minQualifiedOperators: number;
  criticalityRating: number;
}

/** POST /api/processes */
export function createProcess(input: ProcessInput): Promise<Process> {
  const problem = checkActiveDepartment(input.departmentId);
  if (problem) return fail(problem);
  if (processes.some((p) => p.departmentId === input.departmentId && sameName(p.name, input.name)))
    return fail("This department already has a process with this name.");
  const row: Process = {
    processId: nextId(processes, "processId"),
    ...input,
    name: input.name.trim(),
    dataOrigin: "synthetic",
    isActive: true,
  };
  processes.push(row);
  return respond(row);
}

/** PATCH /api/processes/:id */
export function updateProcess(id: number, input: ProcessInput): Promise<Process> {
  const row = processes.find((p) => p.processId === id);
  if (!row) return fail("Process not found.");
  if (input.departmentId !== row.departmentId) {
    const problem = checkActiveDepartment(input.departmentId);
    if (problem) return fail(problem);
  }
  if (processes.some((p) => p.processId !== id && p.departmentId === input.departmentId && sameName(p.name, input.name)))
    return fail("This department already has a process with this name.");
  Object.assign(row, input, { name: input.name.trim() });
  return respond(row);
}

/** PATCH /api/processes/:id/status */
export function setProcessActive(id: number, isActive: boolean): Promise<Process> {
  const row = processes.find((p) => p.processId === id);
  if (!row) return fail("Process not found.");
  if (isActive) {
    const problem = checkActiveDepartment(row.departmentId);
    if (problem) return fail(`Cannot reactivate: ${problem.toLowerCase()}`);
  } else {
    const activeWorkstations = workstations.filter((w) => w.processId === id && w.isActive).length;
    if (activeWorkstations) return fail(`Deactivate its ${activeWorkstations} active workstation(s) first.`);
  }
  row.isActive = isActive;
  return respond(row);
}

// ---------------------------------------------------------------- workstations (FR-8)

export interface WorkstationInput {
  name: string;
  processId: number;
}

function checkActiveProcess(processId: number): string | null {
  const process = processes.find((p) => p.processId === processId);
  if (!process) return "Process not found.";
  if (!process.isActive) return "The selected process is inactive.";
  return null;
}

/** POST /api/workstations */
export function createWorkstation(input: WorkstationInput): Promise<Workstation> {
  const problem = checkActiveProcess(input.processId);
  if (problem) return fail(problem);
  if (workstations.some((w) => w.processId === input.processId && sameName(w.name, input.name)))
    return fail("This process already has a workstation with this name.");
  const row: Workstation = {
    workstationId: nextId(workstations, "workstationId"),
    processId: input.processId,
    name: input.name.trim(),
    isActive: true,
  };
  workstations.push(row);
  return respond(row);
}

/** PATCH /api/workstations/:id */
export function updateWorkstation(id: number, input: WorkstationInput): Promise<Workstation> {
  const row = workstations.find((w) => w.workstationId === id);
  if (!row) return fail("Workstation not found.");
  if (input.processId !== row.processId) {
    const problem = checkActiveProcess(input.processId);
    if (problem) return fail(problem);
  }
  if (workstations.some((w) => w.workstationId !== id && w.processId === input.processId && sameName(w.name, input.name)))
    return fail("This process already has a workstation with this name.");
  row.name = input.name.trim();
  row.processId = input.processId;
  return respond(row);
}

/** PATCH /api/workstations/:id/status */
export function setWorkstationActive(id: number, isActive: boolean): Promise<Workstation> {
  const row = workstations.find((w) => w.workstationId === id);
  if (!row) return fail("Workstation not found.");
  if (isActive) {
    const problem = checkActiveProcess(row.processId);
    if (problem) return fail(`Cannot reactivate: ${problem.toLowerCase()}`);
  }
  row.isActive = isActive;
  return respond(row);
}

// ---------------------------------------------------------------- user accounts (FR-1 to FR-4)

const LOGIN_ID_PATTERN = /^[a-z0-9._-]{3,30}$/;
const EMPLOYEE_ROLE_ID = 3;
const ADMIN_ROLE_ID = 1;

export interface ProfileInput {
  fullName?: string | null;
  email?: string | null;
  phone?: string | null;
}

export interface UserCreateInput extends ProfileInput {
  loginIdentifier: string;
  roleId: number;
  employeeId: number | null;
  password: string;
}

export interface UserUpdateInput extends ProfileInput {
  roleId: number;
  employeeId: number | null;
  /** Present only when the Login ID is being changed. */
  loginIdentifier?: string;
}

function checkLoginIdentifier(loginIdentifier: string): string | null {
  if (!LOGIN_ID_PATTERN.test(loginIdentifier)) return "Login ID must be 3–30 characters: a–z, 0–9, dot, dash or underscore.";
  if (users.some((u) => u.loginIdentifier === loginIdentifier)) return "This login ID is already taken.";
  return null;
}

/** An employee record that may be linked to `userId` (or to a new account when userId is null). */
function checkLinkableEmployee(employeeId: number, userId: number | null): string | null {
  const employee = employees.find((e) => e.employeeId === employeeId);
  if (!employee) return "Employee record not found.";
  if (!employee.isActive) return "That employee record is inactive.";
  if (employee.userId !== null && employee.userId !== userId) return "That employee already has an account.";
  return null;
}

function linkEmployee(userId: number, employeeId: number | null) {
  for (const e of employees) if (e.userId === userId) e.userId = null;
  if (employeeId !== null) employees.find((e) => e.employeeId === employeeId)!.userId = userId;
}

const activeAdmins = () => users.filter((u) => u.roleId === ADMIN_ROLE_ID && u.accountStatus === "active");

/** POST /api/users (Administrator) */
export function createUser(input: UserCreateInput): Promise<AppUser> {
  const loginIdentifier = input.loginIdentifier.trim().toLowerCase();
  const problem =
    checkLoginIdentifier(loginIdentifier) ??
    (input.roleId === EMPLOYEE_ROLE_ID && input.employeeId === null ? "An Employee account must be linked to an employee record." : null) ??
    (input.employeeId !== null ? checkLinkableEmployee(input.employeeId, null) : null);
  if (problem) return fail(problem);

  const user: AppUser = {
    userId: nextId(users, "userId"),
    roleId: input.roleId,
    loginIdentifier,
    accountStatus: "active",
    ...accountDefaults(),
  };
  users.push(user);
  passwords[user.userId] = input.password;
  linkEmployee(user.userId, input.employeeId);
  return respond(user);
}

/** PATCH /api/users/:id (Administrator): change role and linked employee; optionally rename the Login ID */
export function updateUser(id: number, input: UserUpdateInput, actingUserId: number): Promise<AppUser & { loginIdChanged?: boolean; sessionEnded?: boolean }> {
  const user = users.find((u) => u.userId === id);
  if (!user) return fail("Account not found.");
  const newLoginId = input.loginIdentifier?.trim().toLowerCase();
  const renaming = newLoginId !== undefined && newLoginId !== user.loginIdentifier;
  if (renaming) {
    const actor = users.find((u) => u.userId === actingUserId);
    if (actor?.roleId !== ADMIN_ROLE_ID) return fail("Only an Administrator can change a login ID.");
    if (!LOGIN_ID_PATTERN.test(newLoginId)) return fail("Login ID must be 3–30 characters: a–z, 0–9, dot, dash or underscore.");
    if (users.some((u) => u.userId !== id && u.loginIdentifier.toLowerCase() === newLoginId)) return fail("This login ID is already taken.");
  }
  if (input.roleId === EMPLOYEE_ROLE_ID && input.employeeId === null)
    return fail("An Employee account must be linked to an employee record.");
  if (input.employeeId !== null) {
    const problem = checkLinkableEmployee(input.employeeId, id);
    if (problem) return fail(problem);
  }
  if (user.roleId === ADMIN_ROLE_ID && input.roleId !== ADMIN_ROLE_ID) {
    if (id === actingUserId) return fail("You cannot remove your own Administrator role.");
    if (user.accountStatus === "active" && activeAdmins().length <= 1)
      return fail("At least one active Administrator is required.");
  }
  user.roleId = input.roleId;
  linkEmployee(id, input.employeeId);
  if (renaming) {
    user.loginIdentifier = newLoginId;
    return respond({ ...user, loginIdChanged: true, sessionEnded: id === actingUserId });
  }
  return respond(user);
}

/** PATCH /api/users/:id/status (Administrator) */
export function setUserActive(id: number, isActive: boolean, actingUserId: number): Promise<AppUser> {
  const user = users.find((u) => u.userId === id);
  if (!user) return fail("Account not found.");
  if (!isActive) {
    if (id === actingUserId) return fail("You cannot deactivate your own account.");
    if (user.roleId === ADMIN_ROLE_ID && activeAdmins().length <= 1)
      return fail("At least one active Administrator is required.");
  }
  user.accountStatus = isActive ? "active" : "inactive";
  return respond(user);
}

export interface RegistrationInput {
  employeeId: number;
  fullName: string;
  loginIdentifier: string;
  password: string;
}

/**
 * POST /api/auth/register (public), FR-4: an Employee links a new
 * self-service account to their EXISTING employee record. No employee
 * record is ever created here, so no duplicates.
 */
export function registerEmployee(input: RegistrationInput): Promise<{ loginIdentifier: string }> {
  const employee = employees.find((e) => e.employeeId === input.employeeId);
  // Same message for "not found" and "name mismatch", so the form can't be used to probe records.
  if (!employee || !sameName(employee.name, input.fullName))
    return fail("No employee record matches that employee number and name. Check with your administrator.");
  const loginIdentifier = input.loginIdentifier.trim().toLowerCase();
  const problem = checkLinkableEmployee(employee.employeeId, null) ?? checkLoginIdentifier(loginIdentifier);
  if (problem) return fail(problem);

  const user: AppUser = {
    userId: nextId(users, "userId"),
    roleId: EMPLOYEE_ROLE_ID,
    loginIdentifier,
    accountStatus: "active",
    ...accountDefaults(),
  };
  users.push(user);
  passwords[user.userId] = input.password;
  linkEmployee(user.userId, employee.employeeId);
  return respond({ loginIdentifier });
}

// ---------------------------------------------------------------- operational need (FR-26)

/** GET /api/operational-needs?period=YYYY-MM */
export const getOperationalNeeds = (period: PlanningPeriod): Promise<OperationalNeed[]> =>
  respond(operationalNeeds.filter((n) => n.planningPeriod === period));

/** PUT /api/operational-needs/:period (upsert one value per process) */
export function saveOperationalNeeds(
  period: PlanningPeriod,
  entries: { processId: number; needLevel: number }[],
): Promise<OperationalNeed[]> {
  if (entries.some((e) => !Number.isInteger(e.needLevel) || e.needLevel < 1 || e.needLevel > 5))
    return fail("Need levels must be whole numbers from 1 to 5.");
  for (const entry of entries) {
    const row = operationalNeeds.find((n) => n.processId === entry.processId && n.planningPeriod === period);
    if (row) row.needLevel = entry.needLevel;
    else
      operationalNeeds.push({
        operationalNeedId: nextId(operationalNeeds, "operationalNeedId"),
        processId: entry.processId,
        needLevel: entry.needLevel,
        planningPeriod: period,
      });
  }
  return getOperationalNeeds(period);
}

// ---------------------------------------------------------------- scoring configuration (FR-27, FR-28)

/** GET /api/scoring-configurations (newest first) */
export const getScoringConfigurations = (): Promise<ScoringConfiguration[]> =>
  respond(
    [...scoringConfigurations].sort(
      (a, b) => b.effectiveDate.localeCompare(a.effectiveDate) || b.configId - a.configId,
    ),
  );

export interface ScoringInput {
  skillGapWeight: number;
  backupRiskWeight: number;
  criticalityWeight: number;
  operationalNeedWeight: number;
  normalizationMethod: NormalizationMethod;
  effectiveDate: string;
}

/** POST /api/scoring-configurations: always a NEW version (candidate actions reference configId). */
export function createScoringConfiguration(input: ScoringInput): Promise<ScoringConfiguration> {
  const weights = [input.skillGapWeight, input.backupRiskWeight, input.criticalityWeight, input.operationalNeedWeight];
  if (weights.some((w) => w < 0 || w > 1)) return fail("Each weight must be between 0 and 1.");
  if (Math.abs(weights.reduce((a, b) => a + b, 0) - 1) > 0.001) return fail("The four weights must add up to 1.");
  const row: ScoringConfiguration = { configId: nextId(scoringConfigurations, "configId"), ...input };
  scoringConfigurations.push(row);
  return respond(row);
}

// ---------------------------------------------------------------- constraints + feasibility data (FR-30)

/** GET /api/constraint-rules */
export const getConstraintRules = (): Promise<ConstraintRule[]> => respond(constraintRules);

/** PATCH /api/constraint-rules/:id */
export function updateConstraintRule(
  id: number,
  input: Pick<ConstraintRule, "description" | "parameterValue" | "isActive">,
): Promise<ConstraintRule> {
  const row = constraintRules.find((r) => r.constraintId === id);
  if (!row) return fail("Constraint rule not found.");
  if (!input.description.trim()) return fail("Enter a description.");
  if (row.constraintType === "mentor_capacity" && !/^\d+$/.test(input.parameterValue.trim()))
    return fail("Trainer capacity must be a whole number from 1 to 1000 learners per trainer per month.");
  if (row.constraintType === "mentor_capacity" && (Number(input.parameterValue) < 1 || Number(input.parameterValue) > 1000))
    return fail("Trainer capacity must be a whole number from 1 to 1000 learners per trainer per month.");
  Object.assign(row, { ...input, description: input.description.trim(), parameterValue: input.parameterValue.trim() });
  return respond(row);
}

/** GET /api/availability?period=YYYY-MM */
export const getAvailability = (period: PlanningPeriod): Promise<EmployeeAvailability[]> =>
  respond(availability.filter((a) => a.planningPeriod === period));

/** PUT /api/availability/:period (upsert per employee) */
export function saveAvailability(
  period: PlanningPeriod,
  entries: { employeeId: number; shiftIdentifier: string; availabilityStatus: string }[],
): Promise<EmployeeAvailability[]> {
  for (const entry of entries) {
    const row = availability.find((a) => a.employeeId === entry.employeeId && a.planningPeriod === period);
    if (row) Object.assign(row, entry);
    else
      availability.push({ availabilityId: nextId(availability, "availabilityId"), planningPeriod: period, ...entry });
  }
  return getAvailability(period);
}

/** GET /api/eligibility */
export const getEligibility = (): Promise<EmployeeProcessEligibility[]> => respond(eligibility);

/** PUT /api/eligibility/:employeeId/:processId */
export function setEligibility(employeeId: number, processId: number, eligibilityType: string, status: string) {
  const row = eligibility.find((e) => e.employeeId === employeeId && e.processId === processId);
  if (row) {
    row.eligibilityType = eligibilityType;
    row.status = status;
  } else {
    eligibility.push({
      eligibilityId: nextId(eligibility, "eligibilityId"),
      employeeId,
      processId,
      eligibilityType,
      status,
    });
  }
  return respond({ eligibilityId: row?.eligibilityId ?? 0, employeeId, processId, eligibilityType, status });
}

// ---------------------------------------------------------------- competency + assessments (FR-18 to FR-22)

const isLevel = (n: number): n is CompetencyLevel => Number.isInteger(n) && n >= 0 && n <= 4;

function findOrCreateCompetency(employeeId: number, processId: number): Competency | string {
  const employee = employees.find((e) => e.employeeId === employeeId);
  const process = processes.find((p) => p.processId === processId);
  if (!employee || !process) return "Employee or process not found.";
  if (!employee.isActive || !process.isActive) return "Employee or process is inactive.";
  let row = competencies.find((c) => c.employeeId === employeeId && c.processId === processId);
  if (!row) {
    row = { competencyId: nextId(competencies, "competencyId"), employeeId, processId, currentLevel: 0, targetLevel: 0 };
    competencies.push(row);
  }
  return row;
}

/** Assessment as the API returns it: the ERD row plus the assessor's display name. */
export type AssessmentView = CompetencyAssessment & { assessedByName: string };

function displayName(userId: number): string {
  const employee = employees.find((e) => e.userId === userId);
  return employee?.name ?? userDisplayNames[userId] ?? users.find((u) => u.userId === userId)?.loginIdentifier ?? "—";
}

/** GET /api/assessments (newest first) */
export const getAssessments = (): Promise<AssessmentView[]> =>
  respond(
    [...assessments]
      .sort((a, b) => b.assessedDate.localeCompare(a.assessedDate) || b.assessmentId - a.assessmentId)
      .map((a) => ({ ...a, assessedByName: displayName(a.assessedByUserId) })),
  );

/** PUT /api/competencies/:employeeId/:processId/target (Supervisor), FR-19 */
export function setTargetLevel(employeeId: number, processId: number, targetLevel: number): Promise<Competency> {
  if (!isLevel(targetLevel)) return fail("Target level must be 0–4.");
  const row = findOrCreateCompetency(employeeId, processId);
  if (typeof row === "string") return fail(row);
  row.targetLevel = targetLevel;
  return respond(row);
}

export interface AssessmentInput {
  employeeId: number;
  processId: number;
  assessedLevel: number;
  assessedDate: string;
  executionRecordId?: number | null;
}

/**
 * POST /api/assessments (Supervisor), FR-21/FR-22 (ENGINEERING_RULES.md rule 15):
 * insert the assessment AND update competency.current_level together.
 * In the real API this is one database transaction.
 */
export function recordAssessment(input: AssessmentInput, assessedByUserId: number): Promise<CompetencyAssessment> {
  if (!isLevel(input.assessedLevel)) return fail("Assessed level must be 0–4.");
  if (!/^\d{4}-\d{2}-\d{2}$/.test(input.assessedDate)) return fail("Enter a valid date.");
  if (input.assessedDate > todayIso()) return fail("The assessment date cannot be in the future.");
  const competency = findOrCreateCompetency(input.employeeId, input.processId);
  if (typeof competency === "string") return fail(competency);

  const row: CompetencyAssessment = {
    assessmentId: nextId(assessments, "assessmentId"),
    competencyId: competency.competencyId,
    assessedByUserId,
    executionRecordId: input.executionRecordId ?? null,
    assessedLevel: input.assessedLevel,
    assessedDate: input.assessedDate,
  };
  assessments.push(row);
  // The newest assessment decides the current level (an older back-dated entry only adds history).
  const latest = assessments
    .filter((a) => a.competencyId === competency.competencyId)
    .sort((a, b) => b.assessedDate.localeCompare(a.assessedDate) || b.assessmentId - a.assessmentId)[0];
  competency.currentLevel = latest.assessedLevel;
  return respond(row);
}

// ---------------------------------------------------------------- gap & coverage analysis (FR-23 to FR-25)

/** GET /api/planning-settings */
export const getPlanningSettings = () => respond(planningSettings);

export interface CoveragePerson {
  employeeId: number;
  name: string;
  level: number;
  availability: string;
}

export interface ProcessCoverage {
  processId: number;
  name: string;
  criticalityRating: number;
  minQualifiedOperators: number;
  qualified: CoveragePerson[];
  qualifiedCount: number;
  availableQualifiedCount: number;
  /** max(0, RequiredQualified − AvailableQualified), calculated, never stored */
  coverageDeficit: number;
  atRisk: boolean;
  /** One level below the threshold: the quickest way to add backup. */
  nearlyQualified: CoveragePerson[];
}

/** GET /api/coverage?period=YYYY-MM, FR-24/FR-25 */
export function getCoverage(period: PlanningPeriod): Promise<{ threshold: number; processes: ProcessCoverage[] }> {
  const threshold = planningSettings.qualifiedBackupLevel;
  const activeEmployees = employees.filter((e) => e.isActive);
  // No availability record for the month = assumed available (stated on the page).
  const availabilityOf = (employeeId: number) =>
    availability.find((a) => a.employeeId === employeeId && a.planningPeriod === period)?.availabilityStatus ?? "available";

  const result = processes
    .filter((p) => p.isActive)
    .map((p) => {
      const people = activeEmployees
        .map((e) => {
          const c = competencies.find((x) => x.employeeId === e.employeeId && x.processId === p.processId);
          return { employeeId: e.employeeId, name: e.name, level: c?.currentLevel ?? 0, availability: availabilityOf(e.employeeId) };
        })
        .sort((a, b) => b.level - a.level || a.name.localeCompare(b.name));
      const qualified = people.filter((x) => x.level >= threshold);
      const availableQualifiedCount = qualified.filter((x) => x.availability === "available").length;
      const coverageDeficit = Math.max(0, p.minQualifiedOperators - availableQualifiedCount);
      return {
        processId: p.processId,
        name: p.name,
        criticalityRating: p.criticalityRating,
        minQualifiedOperators: p.minQualifiedOperators,
        qualified,
        qualifiedCount: qualified.length,
        availableQualifiedCount,
        coverageDeficit,
        atRisk: coverageDeficit > 0,
        nearlyQualified: people.filter((x) => x.level === threshold - 1),
      };
    });
  return respond({ threshold, processes: result });
}

// ---------------------------------------------------------------- employee self-service (FR-11 to FR-17)
// FR-17: every endpoint below returns ONLY the caller's own records. The real
// API takes the employee from the JWT session, never from the request.

export interface MyProfile {
  employeeId: number;
  name: string;
  departmentName: string;
  loginIdentifier: string | null;
  contactPhone: string;
  contactEmail: string;
}

function ownEmployee(employeeId: number | null) {
  if (employeeId === null) return null;
  return employees.find((e) => e.employeeId === employeeId) ?? null;
}

/** GET /api/me/profile */
export function getMyProfile(employeeId: number | null): Promise<MyProfile> {
  const e = ownEmployee(employeeId);
  if (!e) return fail("Your account is not linked to an employee record.");
  const contact = employeeContacts.find((c) => c.employeeId === e.employeeId);
  return respond({
    employeeId: e.employeeId,
    name: e.name,
    departmentName: departments.find((d) => d.departmentId === e.departmentId)?.name ?? "—",
    loginIdentifier: users.find((u) => u.userId === e.userId)?.loginIdentifier ?? null,
    contactPhone: contact?.contactPhone ?? "",
    contactEmail: contact?.contactEmail ?? "",
  });
}

/** PATCH /api/me/profile: only the permitted fields (FR-11). */
export function updateMyProfile(employeeId: number | null, input: { contactPhone: string; contactEmail: string }): Promise<MyProfile> {
  const e = ownEmployee(employeeId);
  if (!e) return fail("Your account is not linked to an employee record.");
  const email = input.contactEmail.trim();
  if (email && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) return fail("Enter a valid email address.");
  const row = employeeContacts.find((c) => c.employeeId === e.employeeId);
  const next = { contactPhone: input.contactPhone.trim(), contactEmail: email };
  if (row) Object.assign(row, next);
  else employeeContacts.push({ employeeId: e.employeeId, ...next });
  return getMyProfile(employeeId);
}

export interface MyCompetency {
  competencyId: number;
  processId: number;
  processName: string;
  criticalityRating: number;
  currentLevel: number;
  targetLevel: number;
}

/** GET /api/me/competencies (FR-13, FR-14) */
export function getMyCompetencies(employeeId: number | null): Promise<MyCompetency[]> {
  const e = ownEmployee(employeeId);
  if (!e) return fail("Your account is not linked to an employee record.");
  return respond(
    competencies
      .filter((c) => c.employeeId === e.employeeId)
      .map((c) => {
        const p = processes.find((x) => x.processId === c.processId)!;
        return { competencyId: c.competencyId, processId: p.processId, processName: p.name, criticalityRating: p.criticalityRating, currentLevel: c.currentLevel, targetLevel: c.targetLevel };
      })
      .filter((c) => processes.some((p) => p.processId === c.processId && p.isActive))
      .sort((a, b) => a.processName.localeCompare(b.processName)),
  );
}

export interface MyAssessment {
  assessmentId: number;
  processId: number;
  processName: string;
  assessedLevel: number;
  previousLevel: number | null;
  assessedDate: string;
  afterAction: boolean;
}

/** GET /api/me/assessments (FR-16), oldest first */
export function getMyAssessments(employeeId: number | null): Promise<MyAssessment[]> {
  const e = ownEmployee(employeeId);
  if (!e) return fail("Your account is not linked to an employee record.");
  const own = new Map(competencies.filter((c) => c.employeeId === e.employeeId).map((c) => [c.competencyId, c.processId]));
  const rows = assessments
    .filter((a) => own.has(a.competencyId))
    .sort((a, b) => a.assessedDate.localeCompare(b.assessedDate) || a.assessmentId - b.assessmentId);
  const last = new Map<number, number>();
  return respond(
    rows.map((a) => {
      const processId = own.get(a.competencyId)!;
      const previousLevel = last.get(a.competencyId) ?? null;
      last.set(a.competencyId, a.assessedLevel);
      return {
        assessmentId: a.assessmentId,
        processId,
        processName: processes.find((p) => p.processId === processId)?.name ?? "—",
        assessedLevel: a.assessedLevel,
        previousLevel,
        assessedDate: a.assessedDate,
        afterAction: a.executionRecordId !== null,
      };
    }),
  );
}
