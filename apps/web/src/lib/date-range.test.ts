import { describe, expect, it } from "vitest";
import { describeRange, inRange, isSingleDay, weekStart, monthCount, presetsFor, rangeFromParams, resolvePreset, validateRange } from "./date-range";
import { realTodayIso, setReferenceDate, todayIso } from "./period";

describe("day presets", () => {
  it("offers the documented presets", () => {
    expect(presetsFor("day").map((p) => p.label)).toEqual(["Today", "This week (Mon–Sun)", "Last week (Mon–Sun)", "Last 7 days", "Last 14 days", "Last 30 days", "This month", "Last month", "This year", "Last year", "Next year"]);
  });

  it("resolves rolling ranges inclusively, across month, year and leap-day boundaries", () => {
    expect(resolvePreset("last7", "day", "2026-11-24")).toEqual({ from: "2026-11-18", to: "2026-11-24" });
    expect(resolvePreset("last14", "day", "2027-01-05")).toEqual({ from: "2026-12-23", to: "2027-01-05" });
    expect(resolvePreset("last30", "day", "2026-11-24")).toEqual({ from: "2026-10-26", to: "2026-11-24" });
    expect(resolvePreset("last7", "day", "2028-03-02")).toEqual({ from: "2028-02-25", to: "2028-03-02" });
  });

  it("resolves calendar months and years from the business date", () => {
    expect(resolvePreset("thisMonth", "day", "2028-02-10")).toEqual({ from: "2028-02-01", to: "2028-02-29" });
    expect(resolvePreset("lastMonth", "day", "2027-01-15")).toEqual({ from: "2026-12-01", to: "2026-12-31" });
    expect(resolvePreset("lastMonth", "day", "2028-03-01")).toEqual({ from: "2028-02-01", to: "2028-02-29" });
    expect(resolvePreset("thisYear", "day", "2027-02-15")).toEqual({ from: "2027-01-01", to: "2027-12-31" });
    expect(resolvePreset("lastYear", "day", "2027-02-15")).toEqual({ from: "2026-01-01", to: "2026-12-31" });
    expect(resolvePreset("nextYear", "day", "2027-02-15")).toEqual({ from: "2028-01-01", to: "2028-12-31" });
  });
});

describe("month presets (monthly aggregates)", () => {
  it("never offers day-based presets for monthly data", () => {
    expect(presetsFor("month").map((p) => p.id)).toEqual(["thisMonth", "lastMonth", "thisYear", "lastYear", "nextYear"]);
  });

  it("resolves to month ranges, following the business date", () => {
    expect(resolvePreset("thisMonth", "month", "2027-02-15")).toEqual({ from: "2027-02", to: "2027-02" });
    expect(resolvePreset("lastMonth", "month", "2027-01-31")).toEqual({ from: "2026-12", to: "2026-12" });
    expect(resolvePreset("thisYear", "month", "2027-02-15")).toEqual({ from: "2027-01", to: "2027-12" });
    expect(resolvePreset("lastYear", "month", "2027-02-15")).toEqual({ from: "2026-01", to: "2026-12" });
    expect(resolvePreset("nextYear", "month", "2026-11-24")).toEqual({ from: "2027-01", to: "2027-12" });
  });

  it("labels the granularity", () => {
    expect(describeRange({ from: "2026-12", to: "2027-02" }, "month")).toBe("Dec 2026 – Feb 2027 (monthly data)");
    expect(describeRange({ from: "2027-02", to: "2027-02" }, "month")).toBe("Feb 2027 (monthly data)");
    expect(describeRange({ from: "2026-11-18", to: "2026-11-24" }, "day")).toBe("2026-11-18 to 2026-11-24");
    expect(describeRange({ from: "2026-11-24", to: "2026-11-24" }, "day")).toBe("2026-11-24");
  });
});

describe("range validation", () => {
  it("accepts ordered real dates and months", () => {
    expect(validateRange({ from: "2026-11-01", to: "2026-11-30" }, "day")).toBeNull();
    expect(validateRange({ from: "2028-02-29", to: "2028-02-29" }, "day")).toBeNull();
    expect(validateRange({ from: "2027-01", to: "2027-01" }, "month")).toBeNull();
  });

  it("rejects invalid, reversed and out-of-bounds ranges with a reason", () => {
    expect(validateRange({ from: "2027-02-30", to: "2027-03-01" }, "day")).toBe("Enter a valid start date.");
    expect(validateRange({ from: "2027-02-01", to: "2027-02-31" }, "day")).toBe("Enter a valid end date.");
    expect(validateRange({ from: "2027-03-01", to: "2027-02-01" }, "day")).toBe("The start date must not be after the end date.");
    expect(validateRange({ from: "2027-13", to: "2027-14" }, "month")).toBe("Choose a valid start month.");
    expect(validateRange({ from: "2027-01", to: "2101-01" }, "month")).toBe("Choose a valid end month.");
    expect(validateRange({ from: "2027-03", to: "2027-02" }, "month")).toBe("The start month must not be after the end month.");
  });

  it("enforces the reporting window", () => {
    expect(monthCount("2027-01", "2027-12")).toBe(12);
    expect(monthCount("2026-12", "2027-01")).toBe(2);
    expect(validateRange({ from: "2025-01", to: "2026-12" }, "month", 24)).toBeNull();
    expect(validateRange({ from: "2025-01", to: "2027-01" }, "month", 24)).toBe("Choose a range of at most 24 months (this one covers 25).");
  });

  it("reads ranges from URL parameters and ignores invalid ones", () => {
    expect(rangeFromParams("2026-12", "2027-02", "month")).toEqual({ from: "2026-12", to: "2027-02" });
    expect(rangeFromParams("2026-12", null, "month")).toBeNull();
    expect(rangeFromParams("2027-02", "2026-12", "month")).toBeNull();
    expect(rangeFromParams("2027-02-30", "2027-03-01", "day")).toBeNull();
    expect(rangeFromParams("2026-11-01", "2026-11-30", "day")).toEqual({ from: "2026-11-01", to: "2026-11-30" });
  });
});

describe("filtering records by range", () => {
  it("compares full dates for day ranges and the month for month ranges", () => {
    const day = { from: "2026-11-18", to: "2026-11-24" };
    expect(inRange("2026-11-18", day, "day")).toBe(true);
    expect(inRange("2026-11-24", day, "day")).toBe(true);
    expect(inRange("2026-11-25", day, "day")).toBe(false);
    const month = { from: "2026-12", to: "2027-01" };
    expect(inRange("2026-12", month, "month")).toBe(true);
    expect(inRange("2027-01-31", month, "month")).toBe(true);
    expect(inRange("2027-02", month, "month")).toBe(false);
  });
});

describe("weeks (Monday to Sunday) and a specific day", () => {
  it("finds the Monday of any date, including Sundays and year/leap boundaries", () => {
    expect(weekStart("2027-02-15")).toBe("2027-02-15"); // a Monday
    expect(weekStart("2027-02-21")).toBe("2027-02-15"); // the Sunday of that week
    expect(weekStart("2027-02-14")).toBe("2027-02-08"); // the Sunday before
    expect(weekStart("2027-01-01")).toBe("2026-12-28"); // week spans the year end
    expect(weekStart("2028-03-01")).toBe("2028-02-28"); // across the leap day
  });
  it("resolves this week and last week as seven whole days", () => {
    expect(resolvePreset("thisWeek", "day", "2027-02-18")).toEqual({ from: "2027-02-15", to: "2027-02-21" });
    expect(resolvePreset("lastWeek", "day", "2027-02-18")).toEqual({ from: "2027-02-08", to: "2027-02-14" });
    expect(resolvePreset("thisWeek", "day", "2027-01-01")).toEqual({ from: "2026-12-28", to: "2027-01-03" });
    expect(resolvePreset("lastWeek", "day", "2028-03-02")).toEqual({ from: "2028-02-21", to: "2028-02-27" });
    expect(resolvePreset("thisWeek", "day", "2028-02-29")).toEqual({ from: "2028-02-28", to: "2028-03-05" });
  });
  it("resolves today as a single day and includes the end date", () => {
    const r = resolvePreset("today", "day", "2027-02-15");
    expect(r).toEqual({ from: "2027-02-15", to: "2027-02-15" });
    expect(isSingleDay(r)).toBe(true);
    expect(inRange("2027-02-15", r, "day")).toBe(true);
    expect(inRange("2027-02-16", r, "day")).toBe(false);
    expect(inRange("2027-02-21", resolvePreset("thisWeek", "day", "2027-02-18"), "day")).toBe(true);
  });
  it("offers no week or day presets for monthly data", () => {
    expect(presetsFor("month").map((p) => p.id)).not.toContain("thisWeek");
    expect(presetsFor("month").map((p) => p.id)).not.toContain("today");
  });
  it("follows the demonstration business date, not the real date", () => {
    expect(resolvePreset("thisWeek", "day", "2027-02-15").from).toBe("2027-02-15");
  });
});

describe("leap years, URL persistence and business date", () => {
  it("accepts 29 February only in leap years", () => {
    expect(validateRange({ from: "2028-02-29", to: "2028-02-29" }, "day")).toBeNull();
    expect(validateRange({ from: "2027-02-29", to: "2027-03-01" }, "day")).toMatch(/valid start date/);
    expect(validateRange({ from: "2100-02-29", to: "2100-03-01" }, "day")).toMatch(/valid start date/); // 2100 is not a leap year
    expect(validateRange({ from: "2000-02-29", to: "2000-02-29" }, "day")).toBeNull(); // 2000 is
  });
  it("round-trips a specific day, a week and a month range through ?from=&to= (what a refresh restores)", () => {
    for (const r of [resolvePreset("today", "day", "2027-02-15"), resolvePreset("thisWeek", "day", "2027-02-18")]) {
      const p = new URLSearchParams({ from: r.from, to: r.to });
      expect(rangeFromParams(p.get("from"), p.get("to"), "day")).toEqual(r);
    }
    const m = resolvePreset("thisYear", "month", "2027-02-15");
    expect(rangeFromParams(m.from, m.to, "month")).toEqual(m);
  });
  it("does not accept a day range as a month range, or the reverse", () => {
    expect(rangeFromParams("2027-02-01", "2027-02-28", "month")).toBeNull();
    expect(rangeFromParams("2027-02", "2027-03", "day")).toBeNull();
  });
  it("presets follow the business date in demonstration mode and the real date otherwise", () => {
    setReferenceDate("2027-02-15");
    expect(resolvePreset("thisWeek", "day", todayIso()).from).toBe("2027-02-15");
    expect(resolvePreset("lastMonth", "month", todayIso())).toEqual({ from: "2027-01", to: "2027-01" });
    setReferenceDate(null);
    expect(todayIso()).toBe(realTodayIso());
  });
  it("includes records on the end date and excludes the day after", () => {
    const r = { from: "2027-01-30", to: "2027-02-02" };
    expect(["2027-01-29", "2027-01-30", "2027-02-02", "2027-02-03"].map((d) => inRange(d, r, "day"))).toEqual([false, true, true, false]);
  });
});
