import { describe, expect, it } from "vitest";
import type { ExecutionItem } from "@job-planner/shared";
import { DATE_BASES, executionDate, isDateBasis } from "./executionDates";
import { inRange } from "@/lib/date-range";

const item = (execution: Partial<NonNullable<ExecutionItem["execution"]>> | null, reassessedOn?: string) =>
  ({ execution: execution as ExecutionItem["execution"], reassessment: reassessedOn ? { assessedDate: reassessedOn } : null }) as unknown as ExecutionItem;

describe("execution date basis", () => {
  const done = item({ scheduledDate: "2027-02-01", startedDate: "2027-02-10", completedDate: "2027-02-15" }, "2027-02-15");
  it("keeps each date meaning separate", () => {
    expect(executionDate(done, "planned")).toBe("2027-02-01");
    expect(executionDate(done, "started")).toBe("2027-02-10");
    expect(executionDate(done, "completed")).toBe("2027-02-15");
    expect(executionDate(done, "reassessed")).toBe("2027-02-15");
  });
  it("latest activity falls back from completed to started to planned, and is null when nothing is dated", () => {
    expect(executionDate(done, "latest")).toBe("2027-02-15");
    expect(executionDate(item({ scheduledDate: "2027-02-01", startedDate: "2027-02-10" }), "latest")).toBe("2027-02-10");
    expect(executionDate(item({ scheduledDate: "2027-02-01" }), "latest")).toBe("2027-02-01");
    expect(executionDate(item({}), "latest")).toBeNull();
    expect(executionDate(item(null), "latest")).toBeNull();
  });
  it("returns null for a step that has not happened, so it is not matched by a date filter on that basis", () => {
    const planned = item({ scheduledDate: "2027-02-20" });
    expect(executionDate(planned, "completed")).toBeNull();
    expect(executionDate(planned, "reassessed")).toBeNull();
  });
  it("filters inclusively on the chosen date", () => {
    const week = { from: "2027-02-15", to: "2027-02-21" };
    expect(inRange(executionDate(done, "completed")!, week, "day")).toBe(true);
    expect(inRange(executionDate(done, "started")!, week, "day")).toBe(false);
  });
  it("validates the URL value", () => {
    expect(DATE_BASES.map((b) => b.id).every((id) => isDateBasis(id))).toBe(true);
    expect(isDateBasis("garbage")).toBe(false);
    expect(isDateBasis(null)).toBe(false);
  });
});
