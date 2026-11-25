import { describe, expect, it } from "vitest";
import { actionStatusMeta } from "./meta";

describe("employee action status wording", () => {
  it("an approved action with no execution record is 'Approved', not 'Scheduled'", () => {
    expect(actionStatusMeta(null).label).toBe("Approved");
  });
  it("keeps the recorded execution statuses", () => {
    expect(actionStatusMeta("scheduled").label).toBe("Scheduled");
    expect(actionStatusMeta("in_progress").label).toBe("In progress");
    expect(actionStatusMeta("completed").label).toBe("Completed");
    expect(actionStatusMeta("not_completed").label).toBe("Not completed");
  });
});
