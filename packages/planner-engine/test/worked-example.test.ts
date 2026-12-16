// ENGINEERING_RULES.md rule 16: the first engine test is the worked example (FYP1 Table 3.1, 3 employees × 3 processes).
// Process parameters, needs and weights are the synthetic values recorded with the hand calculation in
// docs/decisions.md ("Worked example"). A = 1, B = 2, C = 3.
import { describe, expect, it } from "vitest";
import { analyseCoverage, analyseSkillGaps, runPlanningPreview } from "../src/index.js";
import { avail, comp, emp, need, planningInput, proc, rules } from "./fixtures.js";

const input = planningInput({
  employees: [emp(1), emp(2), emp(3)],
  processes: [proc(1, 2, 3), proc(2, 2, 5), proc(3, 1, 2)],
  competencies: [
    comp(1, 1, 3, 4), comp(1, 2, 2, 3), comp(1, 3, 0, 0),
    comp(2, 1, 4, 4), comp(2, 2, 1, 3), comp(2, 3, 2, 3),
    comp(3, 1, 2, 3), comp(3, 2, 3, 3), comp(3, 3, 1, 2),
  ],
  availability: [avail(1), avail(2), avail(3)],
  operationalNeeds: [need(1, 3), need(2, 4), need(3, 2)],
});

describe("worked example (FYP1 Table 3.1)", () => {
  it("calculates every skill gap as max(0, target − current)", () => {
    const report = analyseSkillGaps(input, input.rules);
    const gaps = Object.fromEntries(report.rows.map((r) => [`${r.employeeId}${"ABC"[r.processId - 1]}`, r.gap]));
    expect(gaps).toEqual({ "1A": 1, "1B": 1, "1C": 0, "2A": 0, "2B": 2, "2C": 1, "3A": 1, "3B": 0, "3C": 1 });
    expect(report.summary).toMatchObject({ openGaps: 6, totalGapLevels: 7, plannableGaps: 6, employeesWithGaps: 3 });
  });

  it("counts qualified backups at level 3+ and classifies coverage", () => {
    const report = analyseCoverage(input);
    expect(report.processes.map((p) => [p.baseline.qualifiedCount, p.baseline.status])).toEqual([
      [2, "at_minimum"],
      [1, "below_minimum"],
      [0, "below_minimum"],
    ]);
    expect(report.processes.map((p) => p.baseline.deficit)).toEqual([0, 1, 1]);
  });

  const preview = runPlanningPreview(input);
  const all = [...preview.recommendations, ...preview.rejected].sort((a, b) => a.priorityRank - b.priorityRank);

  it("scores each gap with min–max factors and the configured weights", () => {
    const score = (id: string) => all.find((c) => c.candidateId === id)!.priorityScore;
    expect(score("2-2-training")).toBe(1);
    expect(score("1-2-training")).toBe(0.65);
    expect(score("2-3-training")).toBe(0.3);
    expect(score("3-3-training")).toBe(0.3);
    expect(score("1-1-training")).toBe(0.141667);
    expect(score("3-1-training")).toBe(0.141667);
    const e1a = all.find((c) => c.candidateId === "1-1-job_rotation")!.score;
    expect([e1a.skillGap.normalised, e1a.backupRisk.normalised, e1a.criticality.normalised, e1a.operationalNeed.normalised]).toEqual([0, 0, 0.333333, 0.5]);
    expect([e1a.criticality.contribution, e1a.operationalNeed.contribution]).toEqual([0.066667, 0.075]);
  });

  it("ranks by priority, gap, criticality, employee id, then rotation before training", () => {
    expect(all.map((c) => c.candidateId)).toEqual([
      "2-2-job_rotation", "2-2-training",
      "1-2-job_rotation", "1-2-training",
      "2-3-job_rotation", "2-3-training",
      "3-3-job_rotation", "3-3-training",
      "1-1-job_rotation", "1-1-training",
      "3-1-job_rotation", "3-1-training",
    ]);
  });

  it("never lets a high score override a hard constraint", () => {
    const failed = (id: string) => {
      const d = all.find((c) => c.candidateId === id)!.decision;
      return d.status === "rejected" ? d.failedRules : [];
    };
    expect(failed("2-2-job_rotation")).toEqual(["H2", "H4"]);
    expect(failed("2-2-training")).toEqual(["H6"]);
    expect(failed("1-2-job_rotation")).toEqual(["H4"]);
    expect(failed("3-1-job_rotation")).toEqual(["H4"]);
  });

  it("selects greedily and explains each recommendation", () => {
    expect(preview.recommendations.map((c) => [c.candidateId, c.trainer?.employeeId ?? null])).toEqual([
      ["1-1-job_rotation", null],
      ["3-1-training", 2],
    ]);
    const duplicate = preview.rejected.find((c) => c.candidateId === "1-1-training")!.decision;
    expect(duplicate).toMatchObject({ status: "rejected", stage: "selection", code: "pair_already_selected" });
    expect(preview.summary).toEqual({
      openGaps: 6,
      plannableGaps: 6,
      candidates: 12,
      feasible: 3,
      selected: 2,
      rejectedAtFeasibility: 9,
      rejectedAtSelection: 1,
      actionLimit: 3,
      limitReached: false,
    });
    const first = preview.recommendations[0].explanation;
    expect(first[0]).toBe("E1 is at level 3 in P1 with target 4: skill gap 1.");
    expect(first[1]).toContain("Priority 0.142 = skill gap 0.000 + backup risk 0.000 + criticality 0.067 + operational need 0.075");
    expect(first.at(-1)).toContain("Recommended:");
  });

  it("uses the threshold from the configuration, not a constant", () => {
    const strict = analyseCoverage({ ...input, rules: rules({ qualifiedThreshold: 4 }) });
    expect(strict.processes.map((p) => p.baseline.qualifiedCount)).toEqual([1, 0, 0]);
  });
});
