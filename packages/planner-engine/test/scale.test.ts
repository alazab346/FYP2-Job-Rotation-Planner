// Larger synthetic workforce (deterministic LCG, fixed seed) to check run time and determinism at scale.
import { describe, expect, it } from "vitest";
import { analyseCoverage, analyseSkillGaps, runPlanningPreview, type PlanningInput } from "../src/index.js";
import { PERIOD, avail, comp, emp, need, planningInput, proc, rules } from "./fixtures.js";

function lcg(seed: number) {
  let s = seed >>> 0;
  return () => (s = (Math.imul(1664525, s) + 1013904223) >>> 0) / 2 ** 32;
}

function workforce(employees: number, processes: number): PlanningInput {
  const rand = lcg(20261122);
  const pick = (n: number) => Math.floor(rand() * n);
  const statuses = ["available", "available", "available", "available", "available", "available", "partial", "unavailable"];
  const competencies = [];
  for (let e = 1; e <= employees; e++)
    for (let p = 1; p <= processes; p++) {
      const current = pick(5);
      competencies.push(comp(e, p, current, current === 0 ? 0 : Math.min(4, current + pick(2))));
    }
  return planningInput({
    employees: Array.from({ length: employees }, (_, i) => emp(i + 1)),
    processes: Array.from({ length: processes }, (_, i) => proc(i + 1, 2 + pick(employees / 10), 1 + pick(5))),
    competencies,
    availability: Array.from({ length: employees }, (_, i) => avail(i + 1, statuses[pick(statuses.length)], rand() < 0.5 ? "A" : "B")),
    operationalNeeds: Array.from({ length: processes }, (_, i) => need(i + 1, 1 + pick(5), PERIOD)),
    rules: rules({ actionLimit: { active: true, maxActions: 60 } }),
  });
}

describe("scale", () => {
  const input = workforce(500, 25);

  it("plans 500 employees × 25 processes quickly and deterministically", () => {
    const started = performance.now();
    const first = runPlanningPreview(input);
    const elapsed = performance.now() - started;
    console.info(`scale: ${first.summary.candidates} candidates, ${first.summary.selected} selected in ${elapsed.toFixed(0)} ms`);
    expect(first.summary.candidates).toBeGreaterThan(1000);
    expect(first.summary.selected).toBe(60);
    expect(elapsed).toBeLessThan(10_000);
    expect(JSON.stringify(runPlanningPreview(input))).toBe(JSON.stringify(first));
  });

  it("analyses gaps and coverage at the same size", () => {
    const started = performance.now();
    analyseSkillGaps(input, input.rules);
    analyseCoverage(input);
    const elapsed = performance.now() - started;
    console.info(`scale: gaps + coverage in ${elapsed.toFixed(0)} ms`);
    expect(elapsed).toBeLessThan(5_000);
  });
});
