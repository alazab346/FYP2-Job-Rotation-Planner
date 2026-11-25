import { afterEach, describe, expect, it, vi } from "vitest";
import { listPlanPeriods } from "./monthly-plans";

const plan = (planningPeriod: string, status: string) => ({ monthlyPlanId: 1, planningPeriod, status });
function respondWith(items: unknown[], status = 200) {
  const fetchMock = vi.fn(async () => ({ status, ok: status < 400, json: async () => (status < 400 ? { total: items.length, items } : { error: "You do not have permission to do this." }) }));
  vi.stubGlobal("fetch", fetchMock);
  return fetchMock;
}
afterEach(() => vi.unstubAllGlobals());

describe("listPlanPeriods (months with a saved plan)", () => {
  it("returns each month once, oldest first, ignoring superseded drafts", async () => {
    respondWith([plan("2027-02", "draft"), plan("2027-01", "finalized"), plan("2027-01", "superseded"), plan("2026-12", "in_review")]);
    expect(await listPlanPeriods()).toEqual(["2026-12", "2027-01", "2027-02"]);
  });

  it("asks the server for one status only when requested", async () => {
    const fetchMock = respondWith([plan("2027-01", "finalized")]);
    expect(await listPlanPeriods("finalized")).toEqual(["2027-01"]);
    expect(String((fetchMock.mock.calls[0] as unknown[])[0])).toMatch(/\/monthly-plans\?limit=100&status=finalized$/);
  });

  it("is empty when there are no plans", async () => {
    respondWith([]);
    expect(await listPlanPeriods()).toEqual([]);
  });

  it("fails (so the hook can fall back to no extra months) when the user may not list plans", async () => {
    respondWith([], 403);
    await expect(listPlanPeriods()).rejects.toThrow(/permission/);
  });
});
