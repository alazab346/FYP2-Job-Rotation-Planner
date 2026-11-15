// Shared domain types (TECH_STACK.md §7, AGENTS.md §3).
// Entity and field names follow the FYP1 ERD (report Figure 3.5) so the
// Prisma schema, the API and the web app all speak the same language.
// Types only: no runtime code, so the web app can import them freely.

export type RoleName = "Administrator" | "Supervisor" | "Employee";

/** Competency scale 0–4 (AGENTS.md rule 7). */
export type CompetencyLevel = 0 | 1 | 2 | 3 | 4;

/** Every generated pilot record is synthetic (AGENTS.md rules 10–11). */
export type DataOrigin = "synthetic" | "hicom";

export type AccountStatus = "active" | "inactive";
export type ActionType = "training" | "job_rotation";
export type DecisionOutcome = "approved" | "modified" | "rejected";
export type ExecutionStatus = "pending" | "in_progress" | "completed" | "not_completed";
export type ConstraintCheckResult = "pass" | "fail";
export type NormalizationMethod = "min_max" | "max_scale";

/** "YYYY-MM", e.g. "2026-12". */
export type PlanningPeriod = string;
/** ISO date string, e.g. "2026-11-11". */
export type IsoDate = string;

export interface Role {
  roleId: number;
  roleName: RoleName;
}

export interface AppUser {
  userId: number;
  roleId: number;
  loginIdentifier: string;
  accountStatus: AccountStatus;
  /** D-35 account profile and password state (never the password itself). */
  fullName: string | null;
  email: string | null;
  phone: string | null;
  mustChangePassword: boolean;
  passwordChangedAt: IsoDate | null;
  createdAt: IsoDate;
}

/**
 * Master-data records are deactivated, never deleted (FR-5 to FR-8).
 * NOTE: `isActive` is not in the FYP1 ERD yet; add it to the ERD/Prisma
 * schema and log it in docs/decisions.md.
 */
export interface Deactivatable {
  isActive: boolean;
}

export interface Department extends Deactivatable {
  departmentId: number;
  name: string;
  dataOrigin: DataOrigin;
}

export interface Employee extends Deactivatable {
  employeeId: number;
  /** Optional self-service account (0..1). */
  userId: number | null;
  departmentId: number;
  name: string;
  dataOrigin: DataOrigin;
}

export interface Process extends Deactivatable {
  processId: number;
  departmentId: number;
  name: string;
  /** Placeholder pending HICOM confirmation (FR-9). */
  minQualifiedOperators: number;
  /** Placeholder pending HICOM confirmation (FR-10). */
  criticalityRating: number;
  dataOrigin: DataOrigin;
}

export interface Workstation extends Deactivatable {
  workstationId: number;
  processId: number;
  name: string;
}

export interface Competency {
  competencyId: number;
  employeeId: number;
  processId: number;
  currentLevel: CompetencyLevel;
  targetLevel: CompetencyLevel;
}

export interface CompetencyAssessment {
  assessmentId: number;
  competencyId: number;
  assessedByUserId: number;
  executionRecordId: number | null;
  assessedLevel: CompetencyLevel;
  assessedDate: IsoDate;
}

export interface OperationalNeed {
  operationalNeedId: number;
  processId: number;
  needLevel: number;
  planningPeriod: PlanningPeriod;
}

export interface ScoringConfiguration {
  configId: number;
  skillGapWeight: number;
  backupRiskWeight: number;
  criticalityWeight: number;
  operationalNeedWeight: number;
  normalizationMethod: NormalizationMethod;
  effectiveDate: IsoDate;
}

export interface ConstraintRule {
  constraintId: number;
  constraintType: string;
  description: string;
  parameterValue: string;
  isActive: boolean;
}

export interface EmployeeAvailability {
  availabilityId: number;
  employeeId: number;
  planningPeriod: PlanningPeriod;
  shiftIdentifier: string;
  availabilityStatus: string;
}

export interface EmployeeProcessEligibility {
  eligibilityId: number;
  employeeId: number;
  processId: number;
  eligibilityType: string;
  status: string;
}

export interface CandidateAction {
  actionId: number;
  competencyId: number;
  configId: number;
  trainerEmployeeId: number | null;
  actionType: ActionType;
  priorityScore: number;
  planningPeriod: PlanningPeriod;
  isFeasible: boolean;
}

export interface ActionConstraintCheck {
  checkId: number;
  actionId: number;
  constraintId: number;
  result: ConstraintCheckResult;
  checkedDate: IsoDate;
}

export interface MonthlyPlan {
  planId: number;
  planningPeriod: PlanningPeriod;
  generatedDate: IsoDate;
}

export interface MonthlyPlanItem {
  planItemId: number;
  planId: number;
  actionId: number;
  effectiveActionType: ActionType;
  modificationNotes: string | null;
}

export interface SupervisorDecision {
  decisionId: number;
  planItemId: number;
  decidedByUserId: number;
  outcome: DecisionOutcome;
  notes: string | null;
  decisionDate: IsoDate;
}

export interface ExecutionRecord {
  executionRecordId: number;
  planItemId: number;
  executionStatus: ExecutionStatus;
  executionDate: IsoDate | null;
}

/** What the client knows about the signed-in user. */
export interface SessionUser {
  userId: number;
  loginIdentifier: string;
  role: RoleName;
  displayName: string;
  /** Linked employee record, if any (Employee role always has one). */
  employeeId: number | null;
  /** Permissions granted to the user's role (D-34). */
  permissions: PermissionKey[];
  fullName: string | null;
  email: string | null;
  /** True after an Administrator created the account or reset its password (D-35). */
  mustChangePassword: boolean;
}

/** Permission keys (D-34). The catalogue lives in apps/api/src/lib/permissions.ts. */
export type PermissionKey =
  | "users.view"
  | "users.manage"
  | "roles.manage"
  | "master_data.view"
  | "master_data.manage"
  | "settings.view"
  | "settings.manage"
  | "dashboard.view"
  | "competency.view"
  | "competency.set_target"
  | "competency.assess"
  | "gaps.view"
  | "planning.view"
  | "planning.generate"
  | "planning.decide"
  | "execution.manage"
  | "reports.view"
  | "self.view";

export interface PermissionInfo {
  permissionKey: PermissionKey;
  category: string;
  description: string;
}

export interface RolePermissions {
  roleId: number;
  roleName: RoleName;
  permissionKeys: PermissionKey[];
  /** Keys this role can never lose (Administrator: user and role management). */
  lockedKeys: PermissionKey[];
}
