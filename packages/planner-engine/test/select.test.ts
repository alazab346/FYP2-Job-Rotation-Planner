import { describe, expect, it } from "vitest";
import { PlanningInputError, comparePriority, runPlanningPreview, type PlanPreview, type PlanningInput } from "../src/index.js";
import { avail, comp, emp, need, planningInput, proc, rules, scoring } from "./fixtures.js";

const ids = (p: PlanPreview) => p.recommendations.map((c) => c.candidateId);
const decisionOf = (p: PlanPreview, id: string) => [...p.recommendations, ...p.rejected].find((c) => c.candidateId === id)!.decision;

/** Six learners at level 1 in P10 (training only: rotation fails H2) and one trainer (employee 9). */
function trainingPool(maxActions: number): PlanningInput {
  const learners = [3, 4, 5, 6, 7, 8];
  return planningInput({
    employees: [...learners, 9].map((id) => emp(id)),
    processes: [proc(10, 1, 3)],
    competencies: [...learners.map((id) => comp(id, 10, 1, 2)), comp(9, 10, 4, 4)],
    availability: [...learners, 9].map((id) => avail(id)),
    operationalNeeds: [need(10, 3)],
    rules: rules({ actionLimit: { active: true, maxActions } }),
  });
}

describe("H7 monthly action limit", () => {
  it("LM-N1 stops at the limit and says why the rest were not selected", () => {
    const p = runPlanningPreview(trainingPool(3));
    expect(ids(p)).toEqual(["3-10-training", "4-10-training", "5-10-training"]);
    expect(decisionOf(p, "6-10-training")).toMatchObject({ status: "rejected", stage: "selection", code: "action_limit_reached", failedRules: ["H7"] });
    expect(p.summary).toMatchObject({ selected: 3, actionLimit: 3, limitReached: true });
    expect(p.recommendations[2].checks.at(-1)).toMatchObject({ ruleId: "H7", result: "pass", reason: "Action 3 of at most 3 in this monthly plan." });
  });

  it("LM-P1 selects every feasible action when the limit is not reached", () => {
    const p = runPlanningPreview(trainingPool(1000));
    expect(p.summary).toMatchObject({ feasible: 6, selected: 6, limitReached: false });
  });

  it("is unlimited when the rule is inactive", () => {
    const p = runPlanningPreview({ ...trainingPool(1), rules: rules({ actionLimit: { active: false, maxActions: 1 } }) });
    expect(p.summary).toMatchObject({ selected: 6, actionLimit: null });
  });
});

describe("state-dependent constraints after each selection (FR-33)", () => {
  // Employees 1–3 back up P3 (min 2). 1 and 2 each have a rotation gap in P10; 9 trains in P10.
  const input = planningInput({
    employees: [1, 2, 3, 9].map((id) => emp(id)),
    processes: [proc(3, 2, 3), proc(10, 1, 3)],
    competencies: [comp(1, 3, 3, 3), comp(2, 3, 3, 3), comp(3, 3, 3, 3), comp(1, 10, 2, 3), comp(2, 10, 2, 3), comp(9, 10, 4, 4)],
    availability: [1, 2, 3, 9].map((id) => avail(id)),
    operationalNeeds: [need(10, 3)],
    rules: rules({ actionLimit: { active: true, maxActions: 10 } }),
  });
  const p = runPlanningPreview(input);

  it("re-checks coverage: the second rotation would leave P3 below its minimum", () => {
    expect(decisionOf(p, "1-10-job_rotation")).toMatchObject({ status: "selected", selectionOrder: 1 });
    const second = decisionOf(p, "2-10-job_rotation");
    expect(second).toMatchObject({ status: "rejected", stage: "selection", code: "constraint_after_selection", failedRules: ["H4"] });
    expect(second.status === "rejected" && second.reasons[0]).toContain("after earlier selections");
  });

  it("falls back to the feasible training alternative for the same gap", () => {
    expect(ids(p)).toEqual(["1-10-job_rotation", "2-10-training"]);
    expect(decisionOf(p, "1-10-training")).toMatchObject({ code: "pair_already_selected" });
  });

  it("each rotation alone was feasible at the feasibility stage", () => {
    const all = [...p.recommendations, ...p.rejected];
    expect(all.find((c) => c.candidateId === "2-10-job_rotation")!.feasible).toBe(true);
  });
});

describe("trainers and conflicting assignments (E-07)", () => {
  it("respects a configured mentor capacity and re-assigns to another trainer", () => {
    const base = trainingPool(10);
    const oneTrainer = runPlanningPreview({ ...base, rules: rules({ trainer: { active: true, minLevel: 4, maxLearnersPerTrainer: 2 }, actionLimit: { active: true, maxActions: 10 } }) });
    expect(oneTrainer.summary.selected).toBe(2);
    expect(decisionOf(oneTrainer, "5-10-training")).toMatchObject({ code: "constraint_after_selection", failedRules: ["H6"] });

    const twoTrainers = runPlanningPreview({
      ...base,
      employees: [...base.employees, emp(11)],
      competencies: [...base.competencies, comp(11, 10, 4, 4)],
      availability: [...base.availability, avail(11)],
      rules: rules({ trainer: { active: true, minLevel: 4, maxLearnersPerTrainer: 2 }, actionLimit: { active: true, maxActions: 10 } }),
    });
    expect(twoTrainers.recommendations.map((c) => c.trainer?.employeeId)).toEqual([9, 9, 11, 11]);
  });

  // Employee 9 is P10's only trainer and has their own rotation gap in P11; 13 is a second P10 backup,
  // so releasing 9 keeps P10 at its minimum (H4 passes).
  const shared = (p11Criticality: number) =>
    planningInput({
      employees: [1, 9, 12, 13].map((id) => emp(id)),
      processes: [proc(10, 1, 1), proc(11, 2, p11Criticality)],
      competencies: [comp(1, 10, 1, 2), comp(9, 10, 4, 4), comp(9, 11, 2, 3), comp(12, 11, 4, 4), comp(13, 10, 3, 3)],
      availability: [1, 9, 12, 13].map((id) => avail(id)),
      operationalNeeds: [need(10, 1), need(11, 5)],
      rules: rules({ actionLimit: { active: true, maxActions: 10 } }),
    });

  it("a released employee cannot then act as a trainer", () => {
    const p = runPlanningPreview(shared(5));
    expect(ids(p)[0]).toBe("9-11-job_rotation");
    expect(decisionOf(p, "1-10-training")).toMatchObject({ code: "constraint_after_selection", failedRules: ["H6"] });
  });

  it("a committed trainer is not released for rotation", () => {
    const p = runPlanningPreview({ ...shared(1), operationalNeeds: [need(10, 5), need(11, 1)], processes: [proc(10, 1, 5), proc(11, 1, 1)] });
    expect(ids(p)[0]).toBe("1-10-training");
    expect(decisionOf(p, "9-11-job_rotation")).toMatchObject({ code: "learner_committed" });
  });
});

describe("deterministic ordering", () => {
  it("breaks ties by gap, then criticality, then employee id", () => {
    const base = { candidateId: "", processId: 1, actionType: "training" as const, currentLevel: 1, targetLevel: 2, score: { total: 0.5 } as never };
    const a = { ...base, employeeId: 2, gap: 1, criticality: 3 };
    expect(comparePriority({ ...a, gap: 2 }, a)).toBeLessThan(0);
    expect(comparePriority({ ...a, criticality: 4 }, a)).toBeLessThan(0);
    expect(comparePriority({ ...a, employeeId: 1 }, a)).toBeLessThan(0);
    expect(comparePriority({ ...a, actionType: "job_rotation" }, a)).toBeLessThan(0);
  });

  it("orders equal scores by gap when the gap weight is 0", () => {
    const p = runPlanningPreview(
      planningInput({
        employees: [1, 2, 9].map((id) => emp(id)),
        processes: [proc(10, 1, 3)],
        competencies: [comp(1, 10, 1, 2), comp(2, 10, 1, 3), comp(9, 10, 4, 4)],
        availability: [1, 2, 9].map((id) => avail(id)),
        operationalNeeds: [need(10, 3)],
        scoring: scoring({ skillGapWeight: 0, backupRiskWeight: 0.5, criticalityWeight: 0.25, operationalNeedWeight: 0.25 }),
      }),
    );
    expect(ids(p)).toEqual(["2-10-training", "1-10-training"]);
  });

  it("gives identical output for repeated runs and shuffled input", () => {
    const input = trainingPool(3);
    const shuffled: PlanningInput = {
      ...input,
      employees: [...input.employees].reverse(),
      competencies: [...input.competencies].reverse(),
      availability: [...input.availability].reverse(),
    };
    expect(JSON.stringify(runPlanningPreview(input))).toBe(JSON.stringify(runPlanningPreview(input)));
    expect(JSON.stringify(runPlanningPreview(shuffled))).toBe(JSON.stringify(runPlanningPreview(input)));
  });
});

describe("empty, missing and invalid input", () => {
  it("returns an empty plan for an empty workforce", () => {
    const p = runPlanningPreview(planningInput({}));
    expect(p.summary).toMatchObject({ candidates: 0, selected: 0 });
    expect(p.recommendations).toEqual([]);
  });

  it("rejects everyone, with a warning, when the period has no availability", () => {
    const p = runPlanningPreview({ ...trainingPool(3), availability: [] });
    expect(p.summary.selected).toBe(0);
    expect(p.rejected.every((c) => c.decision.status === "rejected" && c.decision.failedRules.includes("H3"))).toBe(true);
    expect(p.warnings.map((w) => w.code)).toContain("no_availability_data");
  });

  it("warns about missing operational need and processes without a trainer", () => {
    const p = runPlanningPreview({ ...trainingPool(3), operationalNeeds: [], competencies: trainingPool(3).competencies.filter((c) => c.employeeId !== 9) });
    expect(p.warnings.map((w) => w.code)).toEqual(expect.arrayContaining(["missing_operational_need", "no_internal_trainer"]));
  });

  it("refuses invalid periods and rules", () => {
    expect(() => runPlanningPreview({ ...trainingPool(3), period: "2027-13" })).toThrow(PlanningInputError);
    expect(() => runPlanningPreview({ ...trainingPool(3), rules: rules({ actionLimit: { active: true, maxActions: 0 } }) })).toThrow(/action limit/);
    expect(() => runPlanningPreview({ ...trainingPool(3), rules: rules({ prerequisite: { active: true, minLevel: 7 } }) })).toThrow(/Prerequisite/);
  });

  it("lists the conditional monthly limit among inactive rules in the warnings", () => {
    const p = runPlanningPreview({ ...trainingPool(3), rules: rules({ actionLimit: { active: false, maxActions: 1 } }) });
    expect(p.warnings.find((w) => w.code === "inactive_rules")!.message).toContain("H7");
  });
});
