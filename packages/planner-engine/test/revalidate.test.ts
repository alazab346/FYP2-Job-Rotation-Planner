import { describe, expect, it } from "vitest";
import { PlanningInputError, revalidateActions, runPlanningPreview, type PlannedAction, type PlanningInput, type RuleConfig } from "../src/index.js";
import { avail, cert, comp, emp, need, planningInput, proc, restrict, rules } from "./fixtures.js";

const results = (checks: { ruleId: string; result: string }[]) => Object.fromEntries(checks.map((c) => [c.ruleId, c.result]));
const train = (key: string, employeeId: number, processId: number, trainerId?: number | null): PlannedAction => ({ key, employeeId, processId, actionType: "training", trainerId });
const rotate = (key: string, employeeId: number, processId: number): PlannedAction => ({ key, employeeId, processId, actionType: "job_rotation" });

/** Learners 3–6 at level 1 in P10, trainers 9 and 11 at level 4; capacity and limit configurable. */
function pool(overrides: Partial<RuleConfig> = {}, extra: Partial<PlanningInput> = {}): PlanningInput {
  const people = [3, 4, 5, 6, 9, 11];
  return planningInput({
    employees: people.map((id) => emp(id)),
    processes: [proc(10, 1, 3)],
    competencies: [3, 4, 5, 6].map((id) => comp(id, 10, 1, 2)).concat([comp(9, 10, 4, 4), comp(11, 10, 4, 4)]),
    availability: people.map((id) => avail(id)),
    operationalNeeds: [need(10, 3)],
    rules: rules({ trainer: { active: true, minLevel: 4, maxLearnersPerTrainer: 2 }, actionLimit: { active: true, maxActions: 10 }, ...overrides }),
    ...extra,
  });
}

describe("revalidateActions (FR-36)", () => {
  it("accepts every recommendation of an unchanged preview, with the same trainers", () => {
    const input = pool();
    const preview = runPlanningPreview(input);
    const planned = preview.recommendations.map((r) => ({ key: r.candidateId, employeeId: r.employeeId, processId: r.processId, actionType: r.actionType, trainerId: r.trainer?.employeeId ?? null }));
    const out = revalidateActions(input, planned);
    expect(out.every((r) => r.feasible)).toBe(true);
    expect(out.map((r) => r.trainerId)).toEqual(preview.recommendations.map((r) => r.trainer?.employeeId ?? null));
    expect(out[0].checks.map((c) => c.ruleId)).toEqual(["H1", "H2", "H3", "H4", "H5", "H6", "H7"]);
  });

  it("enforces trainer capacity across the plan, counting earlier actions", () => {
    const out = revalidateActions(pool(), [train("a", 3, 10, 9), train("b", 4, 10, 9), train("c", 5, 10, 9)]);
    expect(out.map((r) => r.feasible)).toEqual([true, true, false]);
    expect(results(out[2].checks).H6).toBe("fail");
    expect(out[2].reasons[0]).toMatch(/H6: Trainer E9 cannot train in 2027-01: already assigned 2 learner\(s\)/);
  });

  it("lets the engine pick another trainer when none is fixed", () => {
    const out = revalidateActions(pool(), [train("a", 3, 10, 9), train("b", 4, 10, 9), train("c", 5, 10)]);
    expect(out[2]).toMatchObject({ feasible: true, trainerId: 11 });
  });

  it("rejects a trainer who does not qualify", () => {
    const out = revalidateActions(pool(), [train("a", 3, 10, 4)]);
    expect(out[0].feasible).toBe(false);
    expect(out[0].reasons[0]).toContain("is not a qualifying trainer");
  });

  it("detects availability changed after the draft was saved", () => {
    const input = pool({}, { availability: [avail(3, "unavailable"), ...[4, 5, 6, 9, 11].map((id) => avail(id))] });
    const out = revalidateActions(input, [train("a", 3, 10, 9)]);
    expect(results(out[0].checks).H3).toBe("fail");
    expect(out[0].reasons.join(" ")).toContain("unavailable");
  });

  it("detects a trainer who became unavailable", () => {
    const input = pool({}, { availability: [avail(9, "on_leave"), ...[3, 4, 5, 6, 11].map((id) => avail(id))] });
    expect(results(revalidateActions(input, [train("a", 3, 10, 9)])[0].checks).H6).toBe("fail");
  });

  it("applies new restriction and revoked certification records (H1)", () => {
    const restricted = pool({}, { eligibility: [restrict(3, 10)] });
    expect(results(revalidateActions(restricted, [train("a", 3, 10, 9)])[0].checks).H1).toBe("fail");

    const certified = pool({ certification: { active: true, requiredProcessIds: [10] } }, { eligibility: [cert(3, 10, "certified"), cert(9, 10, "certified")] });
    expect(revalidateActions(certified, [train("a", 3, 10, 9)])[0].feasible).toBe(true);
    const revoked = { ...certified, eligibility: [cert(3, 10, "not_certified"), cert(9, 10, "certified")] };
    const out = revalidateActions(revoked, [train("a", 3, 10, 9)]);
    expect(results(out[0].checks).H1).toBe("fail");
    expect(out[0].reasons[0]).toContain("requires certification");
  });

  it("re-checks minimum coverage with earlier rotations already released (H4)", () => {
    // 1 and 2 back up P3 (minimum 1, plus 7); both have a rotation gap in P10 (level 2, prerequisite met).
    const input = planningInput({
      employees: [1, 2, 7, 9].map((id) => emp(id)),
      processes: [proc(3, 2, 3), proc(10, 1, 3)],
      competencies: [comp(1, 3, 3, 3), comp(2, 3, 3, 3), comp(7, 3, 3, 3), comp(1, 10, 2, 3), comp(2, 10, 2, 3), comp(9, 10, 4, 4)],
      availability: [1, 2, 7, 9].map((id) => avail(id)),
      rules: rules({ actionLimit: { active: true, maxActions: 10 } }),
    });
    const out = revalidateActions(input, [rotate("a", 1, 10), rotate("b", 2, 10)]);
    expect(out.map((r) => r.feasible)).toEqual([true, false]);
    expect(out[1].reasons[0]).toMatch(/H4: Releasing E2 would leave P3 1 of 2/);
  });

  it("checks a modified action type against its own rules (H2 for rotation)", () => {
    const out = revalidateActions(pool(), [rotate("a", 3, 10)]);
    expect(results(out[0].checks)).toMatchObject({ H2: "fail", H5: "not_applicable", H6: "not_applicable" });
    expect(out[0].trainerId).toBeNull();
  });

  it("H6 applies to training only: in a process with no level-4 trainer, rotation passes and training fails (U-13)", () => {
    // Learner 3 is level 2 in P10 (prerequisite met), and nobody in P10 reaches the mentor level.
    const input = planningInput({
      employees: [3, 9].map((id) => emp(id)),
      processes: [proc(10, 1, 3), proc(11, 1, 3)],
      competencies: [comp(3, 10, 2, 3), comp(9, 10, 3, 3), comp(9, 11, 3, 3), comp(3, 11, 3, 3)],
      availability: [3, 9].map((id) => avail(id)),
      rules: rules({ actionLimit: { active: true, maxActions: 10 } }),
    });
    const [rotation] = revalidateActions(input, [rotate("r", 3, 10)]);
    expect(rotation.feasible).toBe(true);
    expect(results(rotation.checks).H6).toBe("not_applicable");
    const [training] = revalidateActions(input, [train("t", 3, 10)]);
    expect(training.feasible).toBe(false);
    expect(training.reasons).toEqual([expect.stringMatching(/^H6: No internal trainer at level 4\+ in P10 .*\(U-13\)/)]);
  });

  it("enforces the monthly action limit across the plan (H7)", () => {
    const out = revalidateActions(pool({ actionLimit: { active: true, maxActions: 1 } }), [train("a", 3, 10, 9), train("b", 4, 10, 11)]);
    expect(out.map((r) => results(r.checks).H7)).toEqual(["pass", "fail"]);
  });

  it("reports conflicts with earlier actions and inactive people or processes as blockers", () => {
    const input = planningInput({
      employees: [1, 9, 12, 13].map((id) => emp(id)).concat([emp(14, false)]),
      processes: [proc(10, 1, 3), proc(11, 1, 1)],
      competencies: [comp(1, 10, 2, 3), comp(1, 11, 2, 3), comp(9, 10, 4, 4), comp(12, 11, 4, 4), comp(13, 10, 3, 3), comp(14, 10, 1, 2)],
      availability: [1, 9, 12, 13, 14].map((id) => avail(id)),
      rules: rules({ actionLimit: { active: true, maxActions: 10 } }),
    });
    const out = revalidateActions(input, [rotate("a", 1, 10), train("b", 1, 11, 12), train("c", 14, 10, 9)]);
    expect(out[1].blockers).toEqual(["The employee is already released for a job rotation this period."]);
    expect(out[2].blockers[0]).toBe("E14 is not an active employee.");
    expect(out.map((r) => r.feasible)).toEqual([true, false, false]);
  });

  it("fails closed like the preview when an essential rule is inactive", () => {
    expect(() => revalidateActions(pool({ minimumCoverage: { active: false } }), [train("a", 3, 10, 9)])).toThrow(PlanningInputError);
  });

  it("is deterministic and order-dependent by design", () => {
    const actions = [train("a", 3, 10, 9), train("b", 4, 10, 9), train("c", 5, 10, 9)];
    expect(JSON.stringify(revalidateActions(pool(), actions))).toBe(JSON.stringify(revalidateActions(pool(), actions)));
    const reversed = revalidateActions(pool(), [...actions].reverse());
    expect(reversed.map((r) => [r.key, r.feasible])).toEqual([["c", true], ["b", true], ["a", false]]);
  });
});
