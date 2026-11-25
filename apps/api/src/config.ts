// Runtime configuration. Values come from the root .env (docs/TECH_STACK.md §11);
// the API refuses to start with a missing or placeholder JWT secret.
import dotenv from "dotenv";
import { resolve } from "node:path";
import { parseReferenceDate } from "./lib/business-date.js";

// src/config.ts and dist/config.js both sit three levels below the repo root.
dotenv.config({ path: resolve(import.meta.dirname, "..", "..", "..", ".env"), quiet: true });

const isProduction = process.env.NODE_ENV === "production";

// Optional local demonstration date (docs/decisions.md X-15). Validated at start-up so a bad value, or any value in
// production, stops the API instead of silently changing business dates.
const referenceDate = parseReferenceDate(process.env.APP_REFERENCE_DATE, process.env.NODE_ENV);
if (referenceDate) console.warn(`DEMONSTRATION MODE: the business date is fixed at ${referenceDate} (APP_REFERENCE_DATE). Sessions, audit timestamps and logs still use real time.`);

function jwtSecret(): string {
  const secret = process.env.JWT_SECRET?.trim() ?? "";
  if (secret.length < 32 || secret.includes("<") || secret === "change-me") {
    throw new Error("JWT_SECRET must be set in .env to a random value of at least 32 characters.");
  }
  return secret;
}

export const config = {
  port: Number(process.env.PORT) || 4000,
  isProduction,
  /** Demonstration business date from APP_REFERENCE_DATE, or null (normal behaviour). */
  referenceDate,
  jwtSecret: jwtSecret(),
  /** How long a sign-in lasts. */
  sessionHours: 8,
  sessionCookie: "jrp_session",
  /** The web app allowed to call the API with credentials (CORS). */
  webOrigin: process.env.WEB_ORIGIN ?? "http://localhost:5173",
};

/** Outgoing email (D-37). Defaults match the Mailpit container in docker-compose.yml. */
export const mailConfig = {
  host: process.env.SMTP_HOST || "localhost",
  port: Number(process.env.SMTP_PORT) || 1025,
  secure: process.env.SMTP_SECURE === "true",
  user: process.env.SMTP_USER || undefined,
  password: process.env.SMTP_PASSWORD || undefined,
  from: process.env.MAIL_FROM || "Job Rotation Planner <no-reply@planner.local>",
  /** How long a reset link works. */
  resetLinkMinutes: 5,
};
