// Runtime configuration. Values come from the environment (locally, the root .env; docs/TECH_STACK.md §11).
// `loadConfig` validates everything once at start-up and throws on a missing or unsafe value, so a misconfigured
// API refuses to start instead of running insecurely. Production (NODE_ENV=production) is stricter: see
// docs/operations/CONFIGURATION.md for every variable.
import dotenv from "dotenv";
import { resolve } from "node:path";
import { parseReferenceDate } from "./lib/business-date.js";

// src/config.ts and dist/config.js both sit three levels below the repo root. A missing .env (CI, containers) is fine:
// dotenv never overrides variables that are already set.
dotenv.config({ path: resolve(import.meta.dirname, "..", "..", "..", ".env"), quiet: true });

export type LogLevel = "debug" | "info" | "warn" | "error" | "silent";
const LOG_LEVELS: readonly LogLevel[] = ["debug", "info", "warn", "error", "silent"];

export interface AppConfig {
  port: number;
  isProduction: boolean;
  /** Demonstration business date from APP_REFERENCE_DATE, or null (normal behaviour). Refused in production. */
  referenceDate: string | null;
  jwtSecret: string;
  /** How long a sign-in lasts. */
  sessionHours: number;
  sessionCookie: string;
  /** The web app allowed to call the API with credentials (CORS and the same-origin write guard). */
  webOrigin: string;
  /**
   * Express "trust proxy": false (no proxy, the default) or the number of reverse-proxy hops in front of the API.
   * Only the hops the operator declares are trusted, so a client cannot spoof its IP with X-Forwarded-For.
   */
  trustProxy: false | number;
  /** Public self-registration (POST /api/auth/register). Off unless explicitly enabled (Phase 4A policy). */
  selfRegistration: boolean;
  logLevel: LogLevel;
  /** Bearer token for GET /api/metrics; null disables the endpoint. */
  metricsToken: string | null;
  /** Requests per minute per signed-in user (or per IP without a session); 0 = off (only allowed outside production). */
  apiRateLimitPerMinute: number;
  /** Start-up warnings to log (not fatal). */
  warnings: string[];
}

const PLACEHOLDER = /<|change-me|changeme|example|password123/i;

function parseBoolean(name: string, raw: string | undefined, fallback: boolean): boolean {
  const v = raw?.trim().toLowerCase();
  if (v === undefined || v === "") return fallback;
  if (v === "true") return true;
  if (v === "false") return false;
  throw new Error(`${name} must be "true" or "false" (got "${raw}").`);
}

function parseTrustProxy(raw: string | undefined): false | number {
  const v = raw?.trim().toLowerCase();
  if (v === undefined || v === "" || v === "false" || v === "0") return false;
  // A hop count only: "true" (trust every proxy) would let any client set its own IP, so it is refused.
  if (/^[1-9]$/.test(v)) return Number(v);
  throw new Error(`TRUST_PROXY must be false or the number of reverse proxies in front of the API, 1 to 9 (got "${raw}").`);
}

function parseOrigin(raw: string, production: boolean): string {
  let url: URL;
  try {
    url = new URL(raw);
  } catch {
    throw new Error(`WEB_ORIGIN must be an origin such as https://planner.example.org (got "${raw}").`);
  }
  if (url.origin !== raw.replace(/\/$/, "")) throw new Error(`WEB_ORIGIN must be an origin only (scheme, host and port), without a path (got "${raw}").`);
  if (production && url.protocol !== "https:") throw new Error("WEB_ORIGIN must use https:// in production.");
  return url.origin;
}

/** Builds and validates the configuration from an environment. Throws with a clear message when it is unsafe. */
export function loadConfig(env: NodeJS.ProcessEnv): AppConfig {
  const isProduction = env.NODE_ENV === "production";
  const warnings: string[] = [];

  // Optional local demonstration date (docs/decisions.md X-15); any value in production stops the API.
  const referenceDate = parseReferenceDate(env.APP_REFERENCE_DATE, env.NODE_ENV);
  if (referenceDate)
    warnings.push(`DEMONSTRATION MODE: the business date is fixed at ${referenceDate} (APP_REFERENCE_DATE). Sessions, audit timestamps and logs still use real time.`);

  const jwtSecret = env.JWT_SECRET?.trim() ?? "";
  if (jwtSecret.length < 32 || PLACEHOLDER.test(jwtSecret))
    throw new Error("JWT_SECRET must be set to a random value of at least 32 characters (for example `openssl rand -hex 32`).");
  if (isProduction && new Set(jwtSecret).size < 10) throw new Error("JWT_SECRET is too repetitive for production; generate a random value.");

  const rawOrigin = env.WEB_ORIGIN?.trim();
  if (isProduction && !rawOrigin) throw new Error("WEB_ORIGIN must be set in production (the https:// origin of the web app).");
  const webOrigin = parseOrigin(rawOrigin || "http://localhost:5173", isProduction);

  if (isProduction) {
    const db = env.DATABASE_URL?.trim() ?? "";
    if (!db || db.includes("<")) throw new Error("DATABASE_URL must be set in production.");
    if (/\/\/[^:/]+:(planner|postgres|password)@/i.test(db)) throw new Error("DATABASE_URL uses a default or example password; use a generated one.");
    if (!env.SMTP_HOST || env.SMTP_HOST === "localhost")
      warnings.push("SMTP_HOST is not set to a mail server: password-reset emails cannot be delivered.");
  }

  const selfRegistration = parseBoolean("ALLOW_SELF_REGISTRATION", env.ALLOW_SELF_REGISTRATION, false);
  if (selfRegistration && isProduction)
    warnings.push("ALLOW_SELF_REGISTRATION=true: anyone who knows an employee number and name can create an Employee account.");

  const level = (env.LOG_LEVEL?.trim().toLowerCase() || (env.NODE_ENV === "test" ? "silent" : "info")) as LogLevel;
  if (!LOG_LEVELS.includes(level)) throw new Error(`LOG_LEVEL must be one of ${LOG_LEVELS.join(", ")} (got "${env.LOG_LEVEL}").`);

  const rawLimit = env.API_RATE_LIMIT_PER_MINUTE?.trim();
  const apiRateLimitPerMinute = rawLimit ? Number(rawLimit) : env.NODE_ENV === "test" ? 0 : 600;
  if (!Number.isInteger(apiRateLimitPerMinute) || apiRateLimitPerMinute < 0 || apiRateLimitPerMinute > 100_000)
    throw new Error(`API_RATE_LIMIT_PER_MINUTE must be a whole number from 0 to 100000 (got "${rawLimit}").`);
  if (isProduction && apiRateLimitPerMinute < 60)
    throw new Error("API_RATE_LIMIT_PER_MINUTE must be at least 60 in production (the web app makes several requests per page).");

  const metricsToken = env.METRICS_TOKEN?.trim() || null;
  if (metricsToken && (metricsToken.length < 24 || PLACEHOLDER.test(metricsToken)))
    throw new Error("METRICS_TOKEN must be a random value of at least 24 characters, or unset to disable /api/metrics.");

  const port = env.PORT ? Number(env.PORT) : 4000;
  if (!Number.isInteger(port) || port < 1 || port > 65535) throw new Error(`PORT must be a port number (got "${env.PORT}").`);

  return {
    port,
    isProduction,
    referenceDate,
    jwtSecret,
    sessionHours: 8,
    sessionCookie: "jrp_session",
    webOrigin,
    trustProxy: parseTrustProxy(env.TRUST_PROXY),
    selfRegistration,
    logLevel: level,
    metricsToken,
    apiRateLimitPerMinute,
    warnings,
  };
}

export const config = loadConfig(process.env);

/**
 * Whether public self-registration is enabled. Read per request (the value was validated at start-up) so tests can
 * switch it; production changes it only through the environment and a restart.
 */
export const selfRegistrationAllowed = (env: NodeJS.ProcessEnv = process.env) => parseBoolean("ALLOW_SELF_REGISTRATION", env.ALLOW_SELF_REGISTRATION, false);

/** Outgoing email (D-37). Defaults match the Mailpit container in docker-compose.yml. */
export const mailConfig = {
  host: process.env.SMTP_HOST || "localhost",
  port: Number(process.env.SMTP_PORT) || 1025,
  secure: process.env.SMTP_SECURE === "true",
  user: process.env.SMTP_USER || undefined,
  password: process.env.SMTP_PASSWORD || undefined,
  from: process.env.MAIL_FROM || "Job Rotation Planner <no-reply@planner.local>",
  /** How long a password-reset code (OTP) works. */
  otpMinutes: 5,
  /** Minimum time between two codes for the same recovery identity (Login ID). */
  otpResendSeconds: 60,
  /** At most this many codes per recovery identity (Login ID) per hour. */
  otpMaxPerHour: 5,
  /** How long the one-time reset authorization issued after a verified code stays usable. */
  resetGrantMinutes: 10,
  /** Wrong codes allowed before the current code is cancelled. */
  otpMaxWrongAttempts: 5,
};

/**
 * True when an outgoing mail server is configured explicitly (SMTP_HOST set). Without it the API cannot deliver
 * password-reset codes; the web app says so instead of pretending a code was sent.
 */
export const mailDeliveryConfigured = (env: NodeJS.ProcessEnv = process.env) => !!env.SMTP_HOST?.trim();
