// The business date and its demonstration reference date (docs/decisions.md X-15). Pure tests: no database.
import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import jwt from "jsonwebtoken";
import { afterEach, describe, expect, it, vi } from "vitest";
import { businessToday, isDemonstrationMode, parseReferenceDate, realToday } from "./business-date.js";

const NOW = new Date(2026, 10, 24, 15, 30); // 2026-11-24, local time

afterEach(() => {
  vi.unstubAllEnvs();
  vi.resetModules();
  vi.restoreAllMocks();
});

describe("parseReferenceDate", () => {
  it("is off when the option is absent or blank", () => {
    for (const raw of [undefined, "", "   "]) expect(parseReferenceDate(raw, "development")).toBeNull();
    expect(parseReferenceDate(undefined, "production")).toBeNull();
  });

  it("accepts a real calendar date, including leap days", () => {
    expect(parseReferenceDate("2027-02-15", "development")).toBe("2027-02-15");
    expect(parseReferenceDate(" 2028-02-29 ", undefined)).toBe("2028-02-29");
    expect(parseReferenceDate("2027-02-15", "test")).toBe("2027-02-15");
  });

  it.each(["2027-02-30", "2027-13-01", "2027-00-10", "2027-02-29", "15/02/2027", "2027-2-5", "2027-02-15T00:00:00Z", "tomorrow", "20270215"])(
    "refuses the invalid value %j with a clear message",
    (raw) => {
      expect(() => parseReferenceDate(raw, "development")).toThrow(/APP_REFERENCE_DATE must be a real calendar date in YYYY-MM-DD format/);
    },
  );

  it("refuses any reference date in production", () => {
    expect(() => parseReferenceDate("2027-02-15", "production")).toThrow(/must not be set when NODE_ENV=production/);
    expect(() => parseReferenceDate("not-a-date", "production")).toThrow(/production/);
  });
});

describe("businessToday", () => {
  it("is the real local date when the option is off", () => {
    expect(realToday(NOW)).toBe("2026-11-24");
    expect(businessToday({ NODE_ENV: "development" }, NOW)).toBe("2026-11-24");
    expect(isDemonstrationMode({ NODE_ENV: "development" })).toBe(false);
  });

  it("is the reference date when configured, whatever the clock says", () => {
    const env = { NODE_ENV: "development", APP_REFERENCE_DATE: "2027-02-15" } as NodeJS.ProcessEnv;
    expect(businessToday(env, NOW)).toBe("2027-02-15");
    expect(businessToday(env, new Date(2030, 0, 1))).toBe("2027-02-15");
    expect(isDemonstrationMode(env)).toBe(true);
  });

  it("fails rather than ignoring a bad or production configuration", () => {
    expect(() => businessToday({ NODE_ENV: "development", APP_REFERENCE_DATE: "2027-02-31" } as NodeJS.ProcessEnv, NOW)).toThrow();
    expect(() => businessToday({ NODE_ENV: "production", APP_REFERENCE_DATE: "2027-02-15" } as NodeJS.ProcessEnv, NOW)).toThrow();
  });
});

describe("start-up validation in config", () => {
  it("stops the API when the option is set in production", async () => {
    vi.stubEnv("NODE_ENV", "production");
    vi.stubEnv("APP_REFERENCE_DATE", "2027-02-15");
    vi.stubEnv("JWT_SECRET", "x".repeat(40));
    await expect(import("../config.js")).rejects.toThrow(/APP_REFERENCE_DATE.*production/);
  });

  it("stops the API on an invalid value", async () => {
    vi.stubEnv("APP_REFERENCE_DATE", "2027-02-30");
    vi.stubEnv("JWT_SECRET", "x".repeat(40));
    await expect(import("../config.js")).rejects.toThrow(/real calendar date/);
  });

  it("starts with a valid value, warns, and exposes it", async () => {
    vi.stubEnv("APP_REFERENCE_DATE", "2027-02-15");
    vi.stubEnv("JWT_SECRET", "x".repeat(40));
    const { config } = await import("../config.js");
    expect(config.referenceDate).toBe("2027-02-15");
    // Phase 4A: start-up warnings are collected by loadConfig and written by the structured logger (src/index.ts).
    expect(config.warnings.join(" ")).toContain("DEMONSTRATION MODE");
  });

  it("starts normally without the option", async () => {
    vi.stubEnv("APP_REFERENCE_DATE", "");
    vi.stubEnv("JWT_SECRET", "x".repeat(40));
    const { config } = await import("../config.js");
    expect(config.referenceDate).toBeNull();
  });
});

describe("security-sensitive time stays real", () => {
  it("issues sessions that expire eight real hours from now, not from the reference date", async () => {
    vi.stubEnv("APP_REFERENCE_DATE", "2027-02-15");
    vi.stubEnv("JWT_SECRET", "x".repeat(40));
    const { signSession } = await import("./session.js");
    const claims = jwt.decode(signSession(1, 0)) as { iat: number; exp: number };
    const nowSeconds = Date.now() / 1000;
    expect(Math.abs(claims.iat - nowSeconds)).toBeLessThan(120);
    expect(Math.abs(claims.exp - (nowSeconds + 8 * 3600))).toBeLessThan(120);
    expect(new Date(claims.exp * 1000).getFullYear()).toBe(new Date().getFullYear());
  });

  it("does not use the business date in sessions, password reset, rate limiting or account timestamps", () => {
    const root = resolve(import.meta.dirname, "..");
    for (const file of ["lib/session.ts", "lib/accounts.ts", "routes/password-reset.ts", "routes/auth.ts", "middleware/rate-limit.ts", "middleware/auth.ts"]) {
      const source = readFileSync(resolve(root, file), "utf8");
      expect(source, file).not.toMatch(/todayIso|businessToday|business-date|APP_REFERENCE_DATE|realToday/);
    }
  });
});
