import type { ActionType, CheckResult, ConstraintOutcome, RuleId } from "../types.js";

export const RULE_NAMES: Record<RuleId, string> = {
  H1: "Safety, certification and restrictions",
  H2: "Prerequisite competency",
  H3: "Employee availability",
  H4: "Minimum operational coverage",
  H5: "Shift compatibility",
  H6: "Trainer / mentor availability",
  H7: "Monthly action limit",
};

export const outcome = (ruleId: RuleId, result: CheckResult, reason: string): ConstraintOutcome => ({
  ruleId,
  name: RULE_NAMES[ruleId],
  result,
  reason,
});

export const inactive = (ruleId: RuleId) => outcome(ruleId, "inactive", "Rule is not active in the constraint configuration.");

/** The action being checked. trainerId is the assigned trainer for training (null for rotation). */
export interface ActionUnderCheck {
  employeeId: number;
  processId: number;
  actionType: ActionType;
  trainerId: number | null;
}
