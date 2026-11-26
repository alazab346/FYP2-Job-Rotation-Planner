// Production configuration must fail fast on missing or unsafe values (Phase 4A). Pure: no database.
import { describe, expect, it } from "vitest";
import { loadConfig, selfRegistrationAllowed } from "./config.js";

const SECRET = "4f9c2a7e1b8d3f6a0c5e9b2d7a4f1c8e6b3d0a9f";
const prod = (over: Record<string, string | undefined> = {}) => ({
  NODE_ENV: "production",
  JWT_SECRET: SECRET,
  WEB_ORIGIN: "https://planner.example-university.edu",
  DATABASE_URL: "postgresql://jrp_app:Xk2-generated-9Qp@db.internal:5432/jrp",
  SMTP_HOST: "smtp.example-university.edu",
  ...over,
});

describe("loadConfig: production refuses unsafe settings", () => {
  it("accepts a complete, safe production configuration with secure defaults", () => {
    const c = loadConfig(prod());
    expect(c.isProduction).toBe(true);
    expect(c.selfRegistration).toBe(false);
    expect(c.trustProxy).toBe(false);
    expect(c.referenceDate).toBeNull();
    expect(c.metricsToken).toBeNull();
    expect(c.warnings).toEqual([]);
  });

  it.each([
    ["a missing JWT secret", { JWT_SECRET: undefined }, /JWT_SECRET/],
    ["a short JWT secret", { JWT_SECRET: "short-secret" }, /JWT_SECRET/],
    ["a placeholder JWT secret", { JWT_SECRET: "<long-random-secret-placeholder-value-here>" }, /JWT_SECRET/],
    ["a repetitive JWT secret", { JWT_SECRET: "a".repeat(40) }, /JWT_SECRET/],
    ["a missing WEB_ORIGIN", { WEB_ORIGIN: undefined }, /WEB_ORIGIN must be set/],
    ["an http WEB_ORIGIN", { WEB_ORIGIN: "http://planner.example-university.edu" }, /https/],
    ["a WEB_ORIGIN with a path", { WEB_ORIGIN: "https://planner.example-university.edu/app" }, /origin only/],
    ["a missing DATABASE_URL", { DATABASE_URL: undefined }, /DATABASE_URL/],
    ["a default database password", { DATABASE_URL: "postgresql://planner:planner@db:5432/jrp" }, /default or example password/],
    ["a demonstration reference date", { APP_REFERENCE_DATE: "2027-02-15" }, /APP_REFERENCE_DATE/],
    ["trusting every proxy", { TRUST_PROXY: "true" }, /TRUST_PROXY/],
    ["an invalid registration flag", { ALLOW_SELF_REGISTRATION: "yes" }, /ALLOW_SELF_REGISTRATION/],
    ["an unknown log level", { LOG_LEVEL: "verbose" }, /LOG_LEVEL/],
    ["a weak metrics token", { METRICS_TOKEN: "short" }, /METRICS_TOKEN/],
    ["an invalid port", { PORT: "70000" }, /PORT/],
    ["a disabled or tiny API rate limit", { API_RATE_LIMIT_PER_MINUTE: "0" }, /API_RATE_LIMIT_PER_MINUTE/],
    ["a non-numeric API rate limit", { API_RATE_LIMIT_PER_MINUTE: "lots" }, /API_RATE_LIMIT_PER_MINUTE/],
  ])("refuses %s", (_name, over, message) => {
    expect(() => loadConfig(prod(over))).toThrow(message);
  });

  it("accepts a declared proxy hop count and warns about risky but legal choices", () => {
    expect(loadConfig(prod({ TRUST_PROXY: "1" })).trustProxy).toBe(1);
    const c = loadConfig(prod({ ALLOW_SELF_REGISTRATION: "true", SMTP_HOST: undefined }));
    expect(c.selfRegistration).toBe(true);
    expect(c.warnings.join(" ")).toMatch(/ALLOW_SELF_REGISTRATION=true/);
    expect(c.warnings.join(" ")).toMatch(/SMTP_HOST/);
  });
});

describe("loadConfig: development keeps working locally", () => {
  it("uses localhost defaults outside production and still requires a real JWT secret", () => {
    const c = loadConfig({ NODE_ENV: "development", JWT_SECRET: SECRET });
    expect(c.webOrigin).toBe("http://localhost:5173");
    expect(c.isProduction).toBe(false);
    expect(() => loadConfig({ NODE_ENV: "development", JWT_SECRET: "change-me" })).toThrow(/JWT_SECRET/);
  });
  it("allows the demonstration reference date outside production only", () => {
    expect(loadConfig({ NODE_ENV: "development", JWT_SECRET: SECRET, APP_REFERENCE_DATE: "2027-02-15" }).referenceDate).toBe("2027-02-15");
  });
});

describe("self-registration flag", () => {
  it("is off unless explicitly true", () => {
    expect(selfRegistrationAllowed({})).toBe(false);
    expect(selfRegistrationAllowed({ ALLOW_SELF_REGISTRATION: "false" })).toBe(false);
    expect(selfRegistrationAllowed({ ALLOW_SELF_REGISTRATION: "true" })).toBe(true);
  });
});
