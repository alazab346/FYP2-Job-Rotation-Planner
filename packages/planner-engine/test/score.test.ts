import { describe, expect, it } from "vitest";
import { PlanningInputError, normalise, runPlanningPreview, scoreGaps, scoringIssues } from "../src/index.js";
import { avail, comp, emp, need, planningInput, proc, scoring } from "./fixtures.js";

describe("normalisation (FR-28)", () => {
  it("min–max maps the observed range onto 0–1", () => {
    expect(normalise([1, 2, 3], "min_max", 4)).toEqual([0, 0.5, 1]);
  });
  it("min–max with zero variance gives 1 for a positive value and 0 for zero", () => {
    expect(normalise([2, 2], "min_max", 4)).toEqual([1, 1]);
    expect(normalise([0, 0], "min_max", 4)).toEqual([0, 0]);
  });
  it("missing values normalise to 0 and do not move the range", () => {
    expect(normalise([null, 2, 4], "min_max", 5)).toEqual([0, 0, 1]);
    expect(normalise([null, null], "min_max", 5)).toEqual([0, 0]);
  });
  it("max_scale divides by the scale maximum and clamps", () => {
    expect(normalise([2, 4, 6, -1, null], "max_scale", 4)).toEqual([0.5, 1, 1, 0, 0]);
  });
});

describe("weighted priority score (FR-29)", () => {
  const gaps = [
    { skillGap: 1, backupRisk: 0, criticality: 2, operationalNeed: 3 },
    { skillGap: 2, backupRisk: 2, criticality: 5, operationalNeed: null },
  ];
  const scales = { skillGap: 4, criticality: 5, operationalNeed: 5, backupRisk: 4 };

  it("returns raw, normalised, weight and contribution for every factor", () => {
    const [low, high] = scoreGaps(gaps, scoring(), scales);
    expect(high.skillGap).toEqual({ raw: 2, normalised: 1, weight: 0.35, contribution: 0.35 });
    expect(high.operationalNeed).toEqual({ raw: null, normalised: 0, weight: 0.15, contribution: 0 });
    expect(low.operationalNeed).toEqual({ raw: 3, normalised: 1, weight: 0.15, contribution: 0.15 });
    expect(high.total).toBe(0.85);
    expect(low.total).toBe(0.15);
  });

  it("totals equal the sum of contributions", () => {
    for (const b of scoreGaps(gaps, scoring({ normalizationMethod: "max_scale" }), scales)) {
      const sum = b.skillGap.contribution + b.backupRisk.contribution + b.criticality.contribution + b.operationalNeed.contribution;
      expect(Math.abs(sum - b.total)).toBeLessThan(1e-5);
    }
  });

  it("uses the configured weights, not constants", () => {
    const [, high] = scoreGaps(gaps, scoring({ skillGapWeight: 1, backupRiskWeight: 0, criticalityWeight: 0, operationalNeedWeight: 0 }), scales);
    expect(high.total).toBe(1);
  });
});

describe("scoring configuration validation (FR-27)", () => {
  it("accepts the development configuration", () => {
    expect(scoringIssues(scoring())).toEqual([]);
  });
  it("rejects weights that do not sum to 1 (e.g. 0.40 + 0.30 + 0.20 + 0.15 = 1.05)", () => {
    expect(scoringIssues(scoring({ skillGapWeight: 0.4 }))).toEqual(["Scoring weights must sum to 1."]);
  });
  it("rejects negative, above-1 and non-finite weights and unknown methods", () => {
    expect(scoringIssues(scoring({ skillGapWeight: -0.1, operationalNeedWeight: 0.6 }))).toHaveLength(1);
    expect(scoringIssues(scoring({ skillGapWeight: Number.NaN }))).toHaveLength(1);
    expect(scoringIssues(scoring({ normalizationMethod: "z_score" as never }))).toHaveLength(1);
  });
  it("refuses to plan without a valid configuration", () => {
    const base = planningInput({ employees: [emp(1)], processes: [proc(1, 1, 3)], competencies: [comp(1, 1, 1, 2)], availability: [avail(1)], operationalNeeds: [need(1, 3)] });
    expect(() => runPlanningPreview({ ...base, scoring: null })).toThrow(PlanningInputError);
    expect(() => runPlanningPreview({ ...base, scoring: scoring({ skillGapWeight: 0.4 }) })).toThrow(/sum to 1/);
  });
});
