// H1–H6 feasibility cases mirroring docs/dataset-mapping.md §9.3. Isolation rule (§9.1): each case changes
// one condition, so only the target constraint fails. Learner L = 1, trainer T = 2, target process P = 10.
import { describe, expect, it } from "vitest";
import { buildIndex, evaluateAction, initialState, type ActionType, type CheckResult, type RuleConfig, type RuleId } from "../src/index.js";
import type { AvailabilityInput, CompetencyInput, EligibilityInput, ProcessInput } from "../src/index.js";
import { PERIOD, avail, cert, comp, emp, planningInput, proc, restrict, rules } from "./fixtures.js";

const L = 1;
const T = 2;
const P = 10;

interface World {
  competencies?: CompetencyInput[];
  learner?: [number, number];
  withTrainer?: boolean;
  eligibility?: EligibilityInput[];
  availability?: AvailabilityInput[];
  processes?: ProcessInput[];
  rules?: Partial<RuleConfig>;
}

function evaluate(actionType: ActionType, w: World = {}, trainerId?: number | null) {
  const [current, target] = w.learner ?? [2, 3];
  const input = planningInput({
    employees: [1, 2, 3, 4, 5].map((id) => emp(id)),
    processes: w.processes ?? [proc(P, 1, 3), proc(3, 3, 3), proc(4, 2, 3)],
    competencies: [comp(L, P, current, target), ...(w.withTrainer === false ? [] : [comp(T, P, 4, 4)]), ...(w.competencies ?? [])],
    eligibility: w.eligibility ?? [],
    availability: w.availability ?? [1, 2, 3, 4, 5].map((id) => avail(id)),
    rules: rules(w.rules),
  });
  const index = buildIndex(input, input.rules, input.period);
  return evaluateAction(index, { employeeId: L, processId: P, actionType, ...(trainerId !== undefined ? { trainerId } : {}) }, initialState(index));
}

const results = (e: ReturnType<typeof evaluate>) => Object.fromEntries(e.checks.map((c) => [c.ruleId, c.result])) as Record<RuleId, CheckResult>;
const reason = (e: ReturnType<typeof evaluate>, id: RuleId) => e.checks.find((c) => c.ruleId === id)!.reason;

const TRAINING_PASS = { H1: "pass", H2: "not_applicable", H3: "pass", H4: "not_applicable", H5: "pass", H6: "pass" };
const ROTATION_PASS = { H1: "pass", H2: "pass", H3: "pass", H4: "pass", H5: "not_applicable", H6: "not_applicable" };
const certWorld = (learnerStatus: string): World => ({
  rules: { certification: { active: true, requiredProcessIds: [P] } },
  eligibility: [cert(L, P, learnerStatus), cert(T, P, "certified")],
});

describe("H1 safety, certification and restrictions", () => {
  it("X1-P1 passes a certified learner with a certified trainer", () => {
    expect(results(evaluate("training", certWorld("certified")))).toEqual(TRAINING_PASS);
  });
  it("X1-N1 fails training when certification is pending", () => {
    const e = evaluate("training", certWorld("pending"));
    expect(results(e)).toEqual({ ...TRAINING_PASS, H1: "fail" });
    expect(reason(e, "H1")).toContain("status pending");
  });
  it("X1-N2 fails rotation when not certified", () => {
    expect(results(evaluate("job_rotation", certWorld("not_certified")))).toEqual({ ...ROTATION_PASS, H1: "fail" });
  });
  it("treats a missing certification record as not certified", () => {
    const e = evaluate("job_rotation", { rules: { certification: { active: true, requiredProcessIds: [P] } } });
    expect(e.checks[0]).toMatchObject({ ruleId: "H1", result: "fail" });
    expect(reason(e, "H1")).toContain("no certification record");
  });
  it("R-N1 fails rotation under an active restriction; R-P1 passes without it", () => {
    expect(results(evaluate("job_rotation", { eligibility: [restrict(L, P)] }))).toEqual({ ...ROTATION_PASS, H1: "fail" });
    expect(results(evaluate("job_rotation"))).toEqual(ROTATION_PASS);
  });
  it("applies restrictions to training too (P-10)", () => {
    expect(results(evaluate("training", { eligibility: [restrict(L, P)] })).H1).toBe("fail");
  });
  it("ignores restrictions when the restriction rule is inactive", () => {
    const e = evaluate("job_rotation", { eligibility: [restrict(L, P)], rules: { restriction: { active: false } } });
    expect(results(e).H1).toBe("pass");
  });
  it("is inactive when neither part is configured", () => {
    const e = evaluate("job_rotation", { rules: { restriction: { active: false }, certification: { active: false, requiredProcessIds: [P] } } });
    expect(results(e).H1).toBe("inactive");
  });
});

describe("H2 prerequisite competency", () => {
  it("PR-N1 fails rotation below the prerequisite level", () => {
    const e = evaluate("job_rotation", { learner: [1, 2] });
    expect(results(e)).toEqual({ ...ROTATION_PASS, H2: "fail" });
    expect(reason(e, "H2")).toBe("Current level 1 is below the job-rotation prerequisite level 2.");
  });
  it("PR-P1 passes at the prerequisite level", () => {
    expect(results(evaluate("job_rotation", { learner: [2, 3] })).H2).toBe("pass");
  });
  it("PR-P2 does not apply to training", () => {
    expect(results(evaluate("training", { learner: [1, 2] }))).toEqual(TRAINING_PASS);
  });
  it("uses the configured level", () => {
    expect(results(evaluate("job_rotation", { rules: { prerequisite: { active: true, minLevel: 3 } } })).H2).toBe("fail");
  });
});

describe("H3 employee availability", () => {
  const learnerStatus = (status: string) => ({ availability: [avail(L, status), ...[2, 3, 4, 5].map((id) => avail(id))] });
  it("AV-N1 fails training when the learner is unavailable; AV-P1 passes when available", () => {
    expect(results(evaluate("training", learnerStatus("unavailable")))).toEqual({ ...TRAINING_PASS, H3: "fail" });
    expect(results(evaluate("training", learnerStatus("available")))).toEqual(TRAINING_PASS);
  });
  it("AV-P2 allows training when partial; AV-N2 blocks rotation when partial (U-05)", () => {
    expect(results(evaluate("training", learnerStatus("partial")))).toEqual(TRAINING_PASS);
    expect(results(evaluate("job_rotation", learnerStatus("partial")))).toEqual({ ...ROTATION_PASS, H3: "fail" });
  });
  it("blocks partial for both when the policy is blocked", () => {
    const e = evaluate("training", { ...learnerStatus("partial"), rules: { availability: { active: true, partialPolicy: "blocked" } } });
    expect(results(e).H3).toBe("fail");
  });
  it("fails on_leave and a missing record (conservative)", () => {
    expect(results(evaluate("training", learnerStatus("on_leave"))).H3).toBe("fail");
    const missing = evaluate("training", { availability: [2, 3, 4, 5].map((id) => avail(id)) });
    expect(reason(missing, "H3")).toBe(`No availability record for ${PERIOD}; treated as not available.`);
  });
  it("uses the most restrictive of several rows", () => {
    const e = evaluate("training", { availability: [avail(L, "available", "A"), avail(L, "unavailable", "B"), avail(T)] });
    expect(results(e).H3).toBe("fail");
  });
});

describe("H4 minimum operational coverage (P-05)", () => {
  const at = [comp(L, 3, 3, 3), comp(3, 3, 3, 3), comp(4, 3, 3, 3)];
  it("CV-N1 fails a rotation that would leave a process at minimum below it", () => {
    const e = evaluate("job_rotation", { competencies: at });
    expect(results(e)).toEqual({ ...ROTATION_PASS, H4: "fail" });
    expect(reason(e, "H4")).toContain("P3 2 of 3");
  });
  it("CV-P1 passes when every affected process keeps its minimum", () => {
    const above = [comp(L, 4, 3, 3), comp(3, 4, 3, 3), comp(4, 4, 3, 3)];
    expect(results(evaluate("job_rotation", { competencies: above }))).toEqual(ROTATION_PASS);
  });
  it("does not apply to training", () => {
    expect(results(evaluate("training", { competencies: at })).H4).toBe("not_applicable");
  });
  it("only counts processes where the learner is a qualified backup", () => {
    const e = evaluate("job_rotation", { competencies: at, eligibility: [restrict(L, 3)] });
    expect(results(e).H4).toBe("pass");
  });
});

describe("H5 shift compatibility (P-06)", () => {
  it("SH-N1 fails when the only trainer is on another shift; SH-P1 passes on the same shift", () => {
    const e = evaluate("training", { availability: [avail(L, "available", "A"), avail(T, "available", "B")] });
    expect(results(e)).toEqual({ ...TRAINING_PASS, H5: "fail" });
    expect(results(evaluate("training"))).toEqual(TRAINING_PASS);
  });
  it("prefers a trainer on the learner's shift", () => {
    const e = evaluate("training", {
      competencies: [comp(3, P, 4, 4)],
      availability: [avail(L, "available", "B"), avail(T, "available", "A"), avail(3, "available", "B")],
    });
    expect(e.trainerId).toBe(3);
    expect(results(e).H5).toBe("pass");
  });
  it("fails when a shift is unknown", () => {
    expect(results(evaluate("training", { availability: [avail(L, "available", ""), avail(T)] })).H5).toBe("fail");
  });
  it("does not apply to rotation", () => {
    expect(results(evaluate("job_rotation")).H5).toBe("not_applicable");
  });
});

describe("H6 trainer / mentor availability", () => {
  it("MT-N1 fails when the only trainer is unavailable; MT-P1 passes when available", () => {
    const e = evaluate("training", { availability: [avail(L), avail(T, "unavailable")] });
    expect(results(e)).toEqual({ ...TRAINING_PASS, H5: "not_evaluated", H6: "fail" });
    expect(reason(e, "H6")).toContain("none available");
    expect(results(evaluate("training"))).toEqual(TRAINING_PASS);
  });
  it("MT-N2 fails when no internal trainer exists (U-13); MT-P2 rotation needs none", () => {
    const e = evaluate("training", { withTrainer: false });
    expect(results(e)).toEqual({ ...TRAINING_PASS, H5: "not_evaluated", H6: "fail" });
    expect(reason(e, "H6")).toContain("No internal trainer at level 4+");
    expect(results(evaluate("job_rotation", { withTrainer: false }))).toEqual(ROTATION_PASS);
  });
  it("excludes restricted, uncertified and partially available trainers", () => {
    expect(results(evaluate("training", { eligibility: [restrict(T, P)] })).H6).toBe("fail");
    const certNeeded = evaluate("training", { rules: { certification: { active: true, requiredProcessIds: [P] } }, eligibility: [cert(L, P, "certified")] });
    expect(results(certNeeded).H6).toBe("fail");
    expect(results(evaluate("training", { availability: [avail(L), avail(T, "partial")] })).H6).toBe("fail");
  });
  it("checks an explicitly given trainer", () => {
    expect(results(evaluate("training", {}, 3)).H6).toBe("fail");
    expect(results(evaluate("training", {}, T)).H6).toBe("pass");
  });
  it("uses the configured mentor level", () => {
    expect(results(evaluate("training", { rules: { trainer: { active: true, minLevel: 3, maxLearnersPerTrainer: null } }, competencies: [comp(3, P, 3, 3)], withTrainer: false })).H6).toBe("pass");
  });
});

describe("inactive rules", () => {
  it("reports every rule as inactive when switched off", () => {
    const off = evaluate("job_rotation", {
      learner: [0, 1],
      rules: {
        restriction: { active: false },
        certification: { active: false, requiredProcessIds: [] },
        prerequisite: { active: false, minLevel: 2 },
        availability: { active: false, partialPolicy: "training_only" },
        minimumCoverage: { active: false },
        shiftCompatibility: { active: false },
        trainer: { active: false, minLevel: 4, maxLearnersPerTrainer: null },
      },
      availability: [],
    });
    expect(off.checks.every((c) => c.result === "inactive")).toBe(true);
    expect(off.feasible).toBe(true);
  });
});
