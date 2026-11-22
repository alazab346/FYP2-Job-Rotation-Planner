// The API keeps its own copy of the saved-plan response types because it does not depend on @job-planner/shared
// (docs/decisions.md, W-14, technical debt). This test fails if the two copies drift apart.
import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { describe, expect, it } from "vitest";

const START = "export type SavedPlanStatus";

/** The declarations from SavedPlanStatus onward, without comments or formatting differences. */
function declarations(file: string): string {
  const text = readFileSync(file, "utf8").replace(/\r\n/g, "\n");
  const from = text.indexOf(START);
  expect(from, `${file} has no ${START}`).toBeGreaterThan(-1);
  return text
    .slice(from)
    .replace(/\/\*[\s\S]*?\*\//g, "")
    .replace(/^\s*\/\/.*$/gm, "")
    .replace(/\s+/g, " ")
    .trim();
}

describe("saved-plan response types", () => {
  it("are identical in the API and the shared package", () => {
    const api = declarations(resolve(import.meta.dirname, "monthly-plan-types.ts"));
    const shared = declarations(resolve(import.meta.dirname, "..", "..", "..", "..", "packages", "shared", "src", "index.ts"));
    expect(api).toBe(shared);
  });
});
