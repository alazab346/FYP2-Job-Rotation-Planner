// Mock sign-in (development and tests only). Production API-mode builds inject an empty demo password, so the mock
// login can never accept a password there (vite.config.ts, scripts/check-web-bundle.mjs).
import { describe, expect, it } from "vitest";
import { DEMO_PASSWORD } from "./data";
import { login } from "./server";

describe("mock sign-in", () => {
  it("uses the injected demo password in tests", () => {
    expect(DEMO_PASSWORD).toBe("demo1234");
  });
  it("never accepts an empty password, even if no demo password was injected", async () => {
    await expect(login("admin", "")).rejects.toThrow();
  });
  it("accepts the demo password and rejects a wrong one", async () => {
    await expect(login("admin", DEMO_PASSWORD)).resolves.toMatchObject({ loginIdentifier: "admin" });
    await expect(login("admin", "wrong")).rejects.toThrow();
  });
});
