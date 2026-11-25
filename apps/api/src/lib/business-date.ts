// The business date: the calendar day that planning, execution and assessment dates are checked against
// ("not in the future", month defaults). It is the real local date unless a local demonstration reference date is
// configured with APP_REFERENCE_DATE, which lets the synthetic timeline (a baseline dated 2026-12-31 and a plan for
// 2027-01) be exercised in order without waiting for the calendar (docs/decisions.md X-15).
//
// Deliberately narrow: only business-date validation and month defaults use this. Sessions and JWT expiry, password
// reset tokens, rate limiting, audit timestamps (created/updated/finalised/recorded) and logs keep the real clock.
// The value comes only from the server's environment, never from a request, and production refuses to run with it.

const ISO_DATE = /^\d{4}-\d{2}-\d{2}$/;

/**
 * The configured demonstration date, or null when the option is off. Throws when the value is not a real
 * YYYY-MM-DD date, or when it is set in production.
 */
export function parseReferenceDate(raw: string | undefined, nodeEnv: string | undefined): string | null {
  const value = raw?.trim();
  if (!value) return null;
  if (nodeEnv === "production")
    throw new Error("APP_REFERENCE_DATE is a local demonstration option and must not be set when NODE_ENV=production.");
  const date = new Date(`${value}T00:00:00Z`);
  if (!ISO_DATE.test(value) || Number.isNaN(date.getTime()) || date.toISOString().slice(0, 10) !== value)
    throw new Error(`APP_REFERENCE_DATE must be a real calendar date in YYYY-MM-DD format (got "${value}").`);
  return value;
}

/** The real local calendar date ("YYYY-MM-DD"). */
export const realToday = (now: Date = new Date()) => now.toLocaleDateString("en-CA");

/** The active business date: the reference date when configured, otherwise the real date. */
export const businessToday = (env: NodeJS.ProcessEnv = process.env, now: Date = new Date()) =>
  parseReferenceDate(env.APP_REFERENCE_DATE, env.NODE_ENV) ?? realToday(now);

/** True when a demonstration reference date is active. */
export const isDemonstrationMode = (env: NodeJS.ProcessEnv = process.env) => parseReferenceDate(env.APP_REFERENCE_DATE, env.NODE_ENV) !== null;
