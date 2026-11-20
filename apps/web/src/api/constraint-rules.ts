// Constraint rules (FR-30) through the real API or the in-browser mock.
import type { ConstraintRule } from "@job-planner/shared";
import { authMode } from "./auth";
import { apiRequest } from "./http";
import * as mock from "./mock/server";

const real = authMode === "api";

export const getConstraintRules = (): Promise<ConstraintRule[]> =>
  real ? apiRequest<ConstraintRule[]>("/constraint-rules") : mock.getConstraintRules();

export const updateConstraintRule = (
  id: number,
  input: Pick<ConstraintRule, "description" | "parameterValue" | "isActive">,
): Promise<ConstraintRule> =>
  real
    ? apiRequest<ConstraintRule>(`/constraint-rules/${id}`, { method: "PATCH", body: input })
    : mock.updateConstraintRule(id, input);
