import type {
  AvailabilityInput,
  CompetencyInput,
  EligibilityInput,
  EmployeeInput,
  EngineWarning,
  ProcessInput,
  RuleConfig,
  WorkforceData,
} from "./types.js";
import { isLevel } from "./validate.js";

export const AVAILABLE = "available";
export const PARTIAL = "partial";
/** Most restrictive first; used when one employee has several rows in a period. */
const STATUS_SEVERITY = ["unavailable", "on_leave", PARTIAL, AVAILABLE];
const KNOWN_STATUSES = new Set(STATUS_SEVERITY);

export interface MonthlyAvailability {
  /** null: no record for the period. */
  status: string | null;
  shift: string | null;
  ambiguous: boolean;
}

/** Read-only lookups over the prepared data; built once per engine run. */
export interface WorkforceIndex {
  rules: RuleConfig;
  period: string | null;
  employees: Map<number, EmployeeInput>;
  processes: Map<number, ProcessInput>;
  activeEmployees: EmployeeInput[];
  activeProcesses: ProcessInput[];
  /** Valid (0–4) competency records of active pairs only. */
  competency(employeeId: number, processId: number): CompetencyInput | undefined;
  level(employeeId: number, processId: number): number;
  eligibility(employeeId: number, processId: number): EligibilityInput | undefined;
  availability(employeeId: number): MonthlyAvailability;
  certificationRequired(processId: number): boolean;
  isRestricted(employeeId: number, processId: number): boolean;
  isCertified(employeeId: number, processId: number): boolean;
  /** Eligible to count as a backup or act as a trainer: no active restriction, certified where required. */
  isOperationallyEligible(employeeId: number, processId: number): boolean;
  /** P-01: level ≥ θ and operationally eligible (CovBase membership). */
  isBaseQualified(employeeId: number, processId: number): boolean;
  baseQualifiedProcesses(employeeId: number): number[];
  covBase(processId: number): number;
  /** Eligible employees at or above the mentor level, by employee id (availability not applied). */
  trainerPool(processId: number): number[];
  warnings: EngineWarning[];
}

const key = (employeeId: number, processId: number) => `${employeeId}:${processId}`;
const byId = <T,>(id: (row: T) => number) => (a: T, b: T) => id(a) - id(b);

function indexPairs<T extends { employeeId: number; processId: number }>(rows: T[], label: string, warnings: EngineWarning[]) {
  const map = new Map<string, T>();
  let duplicates = 0;
  for (const row of rows) {
    const k = key(row.employeeId, row.processId);
    if (map.has(k)) duplicates++;
    else map.set(k, row);
  }
  if (duplicates) warnings.push({ code: `duplicate_${label}`, message: `${duplicates} duplicate ${label} record(s) ignored (first kept).` });
  return map;
}

function indexAvailability(rows: AvailabilityInput[], period: string | null, warnings: EngineWarning[]) {
  const grouped = new Map<number, AvailabilityInput[]>();
  for (const row of rows) {
    if (row.planningPeriod !== period) continue;
    grouped.set(row.employeeId, [...(grouped.get(row.employeeId) ?? []), row]);
  }
  const result = new Map<number, MonthlyAvailability>();
  let ambiguous = 0;
  let unknown = 0;
  for (const [employeeId, list] of grouped) {
    for (const r of list) if (!KNOWN_STATUSES.has(r.availabilityStatus)) unknown++;
    if (list.length === 1) {
      result.set(employeeId, { status: list[0].availabilityStatus, shift: list[0].shiftIdentifier || null, ambiguous: false });
      continue;
    }
    ambiguous++;
    const rank = (s: string) => (KNOWN_STATUSES.has(s) ? STATUS_SEVERITY.indexOf(s) : -1);
    const worst = [...list].sort((a, b) => rank(a.availabilityStatus) - rank(b.availabilityStatus))[0];
    result.set(employeeId, { status: worst.availabilityStatus, shift: null, ambiguous: true });
  }
  if (ambiguous)
    warnings.push({
      code: "ambiguous_availability",
      message: `${ambiguous} employee(s) have several availability rows in ${period}; the most restrictive status is used and the shift is treated as unknown.`,
    });
  if (unknown)
    warnings.push({ code: "unknown_availability_status", message: `${unknown} availability row(s) use an unrecognised status and count as not available.` });
  return result;
}

export function buildIndex(
  data: WorkforceData & { availability?: AvailabilityInput[] },
  rules: RuleConfig,
  period: string | null,
): WorkforceIndex {
  const warnings: EngineWarning[] = [];
  const employees = new Map(data.employees.map((e) => [e.employeeId, e]));
  const processes = new Map(data.processes.map((p) => [p.processId, p]));
  const activeEmployees = data.employees.filter((e) => e.isActive).sort(byId((e) => e.employeeId));
  const activeProcesses = data.processes.filter((p) => p.isActive).sort(byId((p) => p.processId));
  const activeE = new Set(activeEmployees.map((e) => e.employeeId));
  const activeP = new Set(activeProcesses.map((p) => p.processId));

  const validCompetencies = data.competencies.filter(
    (c) => activeE.has(c.employeeId) && activeP.has(c.processId) && isLevel(c.currentLevel) && isLevel(c.targetLevel),
  );
  const competencies = indexPairs(validCompetencies, "competency", warnings);
  const eligibility = indexPairs(data.eligibility, "eligibility", warnings);
  const availability = indexAvailability(data.availability ?? [], period, warnings);
  const required = new Set(rules.certification.active ? rules.certification.requiredProcessIds : []);

  const competency = (e: number, p: number) => competencies.get(key(e, p));
  const level = (e: number, p: number) => competency(e, p)?.currentLevel ?? 0;
  const eligibilityOf = (e: number, p: number) => eligibility.get(key(e, p));
  const certificationRequired = (p: number) => required.has(p);
  const isRestricted = (e: number, p: number) => {
    const row = eligibilityOf(e, p);
    return rules.restriction.active && row?.eligibilityType === "process_restriction" && row.status === "active";
  };
  const isCertified = (e: number, p: number) => {
    const row = eligibilityOf(e, p);
    return row?.eligibilityType === "certification" && row.status === "certified";
  };
  const isOperationallyEligible = (e: number, p: number) =>
    activeE.has(e) && activeP.has(p) && !isRestricted(e, p) && (!certificationRequired(p) || isCertified(e, p));
  const isBaseQualified = (e: number, p: number) =>
    competency(e, p) !== undefined && level(e, p) >= rules.qualifiedThreshold && isOperationallyEligible(e, p);

  const qualifiedByEmployee = new Map<number, number[]>();
  const covBase = new Map<number, number>();
  const pools = new Map<number, number[]>();
  for (const p of activeProcesses) {
    let count = 0;
    const pool: number[] = [];
    for (const e of activeEmployees) {
      if (isBaseQualified(e.employeeId, p.processId)) {
        count++;
        qualifiedByEmployee.set(e.employeeId, [...(qualifiedByEmployee.get(e.employeeId) ?? []), p.processId]);
      }
      if (competency(e.employeeId, p.processId) && level(e.employeeId, p.processId) >= rules.trainer.minLevel && isOperationallyEligible(e.employeeId, p.processId))
        pool.push(e.employeeId);
    }
    covBase.set(p.processId, count);
    pools.set(p.processId, pool);
  }

  return {
    rules,
    period,
    employees,
    processes,
    activeEmployees,
    activeProcesses,
    competency,
    level,
    eligibility: eligibilityOf,
    availability: (e) => availability.get(e) ?? { status: null, shift: null, ambiguous: false },
    certificationRequired,
    isRestricted,
    isCertified,
    isOperationallyEligible,
    isBaseQualified,
    baseQualifiedProcesses: (e) => qualifiedByEmployee.get(e) ?? [],
    covBase: (p) => covBase.get(p) ?? 0,
    trainerPool: (p) => pools.get(p) ?? [],
    warnings,
  };
}

/** Counts toward monthly coverage and can act as a trainer this period (S3-17: `available` only). */
export const isFullyAvailable = (a: MonthlyAvailability) => a.status === AVAILABLE;

export const employeeName = (index: WorkforceIndex, id: number) => index.employees.get(id)?.name ?? `Employee ${id}`;
export const processName = (index: WorkforceIndex, id: number) => index.processes.get(id)?.name ?? `Process ${id}`;
