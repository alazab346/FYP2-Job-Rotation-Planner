// Pure, deterministic planning engine (ENGINEERING_RULES.md rule 5):
// gap, coverage, score, constraints, select.
// No database, Express or React imports.
export * from "./types.js";
export { PlanningInputError, MIN_LEVEL, MAX_LEVEL, WEIGHT_SUM_TOLERANCE, scoringIssues, analysisRuleIssues, planningRuleIssues } from "./validate.js";
export { analyseSkillGaps, skillGap, isLevel0Pair } from "./gap.js";
export { analyseCoverage, coverageDeficit, coverageStatus } from "./coverage.js";
export { normalise, scoreGaps, round6, type GapFactors } from "./score.js";
export { buildIndex, type WorkforceIndex } from "./context.js";
export {
  RULE_NAMES,
  checkSafety,
  checkPrerequisite,
  checkAvailability,
  checkMinimumCoverage,
  checkShift,
  checkTrainer,
  chooseTrainer,
  evaluateAction,
  initialState,
  type ActionEvaluation,
  type SelectionState,
} from "./constraints/index.js";
export { comparePriority } from "./candidates.js";
export { runPlanningPreview } from "./engine.js";
export { revalidateActions, type PlannedAction, type RevalidationResult } from "./revalidate.js";
