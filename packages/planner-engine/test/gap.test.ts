import { describe, expect, it } from "vitest";
import { PlanningInputError, analyseSkillGaps, skillGap, type WorkforceData } from "../src/index.js";
import { comp, emp, proc, rules } from "./fixtures.js";

const data = (competencies: WorkforceData["competencies"], extra: Partial<WorkforceData> = {}): WorkforceData => ({
  employees: [emp(1), emp(2)],
  processes: [proc(1, 2, 3), proc(2, 2, 3)],
  competencies,
  eligibility: [],
  ...extra,
});

describe("skill gap formula (FR-23)", () => {
  it("is max(0, target − current) over the 0–4 scale", () => {
    expect([skillGap(0, 0), skillGap(0, 4), skillGap(2, 3), skillGap(4, 4), skillGap(4, 2), skillGap(1, 4)]).toEqual([0, 4, 1, 0, 0, 3]);
  });

  it("reports current, target, gap and an explanation for every pair", () => {
    const row = analyseSkillGaps(data([comp(1, 1, 2, 4)]), rules()).rows[0];
    expect(row).toMatchObject({ currentLevel: 2, targetLevel: 4, gap: 2, plannable: true, assessed: true, flags: [] });
    expect(row.explanation).toBe("max(0, 4 − 2) = 2. Open gap; it becomes a candidate action.");
  });

  it("returns rows in employee then process order whatever the input order", () => {
    const report = analyseSkillGaps(data([comp(2, 2, 1, 2), comp(1, 2, 1, 2), comp(2, 1, 1, 2), comp(1, 1, 1, 2)]), rules());
    expect(report.rows.map((r) => [r.employeeId, r.processId])).toEqual([[1, 1], [1, 2], [2, 1], [2, 2]]);
  });
});

describe("level 0, assessments and missing records", () => {
  it("does not plan current 0 with target > 0 while U-01 is open", () => {
    const report = analyseSkillGaps(data([comp(1, 1, 0, 2, 0)]), rules());
    expect(report.rows[0]).toMatchObject({ gap: 2, plannable: false, flags: ["not_assessed", "level0_policy_unresolved"] });
    expect(report.summary).toMatchObject({ openGaps: 1, plannableGaps: 0, level0Excluded: 1 });
    expect(report.warnings.map((w) => w.code)).toContain("level0_policy_unresolved");
  });

  it("plans level-0 gaps only when the policy is set to include", () => {
    const report = analyseSkillGaps(data([comp(1, 1, 0, 2)]), rules({ level0Policy: "include" }));
    expect(report.rows[0].plannable).toBe(true);
    expect(report.summary.level0Planned).toBe(1);
  });

  it("treats 0/0 as not required, not as a missing assessment", () => {
    expect(analyseSkillGaps(data([comp(1, 1, 0, 0, 0)]), rules()).rows[0].flags).toEqual([]);
  });

  it("flags an in-scope level with no assessment", () => {
    const report = analyseSkillGaps(data([comp(1, 1, 2, 3, 0)]), rules());
    expect(report.rows[0]).toMatchObject({ assessed: false, plannable: true, flags: ["not_assessed"] });
    expect(report.summary.notAssessed).toBe(1);
  });

  it("distinguishes a missing competency record from level 0", () => {
    const report = analyseSkillGaps(data([comp(1, 1, 1, 2)]), rules());
    expect(report.summary.missingPairs).toBe(3);
    expect(report.rows).toHaveLength(1);
    expect(report.warnings.map((w) => w.code)).toContain("missing_competency_records");
  });

  it("flags and excludes levels outside 0–4", () => {
    const report = analyseSkillGaps(data([comp(1, 1, 2, 5), comp(1, 2, -1, 2)]), rules());
    expect(report.rows.every((r) => r.flags.includes("invalid_levels") && !r.plannable && r.gap === 0)).toBe(true);
    expect(report.summary.invalidRecords).toBe(2);
  });

  it("skips inactive employees and processes", () => {
    const report = analyseSkillGaps(
      data([comp(1, 1, 1, 2), comp(2, 1, 1, 2), comp(1, 2, 1, 2)], { employees: [emp(1), emp(2, false)], processes: [proc(1, 2, 3), proc(2, 2, 3, false)] }),
      rules(),
    );
    expect(report.rows.map((r) => [r.employeeId, r.processId])).toEqual([[1, 1]]);
    expect(report.summary.inactiveSkipped).toBe(2);
  });

  it("marks gaps in processes below their baseline minimum (FR-25)", () => {
    const report = analyseSkillGaps(data([comp(1, 1, 3, 3), comp(2, 1, 1, 2), comp(1, 2, 3, 3), comp(2, 2, 3, 4)]), rules());
    expect(report.rows.find((r) => r.employeeId === 2 && r.processId === 1)!.processBelowMinimum).toBe(true);
    expect(report.rows.find((r) => r.employeeId === 2 && r.processId === 2)!.processBelowMinimum).toBe(false);
  });

  it("rejects an invalid threshold", () => {
    expect(() => analyseSkillGaps(data([]), rules({ qualifiedThreshold: 0 }))).toThrow(PlanningInputError);
  });

  it("handles an empty matrix", () => {
    const report = analyseSkillGaps({ employees: [], processes: [], competencies: [], eligibility: [] }, rules());
    expect(report.rows).toEqual([]);
    expect(report.summary.openGaps).toBe(0);
  });
});



