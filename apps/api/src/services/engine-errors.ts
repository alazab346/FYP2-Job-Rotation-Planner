// Turns planning-configuration problems and engine validation failures into safe 422 responses.
import { PlanningInputError } from "@job-planner/planner-engine";
import { HttpError } from "../lib/http-error.js";

export function assertConfigured(issues: string[]) {
  if (issues.length) throw new HttpError(422, `Planning configuration needs attention: ${issues.join(" ")}`);
}

/** Engine validation failures become 422 with the engine's own explanation. */
export function runEngine<T>(run: () => T): T {
  try {
    return run();
  } catch (error) {
    if (error instanceof PlanningInputError) throw new HttpError(422, error.issues.join(" "));
    throw error;
  }
}
