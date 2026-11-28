import { describe, expect, it } from "vitest";
import { authMode, showDemoAccounts } from "./auth";

describe("sign-in page demo accounts", () => {
  it("are never offered when signing in through the API (real Login IDs can be renamed, and must not be advertised)", () => {
    if (authMode === "api") expect(showDemoAccounts).toBe(false);
  });
  it("exist only in the offline mock build", () => {
    expect(showDemoAccounts).toBe(authMode === "mock");
  });
});
