// Pure unit tests (no database) for CONSTRAINT_RULE interpretation (P-07) and scoring-version choice.
import { describe, expect, it } from "vitest";
import type { ScoringConfiguration } from "@prisma/client";
import { PROVISIONAL_MENTOR_CAPACITY, PROVISIONAL_QUALIFIED_THRESHOLD, noScoringMessage, parseMentorCapacity, resolveRules, scoringConfigFor } from "./planning-rules.js";

const row = (constraintId: number, constraintType: string, parameterValue: string | null, isActive = true) => ({
  constraintId,
  constraintType,
  parameterValue,
  isActive,
});

/** The documented rule set (mapping §9.5). */
const documented = [
  row(1, "qualified_threshold", "3"),
  row(2, "safety_certification", "5"),
  row(3, "safety_certification", "9"),
  row(4, "process_restriction", null),
  row(5, "prerequisite_level", "2"),
  row(6, "availability", "partial:training_only"),
  row(7, "minimum_coverage", null),
  row(8, "shift_compatibility", null),
  row(9, "mentor_level", "4"),
  row(10, "action_count_limit", "3"),
];

const without = (type: string) => documented.filter((r) => r.constraintType !== type);
const off = (type: string) => documented.map((r) => (r.constraintType === type ? { ...r, isActive: false } : r));
const withParam = (type: string, parameterValue: string | null) => documented.map((r) => (r.constraintType === type ? { ...r, parameterValue } : r));

describe("resolveRules", () => {
  it("maps the documented rule set onto H1–H7 with the provisional trainer capacity of 2 (missing rule)", () => {
    const { rules, warnings, issues } = resolveRules(documented);
    expect(rules).toEqual({
      qualifiedThreshold: 3,
      level0Policy: "exclude",
      restriction: { active: true },
      certification: { active: true, requiredProcessIds: [5, 9] },
      prerequisite: { active: true, minLevel: 2 },
      availability: { active: true, partialPolicy: "training_only" },
      minimumCoverage: { active: true },
      shiftCompatibility: { active: true },
      trainer: { active: true, minLevel: 4, maxLearnersPerTrainer: PROVISIONAL_MENTOR_CAPACITY },
      actionLimit: { active: true, maxActions: 3 },
    });
    expect(PROVISIONAL_MENTOR_CAPACITY).toBe(2);
    expect([...warnings.analysis, ...warnings.planning].map((w) => w.code)).toEqual(["provisional_mentor_capacity"]);
    expect(warnings.planning[0].message).toContain("pending HICOM");
    expect(issues).toEqual({ analysis: [], planning: [] });
  });

  it.each([1, 2, 3, 1000])("uses a configured mentor_capacity rule of %i instead of the provisional default", (n) => {
    const { rules, warnings, issues } = resolveRules([...documented, row(11, "mentor_capacity", String(n))]);
    expect(rules.trainer.maxLearnersPerTrainer).toBe(n);
    expect(warnings.planning).toEqual([]);
    expect(issues.planning).toEqual([]);
  });

  it("uses the provisional capacity of 2, with a clear warning, when no mentor_capacity rule exists", () => {
    const { rules, warnings } = resolveRules(documented);
    expect(rules.trainer.maxLearnersPerTrainer).toBe(2);
    expect(warnings.planning).toEqual([
      { code: "provisional_mentor_capacity", message: expect.stringContaining("provisional capacity of 2 learners per trainer per planning month") },
    ]);
  });

  it.each(["0", "-1", "1001", "1.5", "two", "", " "])("rejects the invalid trainer capacity %j", (value) => {
    const { issues } = resolveRules([...documented, row(11, "mentor_capacity", value)]);
    expect(issues.planning).toHaveLength(1);
    expect(issues.planning[0]).toContain("Trainer capacity (constraint rule 11) must be a whole number from 1 to 1000");
  });

  it("rejects a switched-off mentor_capacity rule instead of guessing", () => {
    expect(resolveRules([...documented, row(11, "mentor_capacity", "2", false)]).issues.planning[0]).toContain('"mentor_capacity" is switched off');
  });

  it("validates capacity text with parseMentorCapacity", () => {
    expect(["1", " 2 ", "1000"].map(parseMentorCapacity)).toEqual([1, 2, 1000]);
    expect(["0", "1001", "2.5", "x", "", null, undefined].map(parseMentorCapacity)).toEqual([null, null, null, null, null, null, null]);
  });

  it("uses the provisional threshold when none is configured, with a warning", () => {
    const { rules, warnings } = resolveRules(without("qualified_threshold"));
    expect(rules.qualifiedThreshold).toBe(PROVISIONAL_QUALIFIED_THRESHOLD);
    expect(warnings.analysis.map((w) => w.code)).toEqual(["provisional_threshold"]);
  });

  it.each([
    ["process_restriction", "H1"],
    ["prerequisite_level", "H2"],
    ["availability", "H3"],
    ["minimum_coverage", "H4"],
    ["shift_compatibility", "H5"],
    ["mentor_level", "H6"],
  ])("fails closed when the essential %s rule is missing", (type, id) => {
    const { issues } = resolveRules(without(type));
    expect(issues.planning).toHaveLength(1);
    expect(issues.planning[0]).toContain(`Required hard constraint ${id}`);
    expect(issues.planning[0]).toContain("is missing");
    expect(issues.planning[0]).toContain(`"${type}"`);
  });

  it.each(["process_restriction", "prerequisite_level", "availability", "minimum_coverage", "shift_compatibility", "mentor_level"])(
    "fails closed when the essential %s rule is switched off",
    (type) => {
      const { issues } = resolveRules(off(type));
      expect(issues.planning).toHaveLength(1);
      expect(issues.planning[0]).toContain("is switched off");
      expect(issues.planning[0]).toContain("Administrator");
    },
  );

  it("treats certification as conditional per process", () => {
    const none = resolveRules(without("safety_certification"));
    expect(none.rules.certification).toEqual({ active: false, requiredProcessIds: [] });
    expect(none.issues.planning).toEqual([]);
    expect(none.warnings.analysis.map((w) => w.code)).toContain("rule_not_configured");

    const one = resolveRules(documented.filter((r) => r.constraintId !== 3));
    expect(one.rules.certification.requiredProcessIds).toEqual([5]);
    expect(one.issues.planning).toEqual([]);
  });

  it("does not silently drop a certification requirement an administrator switched off", () => {
    const { rules, issues } = resolveRules(documented.map((r) => (r.constraintId === 3 ? { ...r, isActive: false } : r)));
    expect(rules.certification.requiredProcessIds).toEqual([5]);
    expect(issues.planning).toEqual([expect.stringContaining("certification rule 3 (process 9) is switched off")]);
  });

  it("treats the monthly action limit as conditional (no limit when absent or off)", () => {
    for (const rows of [without("action_count_limit"), off("action_count_limit")]) {
      const { rules, issues, warnings } = resolveRules(rows);
      expect(rules.actionLimit.active).toBe(false);
      expect(issues.planning).toEqual([]);
      expect(warnings.planning.map((w) => w.code)).toContain("rule_not_configured");
    }
  });

  it("reports malformed parameters as issues instead of guessing", () => {
    const { issues } = resolveRules(withParam("prerequisite_level", "two"));
    expect(issues.planning[0]).toContain('Prerequisite level (constraint rule 5) must be a whole number from 0 to 4; found "two".');
    expect(issues.analysis).toEqual([]);
    expect(resolveRules(withParam("mentor_level", "9")).issues.planning[0]).toContain("Mentor level");
    expect(resolveRules(withParam("action_count_limit", "-1")).issues.planning[0]).toContain("Monthly action limit");
    expect(resolveRules(withParam("safety_certification", "x")).issues.analysis[0]).toContain("Certification-required process id");
  });

  it("rejects an unrecognised or empty availability policy and accepts the two documented ones", () => {
    for (const bad of ["partial:maybe", null, ""]) expect(resolveRules(withParam("availability", bad)).issues.planning[0]).toContain("Availability rule");
    expect(resolveRules(withParam("availability", "partial:blocked")).rules.availability.partialPolicy).toBe("blocked");
    expect(resolveRules(withParam("availability", "partial:blocked")).issues.planning).toEqual([]);
  });

  it("reports every problem at once, without secrets or database detail", () => {
    const { issues } = resolveRules(documented.filter((r) => !["availability", "mentor_level"].includes(r.constraintType)));
    expect(issues.planning).toHaveLength(2);
    expect(issues.planning.join(" ")).not.toMatch(/postgres|password|secret|prisma|select /i);
  });

  it("uses the lowest id of duplicate single-valued rules and warns about unknown types", () => {
    const { rules, warnings } = resolveRules([...documented, row(11, "action_count_limit", "12"), row(12, "development_capacity", "12")]);
    expect(rules.actionLimit.maxActions).toBe(3);
    expect(warnings.planning.map((w) => w.code)).toEqual(expect.arrayContaining(["duplicate_rule", "unknown_rule_type"]));
  });
});

describe("scoringConfigFor", () => {
  const config = (configId: number, effective: string, weightGap = 0.35): ScoringConfiguration => ({
    configId,
    weightGap,
    weightBackupRisk: 0.3,
    weightCriticality: 0.2,
    weightNeed: 0.15,
    normalizationMethod: "min_max",
    effectiveDate: new Date(effective),
  });

  it("picks the newest version effective on the first day of the period", () => {
    const configs = [config(1, "2027-01-01"), config(2, "2027-03-01"), config(3, "2027-03-15")];
    expect(scoringConfigFor(configs, "2027-02")?.configId).toBe(1);
    expect(scoringConfigFor(configs, "2027-03")?.configId).toBe(2);
    expect(scoringConfigFor(configs, "2027-04")?.configId).toBe(3);
  });

  it("breaks equal dates by the higher configId and maps field names", () => {
    expect(scoringConfigFor([config(1, "2027-01-01"), config(4, "2027-01-01", 0.4)], "2027-01")).toEqual({
      configId: 4,
      skillGapWeight: 0.4,
      backupRiskWeight: 0.3,
      criticalityWeight: 0.2,
      operationalNeedWeight: 0.15,
      normalizationMethod: "min_max",
      effectiveDate: "2027-01-01",
    });
  });

  it("returns null and explains when nothing is in force yet", () => {
    const configs = [config(1, "2027-01-01")];
    expect(scoringConfigFor(configs, "2026-12")).toBeNull();
    expect(noScoringMessage(configs, "2026-12")).toBe("No scoring configuration is in force for 2026-12. The earliest version (v1) takes effect on 2027-01-01.");
    expect(noScoringMessage([], "2026-12")).toContain("No scoring configuration exists yet");
  });
});
