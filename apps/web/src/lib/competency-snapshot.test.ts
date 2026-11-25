import { describe, expect, it } from "vitest";
import { applySnapshot, parseAsOf, snapshotFromAssessments } from "./competency-snapshot";

describe("?asOf= parameter", () => {
  it("accepts any real date up to and including the business date", () => {
    expect(parseAsOf("2027-02-15", "2027-02-15")).toEqual({ asOf: "2027-02-15", rejected: null });
    expect(parseAsOf("2028-02-29", "2030-01-01").asOf).toBe("2028-02-29"); // leap day
    expect(parseAsOf("2000-01-01", "2027-02-15").asOf).toBe("2000-01-01");
  });
  it("treats a missing value as no choice (the current matrix)", () => {
    expect(parseAsOf(null, "2027-02-15")).toEqual({ asOf: null, rejected: null });
    expect(parseAsOf("", "2027-02-15")).toEqual({ asOf: null, rejected: null });
  });
  it("rejects future, impossible, malformed and too-early dates instead of replacing them", () => {
    for (const bad of ["2027-02-16", "2027-02-30", "2027-02-29", "2027-2-1", "2027-02", "garbage", "1999-12-31"])
      expect(parseAsOf(bad, "2027-02-15"), bad).toEqual({ asOf: null, rejected: bad });
  });
  it("follows the business date: the same date is valid in demonstration mode and rejected in normal mode", () => {
    expect(parseAsOf("2027-02-15", "2027-02-15").asOf).toBe("2027-02-15");
    expect(parseAsOf("2027-02-15", "2026-11-25").rejected).toBe("2027-02-15");
  });
});

describe("applying a snapshot to the current matrix", () => {
  const current = [
    { competencyId: 1, currentLevel: 3 },
    { competencyId: 2, currentLevel: 4 },
    { competencyId: 3, currentLevel: 2 },
  ];
  const snap = (level: number | null, id: number) => ({ competencyId: id, employeeId: 1, processId: id, level, assessedDate: level === null ? null : "2026-12-31", targetLevel: 4 });
  it("shows the historical level, not today's, and keeps the assessment date", () => {
    const { rows, unassessed } = applySnapshot(current, [snap(2, 1), snap(4, 2), snap(1, 3)]);
    expect(rows.map((r) => r.currentLevel)).toEqual([2, 4, 1]);
    expect(rows[0].assessedDate).toBe("2026-12-31");
    expect(unassessed).toBe(0);
  });
  it("leaves out and counts pairs that had no assessment yet, never falling back to today's level", () => {
    const { rows, unassessed } = applySnapshot(current, [snap(null, 1), snap(4, 2)]);
    expect(rows.map((r) => r.competencyId)).toEqual([2]);
    expect(unassessed).toBe(2); // 1 had no assessment, 3 is missing from the snapshot
  });
});

describe("mock-mode snapshot (same rule as the server)", () => {
  const comps = [{ competencyId: 1, employeeId: 1, processId: 1, targetLevel: 4 }];
  const a = (assessmentId: number, assessedLevel: number, assessedDate: string) => ({ assessmentId, competencyId: 1, assessedLevel, assessedDate });
  const history = [a(1, 2, "2026-12-31"), a(2, 3, "2027-02-15"), a(3, 4, "2027-02-15")];
  it("includes the date itself, breaks same-day ties by the highest id, and is null before the first assessment", () => {
    const at = (d: string) => snapshotFromAssessments(comps, history, d).items[0].level;
    expect(at("2026-12-30")).toBeNull();
    expect(at("2026-12-31")).toBe(2);
    expect(at("2027-02-14")).toBe(2);
    expect(at("2027-02-15")).toBe(4);
  });
});
