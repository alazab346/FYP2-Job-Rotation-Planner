import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import {
  MAX_PERIOD,
  MIN_PERIOD,
  addDays,
  businessNow,
  clampPeriod,
  currentPeriod,
  dateProblem,
  defaultPlanningPeriod,
  isValidIsoDate,
  isValidPeriod,
  joinPeriod,
  lastDayOfPeriod,
  realTodayIso,
  setReferenceDate,
  shiftPeriod,
  splitPeriod,
  todayIso,
  upcomingPeriods,
} from "./period";

// The real clock is pinned to 2026-11-24 so the tests do not depend on the day they run.
beforeEach(() => {
  vi.useFakeTimers();
  vi.setSystemTime(new Date(2026, 10, 24, 15, 30));
  setReferenceDate(null);
});
afterEach(() => {
  setReferenceDate(null);
  vi.useRealTimers();
});

describe("normal mode (no demonstration date)", () => {
  it("follows the real date", () => {
    expect(todayIso()).toBe("2026-11-24");
    expect(defaultPlanningPeriod()).toBe("2026-12");
    expect(upcomingPeriods(4)).toEqual(["2026-11", "2026-12", "2027-01", "2027-02"]);
    expect(businessNow().getDate()).toBe(24);
  });
});

describe("demonstration mode", () => {
  beforeEach(() => setReferenceDate("2027-02-15"));

  it("moves the business date, month defaults and month choices", () => {
    expect(todayIso()).toBe("2027-02-15");
    expect(defaultPlanningPeriod()).toBe("2027-03");
    expect(upcomingPeriods(4)).toEqual(["2027-02", "2027-03", "2027-04", "2027-05"]);
  });

  it("keeps the real date available for the notice", () => {
    expect(realTodayIso()).toBe("2026-11-24");
  });

  it("handles year boundaries and month ends", () => {
    setReferenceDate("2026-12-31");
    expect(todayIso()).toBe("2026-12-31");
    expect(defaultPlanningPeriod()).toBe("2027-01");
    setReferenceDate("2027-01-31");
    expect(defaultPlanningPeriod()).toBe("2027-02");
  });

  it("returns to the real date when cleared, and ignores malformed values", () => {
    setReferenceDate(null);
    expect(todayIso()).toBe("2026-11-24");
    setReferenceDate("15/02/2027");
    expect(todayIso()).toBe("2026-11-24");
    setReferenceDate("");
    expect(todayIso()).toBe("2026-11-24");
  });
});

describe("period arithmetic and bounds", () => {
  it("accepts real months within 2000-01 to 2100-12 only", () => {
    for (const ok of ["2000-01", "2027-01", "2027-08", "2028-12", "2100-12"]) expect(isValidPeriod(ok), ok).toBe(true);
    for (const bad of ["1999-12", "2101-01", "2027-00", "2027-13", "2027-1", "27-01", "2027-01-01", "", "garbage", null, undefined, 202701])
      expect(isValidPeriod(bad), String(bad)).toBe(false);
    expect([MIN_PERIOD, MAX_PERIOD]).toEqual(["2000-01", "2100-12"]);
  });

  it("moves across year boundaries in both directions", () => {
    expect(shiftPeriod("2026-12", 1)).toBe("2027-01");
    expect(shiftPeriod("2027-01", -1)).toBe("2026-12");
    expect(shiftPeriod("2027-01", -13)).toBe("2025-12");
    expect(shiftPeriod("2027-08", 16)).toBe("2028-12");
    expect(shiftPeriod("2027-02", 0)).toBe("2027-02");
    expect(shiftPeriod("2000-01", -1)).toBe("1999-12");
    expect(clampPeriod("1999-12")).toBe(MIN_PERIOD);
    expect(clampPeriod("2101-01")).toBe(MAX_PERIOD);
    expect(clampPeriod("2027-08")).toBe("2027-08");
  });

  it("splits and joins periods", () => {
    expect(splitPeriod("2028-12")).toEqual({ year: 2028, month: 12 });
    expect(joinPeriod(2027, 8)).toBe("2027-08");
    expect(joinPeriod(999, 1)).toBe("0999-01");
  });

  it("knows the real current month and the demonstration month", () => {
    expect(currentPeriod()).toBe("2026-11");
    setReferenceDate("2027-02-15");
    expect(currentPeriod()).toBe("2027-02");
  });
});

describe("calendar dates and leap years", () => {
  it("validates real dates", () => {
    for (const ok of ["2028-02-29", "2000-02-29", "2027-02-28", "2027-12-31"]) expect(isValidIsoDate(ok), ok).toBe(true);
    for (const bad of ["2027-02-29", "2100-02-29", "2027-02-30", "2027-04-31", "2027-13-01", "2027-2-5", "2027-02-15T00:00", "tomorrow", "", null])
      expect(isValidIsoDate(bad), String(bad)).toBe(false);
  });

  it("adds days across month, year and leap-day boundaries", () => {
    expect(addDays("2028-02-28", 1)).toBe("2028-02-29");
    expect(addDays("2027-02-28", 1)).toBe("2027-03-01");
    expect(addDays("2026-12-31", 1)).toBe("2027-01-01");
    expect(addDays("2027-01-01", -1)).toBe("2026-12-31");
    expect(addDays("2028-03-01", -6)).toBe("2028-02-24");
  });

  it("finds the last day of any month", () => {
    expect(lastDayOfPeriod("2028-02")).toBe("2028-02-29");
    expect(lastDayOfPeriod("2027-02")).toBe("2027-02-28");
    expect(lastDayOfPeriod("2027-04")).toBe("2027-04-30");
    expect(lastDayOfPeriod("2026-12")).toBe("2026-12-31");
  });

  it("explains why a date is rejected", () => {
    expect(dateProblem("")).toBeNull();
    expect(dateProblem("2027-02-30")).toBe("Enter a real date.");
    expect(dateProblem("2026-11-25", { max: "2026-11-24" })).toBe("The date cannot be in the future.");
    expect(dateProblem("2027-02-16", { max: "2027-02-15" })).toBe("The date cannot be after 2027-02-15.");
    expect(dateProblem("2026-11-01", { min: "2026-11-10" })).toBe("The date cannot be before 2026-11-10.");
    expect(dateProblem("2026-11-24", { min: "2026-11-10", max: "2026-11-24" })).toBeNull();
  });
});
