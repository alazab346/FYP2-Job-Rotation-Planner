// SYNTHETIC DEMONSTRATION DATA (ENGINEERING_RULES.md rules 10–11).
// Not HICOM Engineering information. Names, levels and settings are invented
// for the academic pilot and will be replaced by the database seed
// (datasets/seed -> prisma/seed.ts) once the backend exists.

import type {
  AppUser,
  Competency,
  CompetencyAssessment,
  CompetencyLevel,
  ConstraintRule,
  Department,
  Employee,
  EmployeeAvailability,
  EmployeeProcessEligibility,
  OperationalNeed,
  Process,
  Role,
  ScoringConfiguration,
  Workstation,
} from "@job-planner/shared";

export const roles: Role[] = [
  { roleId: 1, roleName: "Administrator" },
  { roleId: 2, roleName: "Supervisor" },
  { roleId: 3, roleName: "Employee" },
];

/** Profile/password fields of a mock account (D-35). */
export const accountDefaults = () => ({
  fullName: null,
  email: null,
  phone: null,
  mustChangePassword: false,
  passwordChangedAt: null,
  createdAt: "2026-11-01",
});

export const users: AppUser[] = [
  { userId: 1, roleId: 1, loginIdentifier: "admin", accountStatus: "active", ...accountDefaults() },
  { userId: 2, roleId: 2, loginIdentifier: "supervisor", accountStatus: "active", ...accountDefaults() },
  { userId: 3, roleId: 3, loginIdentifier: "employee", accountStatus: "active", ...accountDefaults() },
];

/** Display names for accounts without an employee record. */
export const userDisplayNames: Record<number, string> = {
  1: "Administrator",
  2: "Line Supervisor",
};

/** Mock only: the demo accounts use this password. Real auth is server-side (argon2/bcrypt + JWT). */
// Injected at build time (vite.config.ts): the literal exists only in mock-mode builds and tests; a real API-mode
// production bundle contains an empty string, so no demo credential ships with it.
export const DEMO_PASSWORD: string = __MOCK_DEMO_PASSWORD__;

/**
 * Mock only: plain-text passwords keyed by userId. The real API stores
 * argon2/bcrypt hashes and never returns them (ENGINEERING_RULES.md §7).
 */
export const passwords: Record<number, string> = {
  1: DEMO_PASSWORD,
  2: DEMO_PASSWORD,
  3: DEMO_PASSWORD,
};

export const departments: Department[] = [
  { departmentId: 1, name: "Pilot production area", dataOrigin: "synthetic", isActive: true },
];

// Minimum qualified operators sized for an 8-person synthetic pilot (placeholders, O-02).
export const processes: Process[] = [
  { processId: 1, departmentId: 1, name: "Welding", minQualifiedOperators: 2, criticalityRating: 4, dataOrigin: "synthetic", isActive: true },
  { processId: 2, departmentId: 1, name: "CNC operation", minQualifiedOperators: 4, criticalityRating: 5, dataOrigin: "synthetic", isActive: true },
  { processId: 3, departmentId: 1, name: "Quality inspection", minQualifiedOperators: 3, criticalityRating: 4, dataOrigin: "synthetic", isActive: true },
  { processId: 4, departmentId: 1, name: "Assembly", minQualifiedOperators: 2, criticalityRating: 3, dataOrigin: "synthetic", isActive: true },
];

export const workstations: Workstation[] = [
  { workstationId: 1, processId: 1, name: "Weld cell A", isActive: true },
  { workstationId: 2, processId: 1, name: "Weld cell B", isActive: true },
  { workstationId: 3, processId: 2, name: "CNC bay 1", isActive: true },
  { workstationId: 4, processId: 3, name: "Inspection bench", isActive: true },
  { workstationId: 5, processId: 4, name: "Assembly line 1", isActive: true },
];

export const employees: Employee[] = [
  { employeeId: 1, userId: 3, departmentId: 1, name: "Ahmad Faiz", dataOrigin: "synthetic", isActive: true },
  { employeeId: 2, userId: null, departmentId: 1, name: "Nur Aisyah", dataOrigin: "synthetic", isActive: true },
  { employeeId: 3, userId: null, departmentId: 1, name: "Daniel Lee", dataOrigin: "synthetic", isActive: true },
  { employeeId: 4, userId: null, departmentId: 1, name: "Siti Aminah", dataOrigin: "synthetic", isActive: true },
  { employeeId: 5, userId: null, departmentId: 1, name: "Rajesh Kumar", dataOrigin: "synthetic", isActive: true },
  { employeeId: 6, userId: null, departmentId: 1, name: "Lim Wei Jie", dataOrigin: "synthetic", isActive: true },
  { employeeId: 7, userId: null, departmentId: 1, name: "Farah Hanim", dataOrigin: "synthetic", isActive: true },
  { employeeId: 8, userId: null, departmentId: 1, name: "Muhammad Hafiz", dataOrigin: "synthetic", isActive: true },
];

// [current, target] per employee (rows) x process (columns: Welding, CNC, Quality, Assembly)
const matrix: [CompetencyLevel, CompetencyLevel][][] = [
  [[2, 3], [1, 2], [0, 0], [3, 3]],
  [[0, 0], [1, 1], [3, 4], [2, 2]],
  [[1, 2], [1, 3], [2, 2], [0, 1]],
  [[3, 3], [0, 0], [2, 3], [2, 3]],
  [[4, 4], [3, 3], [1, 2], [3, 3]],
  [[3, 4], [4, 4], [0, 1], [1, 2]],
  [[0, 1], [2, 3], [4, 4], [3, 3]],
  [[2, 3], [3, 4], [3, 3], [4, 4]],
];

export const competencies: Competency[] = matrix.flatMap((row, e) =>
  row.map(([currentLevel, targetLevel], p) => ({
    competencyId: e * processes.length + p + 1,
    employeeId: employees[e].employeeId,
    processId: processes[p].processId,
    currentLevel,
    targetLevel,
  })),
);

// ---------------------------------------------------------------- planning inputs
// All values below are placeholders pending HICOM confirmation (docs/decisions.md O-02).

/** FR-26: operational need per process per planning period (1 = low … 5 = very high). */
export const operationalNeeds: OperationalNeed[] = [
  { operationalNeedId: 1, processId: 1, needLevel: 4, planningPeriod: "2026-12" },
  { operationalNeedId: 2, processId: 2, needLevel: 5, planningPeriod: "2026-12" },
  { operationalNeedId: 3, processId: 3, needLevel: 3, planningPeriod: "2026-12" },
  { operationalNeedId: 4, processId: 4, needLevel: 2, planningPeriod: "2026-12" },
];

/** FR-27: scoring parameters. Saving creates a new version; old ones stay for traceability. */
export const scoringConfigurations: ScoringConfiguration[] = [
  {
    configId: 1,
    skillGapWeight: 0.35,
    backupRiskWeight: 0.3,
    criticalityWeight: 0.2,
    operationalNeedWeight: 0.15,
    normalizationMethod: "min_max",
    effectiveDate: "2026-11-01",
  },
];

/** FR-30: hard-constraint rules, same types as CONSTRAINT_RULE (P-07); the qualified threshold is planningSettings. */
export const constraintRules: ConstraintRule[] = [
  { constraintId: 1, constraintType: "safety_certification", description: "Welding (process 1) requires a current certification for the learner and the trainer.", parameterValue: "1", isActive: true },
  { constraintId: 2, constraintType: "process_restriction", description: "An active process restriction blocks the employee from that process.", parameterValue: "", isActive: true },
  { constraintId: 3, constraintType: "prerequisite_level", description: "Minimum current level in the process before a job rotation is allowed.", parameterValue: "2", isActive: true },
  { constraintId: 4, constraintType: "availability", description: "The employee must be available in the planning period; partial availability allows training only.", parameterValue: "partial:training_only", isActive: true },
  { constraintId: 5, constraintType: "minimum_coverage", description: "A job rotation must not leave another process the employee backs up below its minimum qualified operators.", parameterValue: "", isActive: true },
  { constraintId: 6, constraintType: "shift_compatibility", description: "Trainee and trainer/mentor must work the same shift.", parameterValue: "", isActive: true },
  { constraintId: 7, constraintType: "mentor_level", description: "A trainer/mentor at this level or above must be available for the process.", parameterValue: "4", isActive: true },
  { constraintId: 8, constraintType: "action_count_limit", description: "Maximum development actions in one monthly plan.", parameterValue: "12", isActive: true },
  { constraintId: 9, constraintType: "mentor_capacity", description: "Maximum learners one trainer/mentor can take per planning month (not simultaneous-session capacity). Provisional value pending HICOM confirmation.", parameterValue: "2", isActive: true },
];

/** FR-30 feasibility input: availability per employee per planning period. */
export const availability: EmployeeAvailability[] = employees.map((e, i) => ({
  availabilityId: i + 1,
  employeeId: e.employeeId,
  planningPeriod: "2026-12",
  shiftIdentifier: ["A", "B", "A", "B", "A", "A", "B", "A"][i] ?? "A",
  availabilityStatus: e.employeeId === 2 ? "on_leave" : e.employeeId === 4 ? "partial" : "available",
}));

/** FR-30 feasibility input: safety/certification eligibility per employee x process. */
export const eligibility: EmployeeProcessEligibility[] = competencies
  .filter((c) => c.currentLevel >= 1 || c.targetLevel >= 1)
  .map((c, i) => ({
    eligibilityId: i + 1,
    employeeId: c.employeeId,
    processId: c.processId,
    eligibilityType: "certification",
    // Welding (processId 1) needs a certificate: two synthetic employees don't have it yet.
    status: c.processId === 1 && (c.employeeId === 3 || c.employeeId === 7) ? "not_certified" : "certified",
  }));

// ---------------------------------------------------------------- assessment history (FR-22)
// Every current level above 0 comes from an assessment. Pairs start with a
// June baseline and most improve over the summer, so the progress dashboard
// (FR-45) has a believable synthetic trend.
export const assessments: CompetencyAssessment[] = competencies
  .filter((c) => c.currentLevel > 0)
  .flatMap((c) => {
    const id = c.competencyId;
    const day = (n: number) => String(5 + (n % 20)).padStart(2, "0");
    const steps = c.currentLevel >= 2 && id % 4 !== 0 ? (c.currentLevel >= 3 && id % 3 === 0 ? 2 : 1) : 0;
    const rows: Omit<CompetencyAssessment, "assessmentId">[] = [];
    // Baseline in June (one or two levels lower when the employee later improved).
    rows.push({ competencyId: id, assessedByUserId: 2, executionRecordId: null, assessedLevel: (c.currentLevel - steps) as CompetencyLevel, assessedDate: `2026-06-${day(id)}` });
    if (steps === 2)
      rows.push({ competencyId: id, assessedByUserId: 2, executionRecordId: null, assessedLevel: (c.currentLevel - 1) as CompetencyLevel, assessedDate: `2026-08-${day(id + 3)}` });
    if (steps >= 1)
      rows.push({ competencyId: id, assessedByUserId: 2, executionRecordId: null, assessedLevel: c.currentLevel, assessedDate: `2026-${["09", "10", "09", "10"][id % 4]}-${day(id + 7)}` });
    return rows;
  })
  .map((row, i) => ({ assessmentId: i + 1, ...row }));

/**
 * Qualified-backup threshold (provisionally 3, ENGINEERING_RULES.md rule 9: configurable,
 * never hard-coded). The ERD has no field for it yet: open question, see
 * docs/decisions.md.
 */
export const planningSettings = { qualifiedBackupLevel: 3 };

/**
 * FR-11: employee-maintained contact details. NOT in the FYP1 ERD yet: needs a
 * schema addition (log in docs/decisions.md). Name and department stay
 * Administrator-controlled master data.
 */
export const employeeContacts: { employeeId: number; contactPhone: string; contactEmail: string }[] = [
  { employeeId: 1, contactPhone: "+60 12-345 6789", contactEmail: "ahmad.faiz@example.com" },
];
