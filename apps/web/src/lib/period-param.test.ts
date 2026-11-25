import { describe, expect, it } from "vitest";
import { parsePeriodParam } from "./period-param";

describe("?period= URL parameter", () => {
  it("accepts any real month inside the bounds, historical or future, with or without saved data", () => {
    for (const p of ["2027-01", "2027-08", "2028-12", "2000-01", "2100-12", "2026-11"]) expect(parsePeriodParam(p)).toEqual({ period: p, rejected: null });
  });

  it("treats a missing parameter as no choice (the page's default applies)", () => {
    expect(parsePeriodParam(null)).toEqual({ period: null, rejected: null });
    expect(parsePeriodParam("")).toEqual({ period: null, rejected: null });
  });

  it("rejects invalid values instead of silently using another month", () => {
    for (const bad of ["2027-13", "2027-00", "2027-1", "1999-12", "2101-01", "next", "2027-01-15", "../etc"]) expect(parsePeriodParam(bad)).toEqual({ period: null, rejected: bad });
  });
});
