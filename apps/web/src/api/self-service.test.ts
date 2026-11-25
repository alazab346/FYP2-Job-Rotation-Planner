import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { demonstrationNotice } from "@/lib/demonstration";
import { setReferenceDate, todayIso } from "@/lib/period";
import { getPlanningSettings } from "./self-service";

function respondWith(body: unknown) {
  vi.stubGlobal("fetch", vi.fn(async () => ({ status: 200, ok: true, json: async () => body })));
}

beforeEach(() => {
  vi.useFakeTimers();
  vi.setSystemTime(new Date(2026, 10, 24, 12));
  setReferenceDate(null);
});
afterEach(() => {
  setReferenceDate(null);
  vi.unstubAllGlobals();
  vi.useRealTimers();
});

describe("planning settings and the business date", () => {
  it("applies the server's demonstration date to the date helpers", async () => {
    respondWith({ qualifiedBackupLevel: 3, businessDate: "2027-02-15", demonstrationMode: true });
    expect(todayIso()).toBe("2026-11-24");
    await getPlanningSettings();
    expect(todayIso()).toBe("2027-02-15");
  });

  it("stays on the real date when the server is not in demonstration mode, and clears an earlier date", async () => {
    setReferenceDate("2027-02-15");
    respondWith({ qualifiedBackupLevel: 3, businessDate: "2026-11-24", demonstrationMode: false });
    await getPlanningSettings();
    expect(todayIso()).toBe("2026-11-24");
  });
});

describe("demonstration notice", () => {
  it("is shown only in demonstration mode, with both dates", () => {
    expect(demonstrationNotice(undefined, "2026-11-24")).toBeNull();
    expect(demonstrationNotice({ demonstrationMode: false, businessDate: "2026-11-24" }, "2026-11-24")).toBeNull();
    const text = demonstrationNotice({ demonstrationMode: true, businessDate: "2027-02-15" }, "2026-11-24");
    expect(text).toContain("2027-02-15");
    expect(text).toContain("2026-11-24");
    expect(text).toMatch(/real time/);
  });
});
