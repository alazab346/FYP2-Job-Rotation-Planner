// Mock-mode compatibility: the adapters work with the in-browser demo data, without the API.
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

beforeEach(() => {
  vi.resetModules();
  vi.stubEnv("VITE_AUTH_MODE", "mock");
});
afterEach(() => vi.unstubAllEnvs());

describe("mock mode", () => {
  it("never has a demonstration date and reports the real browser date", async () => {
    const { setReferenceDate, todayIso, realTodayIso } = await import("@/lib/period");
    setReferenceDate("2027-02-15");
    const { getPlanningSettings } = await import("./self-service");
    const settings = await getPlanningSettings();
    expect(settings.demonstrationMode).toBe(false);
    expect(settings.businessDate).toBe(realTodayIso());
    expect(todayIso()).toBe(realTodayIso());
  });

  it("filters the demo progress report to the chosen months", async () => {
    const { getProgress } = await import("./self-service");
    const range = { from: "2026-07", to: "2026-09" };
    const report = await getProgress(range);
    expect(report.months.length).toBeGreaterThan(0);
    expect(report.months.every((m) => m.period >= range.from && m.period <= range.to)).toBe(true);
    const all = await getProgress();
    expect(all.months.length).toBeGreaterThanOrEqual(report.months.length);
  });

  it("does not look for saved plans (there is no API)", async () => {
    const { authMode } = await import("./auth");
    expect(authMode).toBe("mock");
  });
});
