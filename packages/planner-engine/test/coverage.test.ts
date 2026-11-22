// Coverage scenario (D-14, D-20): baseline qualified coverage [3,2,3,3,5,2,1,5,5,4] against minimums
// [2,3,3,3,4,3,3,3,4,2] gives 3 below, 2 at and 5 above. The fixture is hand-built: each process gets its
// quota of level-3 employees; P03 also has a restricted level-3 employee (R-C) and P09 a pending one (X1-C),
// so the naive count differs from CovBase only there (V4). These are test expectations, not runtime constants.
import { describe, expect, it } from "vitest";
import { analyseCoverage, type CoverageInput, type EligibilityInput } from "../src/index.js";
import { PERIOD, avail, cert, comp, emp, proc, restrict, rules } from "./fixtures.js";

const QUOTA = [3, 2, 3, 3, 5, 2, 1, 5, 5, 4];
const MINIMUM = [2, 3, 3, 3, 4, 3, 3, 3, 4, 2];
const CERT_REQUIRED = [5, 9];

function scenario(): CoverageInput & { members: Map<number, number[]> } {
  let next = 1;
  const members = new Map<number, number[]>();
  const competencies = [];
  const eligibility: EligibilityInput[] = [];
  for (let p = 1; p <= 10; p++) {
    const ids = Array.from({ length: QUOTA[p - 1] }, () => next++);
    members.set(p, ids);
    for (const e of ids) {
      competencies.push(comp(e, p, 3, 3));
      if (CERT_REQUIRED.includes(p)) eligibility.push(cert(e, p, "certified"));
    }
  }
  const restricted = next++;
  competencies.push(comp(restricted, 3, 3, 4));
  eligibility.push(restrict(restricted, 3));
  const pending = next++;
  competencies.push(comp(pending, 9, 3, 3));
  eligibility.push(cert(pending, 9, "pending"));
  const employees = Array.from({ length: next - 1 }, (_, i) => emp(i + 1));
  return {
    period: PERIOD,
    employees,
    processes: MINIMUM.map((min, i) => proc(i + 1, min, 3)),
    competencies,
    eligibility,
    availability: employees.map((e) => avail(e.employeeId, "available", e.employeeId % 2 ? "A" : "B")),
    rules: rules({ certification: { active: true, requiredProcessIds: CERT_REQUIRED } }),
    members,
  };
}

describe("baseline qualified coverage (CovBase)", () => {
  const input = scenario();
  const report = analyseCoverage(input);

  it("reproduces the approved 3 below / 2 at / 5 above scenario", () => {
    expect(report.processes.map((p) => p.baseline.qualifiedCount)).toEqual(QUOTA);
    expect(report.summary).toMatchObject({ belowMinimum: 3, atMinimum: 2, aboveMinimum: 5, totalBaselineDeficit: 4 });
    expect(report.processes.filter((p) => p.baseline.status === "below_minimum").map((p) => p.processId)).toEqual([2, 6, 7]);
    expect(report.processes.filter((p) => p.baseline.status === "at_minimum").map((p) => p.processId)).toEqual([3, 4]);
  });

  it("calculates deficit and surplus", () => {
    expect(report.processes.map((p) => p.baseline.deficit)).toEqual([0, 1, 0, 0, 0, 1, 2, 0, 0, 0]);
    expect(report.processes.map((p) => p.baseline.surplus)).toEqual([1, 0, 0, 0, 1, 0, 0, 2, 1, 2]);
    expect(report.processes.filter((p) => p.baseline.atBackupRisk).length).toBe(3);
  });

  it("excludes the restricted (P03) and pending (P09) level-3 employees, and only them", () => {
    const naiveMinusBase = report.processes.map((p) => p.naiveQualifiedCount - p.baseline.qualifiedCount);
    expect(naiveMinusBase).toEqual([0, 0, 1, 0, 0, 0, 0, 0, 1, 0]);
    expect(report.processes[2].excluded[0]).toMatchObject({ reason: "active_restriction" });
    expect(report.processes[8].excluded[0]).toMatchObject({ reason: "not_certified", detail: "Certification required; status is pending." });
  });

  it("does not treat task candidacy or a lower level as certification", () => {
    const withoutCert = analyseCoverage({ ...input, eligibility: input.eligibility.filter((e) => e.processId !== 5) });
    expect(withoutCert.processes[4].baseline.qualifiedCount).toBe(0);
  });

  it("counts an employee once per process even with duplicate records", () => {
    const dup = analyseCoverage({ ...input, competencies: [...input.competencies, comp(1, 1, 3, 3)] });
    expect(dup.processes[0].baseline.qualifiedCount).toBe(3);
    expect(dup.warnings.some((w) => w.code === "duplicate_competency")).toBe(true);
  });

  it("ignores inactive employees and processes", () => {
    const first = input.members.get(1)![0];
    const report2 = analyseCoverage({
      ...input,
      employees: input.employees.map((e) => (e.employeeId === first ? { ...e, isActive: false } : e)),
      processes: input.processes.map((p) => (p.processId === 10 ? { ...p, isActive: false } : p)),
    });
    expect(report2.processes).toHaveLength(9);
    expect(report2.processes[0].baseline.qualifiedCount).toBe(2);
  });
});

describe("monthly available qualified coverage (CovMonth)", () => {
  const input = scenario();
  const [p3a, p3b] = input.members.get(3)!;
  const p1 = input.members.get(1)![0];
  const p5 = input.members.get(5)![0];
  const availability = input.availability.map((a) => {
    if (a.employeeId === p3a) return { ...a, availabilityStatus: "unavailable" };
    if (a.employeeId === p3b) return { ...a, availabilityStatus: "on_leave" };
    if (a.employeeId === p1) return { ...a, availabilityStatus: "partial" };
    return a;
  }).filter((a) => a.employeeId !== p5);
  const report = analyseCoverage({ ...input, availability });

  it("never changes the baseline", () => {
    expect(report.processes.map((p) => p.baseline.qualifiedCount)).toEqual(QUOTA);
  });

  it("counts only `available` employees and reports partial, unavailable and missing separately", () => {
    expect(report.processes[2].monthly).toMatchObject({ qualifiedCount: 1, unavailableCount: 2, status: "below_minimum", deficit: 2 });
    expect(report.processes[0].monthly).toMatchObject({ qualifiedCount: 2, partialCount: 1, status: "at_minimum" });
    expect(report.processes[4].monthly).toMatchObject({ qualifiedCount: 4, missingCount: 1, status: "at_minimum" });
    expect(report.summary.monthlyBelowMinimum).toBe(4);
    expect(report.warnings.some((w) => w.code === "missing_availability")).toBe(true);
  });

  it("breaks monthly coverage down by shift without changing the count (P-06)", () => {
    const p10 = report.processes[9].monthly;
    expect(Object.values(p10.byShift).reduce((a, b) => a + b, 0)).toBe(p10.qualifiedCount);
  });

  it("warns when the period has no availability data at all", () => {
    const none = analyseCoverage({ ...input, availability: [] });
    expect(none.processes.every((p) => p.monthly.qualifiedCount === 0)).toBe(true);
    expect(none.warnings.map((w) => w.code)).toContain("no_availability_data");
  });

  it("explains the classification", () => {
    expect(report.processes[2].explanation).toMatch(/^3 qualified backup\(s\) .* exactly at the minimum, with no slack\. 1 employee\(s\) at level 3\+ are not counted/);
  });
});

describe("nearly qualified and trainers", () => {
  it("lists eligible employees one level below θ and counts eligible trainers", () => {
    const input = scenario();
    const report = analyseCoverage({
      ...input,
      competencies: [...input.competencies, comp(40, 1, 2, 3), comp(41, 1, 4, 4)],
      employees: [...input.employees, emp(40), emp(41)],
    });
    expect(report.processes[0].nearlyQualified.map((m) => m.employeeId)).toEqual([40]);
    expect(report.processes[0].trainerCount).toBe(1);
    expect(report.processes[0].qualified[0].employeeId).toBe(41);
  });
});
