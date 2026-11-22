import { AVAILABLE, PARTIAL, buildIndex, employeeName, isFullyAvailable, type WorkforceIndex } from "./context.js";
import type {
  CoverageCount,
  CoverageExclusion,
  CoverageInput,
  CoverageMember,
  CoverageReport,
  CoverageStatus,
  EngineWarning,
  ProcessCoverage,
  ProcessInput,
} from "./types.js";
import { analysisRuleIssues, assertValid, periodIssues } from "./validate.js";

/** FYP1 §3.1: Coverage Deficit = max(0, Required − Qualified). */
export const coverageDeficit = (qualified: number, minimum: number) => Math.max(0, minimum - qualified);

export const coverageStatus = (qualified: number, minimum: number): CoverageStatus =>
  qualified < minimum ? "below_minimum" : qualified === minimum ? "at_minimum" : "above_minimum";

export function coverageCount(qualified: number, minimum: number): CoverageCount {
  return {
    qualifiedCount: qualified,
    deficit: coverageDeficit(qualified, minimum),
    surplus: Math.max(0, qualified - minimum),
    status: coverageStatus(qualified, minimum),
  };
}

/** CovMonth(p) at the start of the period: base-qualified and `available` (S3-17). */
export function initialMonthlyCoverage(index: WorkforceIndex): Map<number, number> {
  const result = new Map<number, number>();
  for (const p of index.activeProcesses) {
    let count = 0;
    for (const e of index.activeEmployees)
      if (index.isBaseQualified(e.employeeId, p.processId) && isFullyAvailable(index.availability(e.employeeId))) count++;
    result.set(p.processId, count);
  }
  return result;
}

const byLevelThenId = (a: { level: number; employeeId: number }, b: { level: number; employeeId: number }) =>
  b.level - a.level || a.employeeId - b.employeeId;

function member(index: WorkforceIndex, employeeId: number, processId: number): CoverageMember {
  const a = index.availability(employeeId);
  return {
    employeeId,
    employeeName: employeeName(index, employeeId),
    level: index.level(employeeId, processId),
    availabilityStatus: a.status,
    shiftIdentifier: a.shift,
    countsThisMonth: isFullyAvailable(a),
  };
}

function exclusion(index: WorkforceIndex, employeeId: number, processId: number): CoverageExclusion {
  const base = { employeeId, employeeName: employeeName(index, employeeId), level: index.level(employeeId, processId) };
  if (index.isRestricted(employeeId, processId))
    return { ...base, reason: "active_restriction", detail: "An active process restriction applies." };
  const status = index.eligibility(employeeId, processId)?.eligibilityType === "certification" ? index.eligibility(employeeId, processId)!.status : null;
  return {
    ...base,
    reason: "not_certified",
    detail: status ? `Certification required; status is ${status.replace("_", " ")}.` : "Certification required; no certification record.",
  };
}

const STATUS_TEXT: Record<CoverageStatus, string> = {
  below_minimum: "below the minimum, so the process is at backup risk",
  at_minimum: "exactly at the minimum, with no slack",
  above_minimum: "above the minimum",
};

function explainProcess(p: ProcessInput, row: Omit<ProcessCoverage, "explanation">, threshold: number, period: string): string {
  const b = row.baseline;
  const m = row.monthly;
  const exclusions = row.excluded.length
    ? ` ${row.excluded.length} employee(s) at level ${threshold}+ are not counted (restriction or certification).`
    : "";
  const month =
    m.qualifiedCount === b.qualifiedCount
      ? ` All of them are available in ${period}.`
      : ` ${m.qualifiedCount} of them are available in ${period} (${m.partialCount} partial, ${m.unavailableCount} unavailable, ${m.missingCount} with no record), which is ${STATUS_TEXT[m.status].split(",")[0]}.`;
  return `${b.qualifiedCount} qualified backup(s) (level ${threshold}+, no active restriction, certified where required) against a minimum of ${p.minQualifiedOperators}: ${STATUS_TEXT[b.status]}.${exclusions}${month}`;
}

function processCoverage(index: WorkforceIndex, p: ProcessInput, period: string): ProcessCoverage {
  const theta = index.rules.qualifiedThreshold;
  const qualified: CoverageMember[] = [];
  const excluded: CoverageExclusion[] = [];
  const nearlyQualified: CoverageMember[] = [];
  let naive = 0;
  for (const e of index.activeEmployees) {
    const id = e.employeeId;
    if (!index.competency(id, p.processId)) continue;
    const level = index.level(id, p.processId);
    if (level >= theta) {
      naive++;
      if (index.isBaseQualified(id, p.processId)) qualified.push(member(index, id, p.processId));
      else excluded.push(exclusion(index, id, p.processId));
    } else if (level === theta - 1 && index.isOperationallyEligible(id, p.processId)) {
      nearlyQualified.push(member(index, id, p.processId));
    }
  }
  qualified.sort(byLevelThenId);
  excluded.sort(byLevelThenId);
  nearlyQualified.sort(byLevelThenId);

  const available = qualified.filter((q) => q.countsThisMonth);
  const byShift: Record<string, number> = {};
  for (const q of available) byShift[q.shiftIdentifier ?? "unknown"] = (byShift[q.shiftIdentifier ?? "unknown"] ?? 0) + 1;
  const baseline = coverageCount(qualified.length, p.minQualifiedOperators);
  const row: Omit<ProcessCoverage, "explanation"> = {
    processId: p.processId,
    processName: p.name,
    criticalityRating: p.criticalityRating,
    minQualifiedOperators: p.minQualifiedOperators,
    certificationRequired: index.certificationRequired(p.processId),
    naiveQualifiedCount: naive,
    baseline: { ...baseline, atBackupRisk: baseline.status === "below_minimum" },
    monthly: {
      ...coverageCount(available.length, p.minQualifiedOperators),
      period,
      partialCount: qualified.filter((q) => q.availabilityStatus === PARTIAL).length,
      unavailableCount: qualified.filter((q) => q.availabilityStatus !== null && q.availabilityStatus !== AVAILABLE && q.availabilityStatus !== PARTIAL).length,
      missingCount: qualified.filter((q) => q.availabilityStatus === null).length,
      byShift,
    },
    qualified,
    excluded,
    nearlyQualified,
    trainerCount: index.trainerPool(p.processId).length,
  };
  return { ...row, explanation: explainProcess(p, row, theta, period) };
}

function availabilityWarnings(index: WorkforceIndex, period: string): EngineWarning[] {
  const missing = index.activeEmployees.filter((e) => index.availability(e.employeeId).status === null).length;
  if (!missing) return [];
  if (missing === index.activeEmployees.length)
    return [{ code: "no_availability_data", message: `No availability is recorded for ${period}; nobody counts as available that month.` }];
  return [{ code: "missing_availability", message: `${missing} active employee(s) have no availability record for ${period} and count as not available.` }];
}

/** FR-24, FR-25, FR-43: baseline and monthly qualified coverage for every active process. */
export function analyseCoverage(input: CoverageInput): CoverageReport {
  assertValid([...periodIssues(input.period), ...analysisRuleIssues(input.rules)]);
  const index = buildIndex(input, input.rules, input.period);
  const processes = index.activeProcesses.map((p) => processCoverage(index, p, input.period));
  const count = (s: CoverageStatus) => processes.filter((p) => p.baseline.status === s).length;
  return {
    period: input.period,
    qualifiedThreshold: input.rules.qualifiedThreshold,
    processes,
    summary: {
      belowMinimum: count("below_minimum"),
      atMinimum: count("at_minimum"),
      aboveMinimum: count("above_minimum"),
      totalBaselineDeficit: processes.reduce((s, p) => s + p.baseline.deficit, 0),
      monthlyBelowMinimum: processes.filter((p) => p.monthly.status === "below_minimum").length,
      totalMonthlyDeficit: processes.reduce((s, p) => s + p.monthly.deficit, 0),
    },
    warnings: [...index.warnings, ...availabilityWarnings(index, input.period), ...certificationWarnings(index)],
  };
}

export function certificationWarnings(index: WorkforceIndex): EngineWarning[] {
  const unknown = index.rules.certification.active
    ? index.rules.certification.requiredProcessIds.filter((id) => !index.processes.has(id))
    : [];
  return unknown.length
    ? [{ code: "unknown_certification_process", message: `Certification is required for unknown process id(s) ${unknown.join(", ")}.` }]
    : [];
}
