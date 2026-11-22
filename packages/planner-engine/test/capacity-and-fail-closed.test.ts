import { describe, expect, it } from "vitest";
import { PlanningInputError, runPlanningPreview, type PlanPreview, type PlanningInput, type RuleConfig } from "../src/index.js";
import { avail, comp, emp, need, planningInput, proc, rules } from "./fixtures.js";

const ids = (p: PlanPreview) => p.recommendations.map((c) => c.candidateId);
const find = (p: PlanPreview, id: string) => [...p.recommendations, ...p.rejected].find((c) => c.candidateId === id)!;
const withCapacity = (n: number | null, maxActions = 10): Partial<RuleConfig> => ({
  trainer: { active: true, minLevel: 4, maxLearnersPerTrainer: n },
  actionLimit: { active: true, maxActions },
});

/** Learners at level 1 in P10 (rotation fails H2, so training only), plus the given trainers at level 4. */
function pool(learners: number[], trainers: number[], overrides: Partial<RuleConfig>): PlanningInput {
  const everyone = [...learners, ...trainers];
  return planningInput({
    employees: everyone.map((id) => emp(id)),
    processes: [proc(10, 1, 3)],
    competencies: [...learners.map((id) => comp(id, 10, 1, 2)), ...trainers.map((id) => comp(id, 10, 4, 4))],
    availability: everyone.map((id) => avail(id)),
    operationalNeeds: [need(10, 3)],
    rules: rules(overrides),
  });
}

const trainerLoad = (p: PlanPreview) => {
  const load = new Map<number, number>();
  for (const c of p.recommendations) if (c.trainer) load.set(c.trainer.employeeId, (load.get(c.trainer.employeeId) ?? 0) + 1);
  return load;
};

describe("trainer / mentor capacity (configurable learners per trainer per month; provisional default 2)", () => {
  it("capacity 2 with two trainers: two learners each, in ranking order, 4 of 6 learners selected", () => {
    const p = runPlanningPreview(pool([3, 4, 5, 6, 7, 8], [9, 11], withCapacity(2)));
    expect(ids(p)).toEqual(["3-10-training", "4-10-training", "5-10-training", "6-10-training"]);
    expect(p.recommendations.map((c) => c.trainer?.employeeId)).toEqual([9, 9, 11, 11]);
    expect([...trainerLoad(p).values()]).toEqual([2, 2]);
    expect(find(p, "7-10-training").decision).toMatchObject({ code: "constraint_after_selection", failedRules: ["H6"] });
  });

  it("changing the capacity changes the plan: 1, 2 and 3 with the same two trainers select 2, 4 and 6 learners", () => {
    const selected = (n: number) => runPlanningPreview(pool([3, 4, 5, 6, 7, 8], [9, 11], withCapacity(n))).summary.selected;
    expect([1, 2, 3].map(selected)).toEqual([2, 4, 6]);
  });

  it("a single trainer takes only one learner when capacity is 1 (multiple learners compete for one trainer)", () => {
    const p = runPlanningPreview(pool([3, 4, 5, 6], [9], withCapacity(1)));
    expect(ids(p)).toEqual(["3-10-training"]);
    expect(p.recommendations[0].trainer?.employeeId).toBe(9);
    for (const id of ["4-10-training", "5-10-training", "6-10-training"]) {
      const c = find(p, id);
      expect(c.feasible).toBe(true);
      expect(c.decision).toMatchObject({ status: "rejected", stage: "selection", code: "constraint_after_selection", failedRules: ["H6"] });
      expect(c.decision.status === "rejected" && c.decision.reasons[0]).toMatch(/already assigned 1 learner\(s\) this month \(trainer capacity 1\)/);
    }
  });

  it("re-checks capacity after each selection and moves later learners to the next trainer, then stops when all are used", () => {
    const p = runPlanningPreview(pool([3, 4, 5, 6], [9, 11], withCapacity(1)));
    expect(ids(p)).toEqual(["3-10-training", "4-10-training"]);
    expect(p.recommendations.map((c) => c.trainer?.employeeId)).toEqual([9, 11]);
    expect(find(p, "5-10-training").decision).toMatchObject({ code: "constraint_after_selection", failedRules: ["H6"] });
    expect(find(p, "6-10-training").decision).toMatchObject({ code: "constraint_after_selection", failedRules: ["H6"] });
  });

  it("never lets one trainer exceed the configured capacity, for any capacity", () => {
    for (const capacity of [1, 2, 3]) {
      const p = runPlanningPreview(pool([3, 4, 5, 6, 7, 8], [9, 11], withCapacity(capacity)));
      for (const load of trainerLoad(p).values()) expect(load).toBeLessThanOrEqual(capacity);
      expect(p.summary.selected).toBe(Math.min(6, capacity * 2));
    }
  });

  it("is configurable: 1 and 2 differ, and null means unlimited", () => {
    const selected = (n: number | null) => runPlanningPreview(pool([3, 4, 5, 6], [9], withCapacity(n))).summary.selected;
    expect([selected(1), selected(2), selected(null)]).toEqual([1, 2, 4]);
  });

  it("keeps the monthly action limit as a separate cap on the whole plan", () => {
    const p = runPlanningPreview(pool([3, 4, 5, 6], [9, 11, 12], withCapacity(1, 2)));
    expect(p.summary.selected).toBe(2);
    expect(find(p, "5-10-training").decision).toMatchObject({ code: "action_limit_reached", failedRules: ["H7"] });
  });

  it("respects scheduling conflicts: a trainer who has used their capacity cannot also be released for rotation", () => {
    // 9 is P10's trainer (capacity 1) and has a rotation gap in P11 (prerequisite 2 met); 1 is the learner in P10.
    const input = planningInput({
      employees: [1, 9, 12, 13].map((id) => emp(id)),
      processes: [proc(10, 1, 5), proc(11, 1, 1)],
      competencies: [comp(1, 10, 1, 2), comp(9, 10, 4, 4), comp(9, 11, 2, 3), comp(12, 11, 4, 4), comp(13, 10, 3, 3)],
      availability: [1, 9, 12, 13].map((id) => avail(id)),
      operationalNeeds: [need(10, 5), need(11, 1)],
      rules: rules(withCapacity(1)),
    });
    const p = runPlanningPreview(input);
    expect(ids(p)[0]).toBe("1-10-training");
    expect(find(p, "9-11-job_rotation").decision).toMatchObject({ code: "learner_committed" });
  });

  it("is deterministic, including for shuffled input", () => {
    const input = pool([3, 4, 5, 6], [9, 11], withCapacity(1));
    const shuffled: PlanningInput = { ...input, employees: [...input.employees].reverse(), competencies: [...input.competencies].reverse(), availability: [...input.availability].reverse() };
    expect(JSON.stringify(runPlanningPreview(shuffled))).toBe(JSON.stringify(runPlanningPreview(input)));
    expect(JSON.stringify(runPlanningPreview(input))).toBe(JSON.stringify(runPlanningPreview(input)));
  });
});

describe("fail closed: essential hard constraints must be active", () => {
  const essential: [string, string, Partial<RuleConfig>][] = [
    ["H1", "process restriction", { restriction: { active: false } }],
    ["H2", "prerequisite competency", { prerequisite: { active: false, minLevel: 2 } }],
    ["H3", "employee availability", { availability: { active: false, partialPolicy: "training_only" } }],
    ["H4", "minimum operational coverage", { minimumCoverage: { active: false } }],
    ["H5", "shift compatibility", { shiftCompatibility: { active: false } }],
    ["H6", "trainer / mentor availability", { trainer: { active: false, minLevel: 4, maxLearnersPerTrainer: 1 } }],
  ];

  it.each(essential)("refuses to generate recommendations when %s (%s) is inactive", (id, label, override) => {
    const run = () => runPlanningPreview({ ...pool([3], [9], {}), rules: rules(override) });
    expect(run).toThrow(PlanningInputError);
    try {
      run();
    } catch (e) {
      const issues = (e as PlanningInputError).issues;
      expect(issues).toHaveLength(1);
      expect(issues[0]).toContain(`Hard constraint ${id} (${label}) must be active`);
      expect(issues[0]).toContain("Administrator");
    }
  });

  it("lists every inactive essential rule at once", () => {
    expect(() =>
      runPlanningPreview({ ...pool([3], [9], {}), rules: rules({ availability: { active: false, partialPolicy: "training_only" }, shiftCompatibility: { active: false } }) }),
    ).toThrow(/H3[\s\S]*H5/);
  });

  it("rejects invalid essential configuration", () => {
    const base = pool([3], [9], {});
    expect(() => runPlanningPreview({ ...base, rules: rules({ trainer: { active: true, minLevel: 9, maxLearnersPerTrainer: 1 } }) })).toThrow(/Mentor level/);
    expect(() => runPlanningPreview({ ...base, rules: rules({ trainer: { active: true, minLevel: 4, maxLearnersPerTrainer: 0 } }) })).toThrow(/Mentor capacity/);
    expect(() => runPlanningPreview({ ...base, rules: rules({ availability: { active: true, partialPolicy: "maybe" as never } }) })).toThrow(/Partial-availability/);
  });

  it("keeps certification and the monthly limit conditional", () => {
    const base = pool([3], [9], {});
    expect(() => runPlanningPreview({ ...base, rules: rules({ certification: { active: false, requiredProcessIds: [] } }) })).not.toThrow();
    expect(() => runPlanningPreview({ ...base, rules: rules({ actionLimit: { active: false, maxActions: 1 } }) })).not.toThrow();
  });

  it("applies certification only to the processes that require it", () => {
    // P10 requires certification; P11 does not. Learner 1 is uncertified in both; trainer 9 is certified in P10.
    const input = planningInput({
      employees: [1, 9, 12].map((id) => emp(id)),
      processes: [proc(10, 1, 3), proc(11, 1, 3)],
      competencies: [comp(1, 10, 1, 2), comp(1, 11, 1, 2), comp(9, 10, 4, 4), comp(12, 11, 4, 4)],
      availability: [1, 9, 12].map((id) => avail(id)),
      operationalNeeds: [need(10, 3), need(11, 3)],
      eligibility: [{ employeeId: 9, processId: 10, eligibilityType: "certification", status: "certified" }],
      rules: rules({ certification: { active: true, requiredProcessIds: [10] }, ...withCapacity(1) }),
    } as never);
    const p = runPlanningPreview(input);
    expect(find(p, "1-10-training").decision).toMatchObject({ status: "rejected", failedRules: expect.arrayContaining(["H1"]) });
    expect(find(p, "1-11-training").decision.status).toBe("selected");
  });
});
