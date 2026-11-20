// Scoring configuration (FR-27) through the real API or the in-browser mock.
import type { ScoringConfiguration } from "@job-planner/shared";
import { authMode } from "./auth";
import { apiRequest } from "./http";
import * as mock from "./mock/server";

const real = authMode === "api";

export type { ScoringInput } from "./mock/server";

export const getScoringConfigurations = (): Promise<ScoringConfiguration[]> =>
  real ? apiRequest<ScoringConfiguration[]>("/scoring-configurations") : mock.getScoringConfigurations();

export const createScoringConfiguration = (input: mock.ScoringInput): Promise<ScoringConfiguration> =>
  real
    ? apiRequest<ScoringConfiguration>("/scoring-configurations", { method: "POST", body: input })
    : mock.createScoringConfiguration(input);
