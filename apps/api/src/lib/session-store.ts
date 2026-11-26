// Persistent, per-device sign-in sessions (final security review; migration 0012_user_session).
//
// Each sign-in creates a random 32-byte session secret. The JWT carries the secret (`sid`); the database stores only
// its SHA-256 hash, so a leaked table cannot be turned into working sessions. A request is authenticated only while
// its session row exists, belongs to the token's user, is not revoked and has not expired, in addition to the existing
// JWT, account-status and session_version checks. Logout revokes one row (one device); password change, password
// reset and deactivation still raise session_version (every device) and also revoke the rows.
//
// Transitional "legacy" mode: until migration 0012 is applied the table does not exist. Outside production the API then
// keeps the previous behaviour (no per-session revocation) and logs a warning; in production it refuses to start.
// Queries use raw, parameterised SQL so this module does not depend on a regenerated Prisma client before the
// migration is approved. All timestamps are passed from the application in UTC (never the database's now()).
import { createHash, randomBytes } from "node:crypto";
import type { Prisma } from "@prisma/client";
import { config } from "../config.js";
import { logger } from "./logger.js";
import { prisma } from "./prisma.js";

export type SessionStoreMode = "database" | "legacy";

/** Revoked and expired rows are kept this long (diagnostics), then purged. */
const RETENTION_MS = 24 * 60 * 60 * 1000;
const PURGE_BATCH = 1000;
const PURGE_MAX_BATCHES = 20;

export const SESSION_SECRET_PATTERN = /^[A-Za-z0-9_-]{43}$/;
export const newSessionSecret = () => randomBytes(32).toString("base64url");
export const hashSessionSecret = (secret: string) => createHash("sha256").update(secret).digest("hex");

/** Detects whether the session table exists. Uncached; `sessionStoreMode` caches it. */
export async function detectSessionStore(production: boolean = config.isProduction): Promise<SessionStoreMode> {
  const [{ present }] = await prisma.$queryRaw<{ present: boolean }[]>`SELECT to_regclass('public.user_session') IS NOT NULL AS present`;
  if (present) return "database";
  if (production) throw new Error("The user_session table is missing: apply migration 0012_user_session before starting the API in production.");
  logger.warn("session store: user_session table missing, running in LEGACY session mode (logout does not revoke copied tokens). Apply migration 0012_user_session.");
  return "legacy";
}

let modePromise: Promise<SessionStoreMode> | null = null;
/** The session mode of this process, detected once (retried after a transient failure). */
export function sessionStoreMode(): Promise<SessionStoreMode> {
  if (!modePromise) {
    modePromise = detectSessionStore();
    modePromise.catch(() => {
      modePromise = null;
    });
  }
  return modePromise;
}

type Db = Prisma.TransactionClient | typeof prisma;

/**
 * The session operations, grouped in one object so tests can simulate a database failure on a single operation.
 * Every function fails closed: a database error propagates to the caller.
 */
export const sessionStore = {
  /** Creates a session for a user and returns its secret (null in legacy mode). */
  async create(userId: number, now: Date = new Date()): Promise<string | null> {
    if ((await sessionStoreMode()) === "legacy") return null;
    const secret = newSessionSecret();
    const expires = new Date(now.getTime() + config.sessionHours * 60 * 60 * 1000);
    await prisma.$executeRaw`INSERT INTO user_session (session_hash, user_id, created_at, expires_at) VALUES (${hashSessionSecret(secret)}, ${userId}, ${now}, ${expires})`;
    return secret;
  },

  /** True when the secret names a live session of this user. */
  async isActive(secret: string, userId: number, now: Date = new Date()): Promise<boolean> {
    if (!SESSION_SECRET_PATTERN.test(secret)) return false;
    const rows = await prisma.$queryRaw<{ ok: number }[]>`
      SELECT 1 AS ok FROM user_session
      WHERE session_hash = ${hashSessionSecret(secret)} AND user_id = ${userId} AND revoked_at IS NULL AND expires_at > ${now}`;
    return rows.length === 1;
  },

  /** Revokes one session; returns how many rows changed (0 when it was already revoked or never existed). */
  async revoke(secret: string, now: Date = new Date()): Promise<number> {
    if (!SESSION_SECRET_PATTERN.test(secret)) return 0;
    return prisma.$executeRaw`UPDATE user_session SET revoked_at = ${now} WHERE session_hash = ${hashSessionSecret(secret)} AND revoked_at IS NULL`;
  },

  /** Revokes every live session of a user (password change/reset, deactivation). */
  async revokeAll(userId: number, now: Date = new Date(), db: Db = prisma): Promise<number> {
    if ((await sessionStoreMode()) === "legacy") return 0;
    return db.$executeRaw`UPDATE user_session SET revoked_at = ${now} WHERE user_id = ${userId} AND revoked_at IS NULL`;
  },

  /** Deletes rows that expired or were revoked more than a day ago, in bounded batches. Idempotent. */
  async purge(now: Date = new Date()): Promise<number> {
    if ((await sessionStoreMode()) === "legacy") return 0;
    const cutoff = new Date(now.getTime() - RETENTION_MS);
    let total = 0;
    for (let i = 0; i < PURGE_MAX_BATCHES; i++) {
      const n = await prisma.$executeRaw`
        DELETE FROM user_session WHERE session_hash IN (
          SELECT session_hash FROM user_session WHERE expires_at < ${cutoff} OR revoked_at < ${cutoff} LIMIT ${PURGE_BATCH})`;
      total += n;
      if (n < PURGE_BATCH) break;
    }
    return total;
  },
};
