// JWT session handling. The token carries the user id and the account's
// session version; role, permissions and account status are re-read from the
// database on every request, so a deactivation, role change or permission
// change takes effect immediately, and a password change/reset (which raises
// the session version) signs out every older session (D-35).
import jwt from "jsonwebtoken";
import type { CookieOptions, Response } from "express";
import { config } from "../config.js";
import { prisma } from "./prisma.js";

export type RoleName = "Administrator" | "Supervisor" | "Employee";

/** Same shape as SessionUser in packages/shared. */
export interface SessionUser {
  userId: number;
  loginIdentifier: string;
  role: RoleName;
  displayName: string;
  fullName: string | null;
  email: string | null;
  employeeId: number | null;
  /** Permission keys granted to the user's role (D-34). */
  permissions: string[];
  /** Set after an Administrator creates the account or resets its password (D-35). */
  mustChangePassword: boolean;
}

export interface SessionClaims {
  userId: number;
  sessionVersion: number;
  /** Per-device session secret (lib/session-store.ts); absent only on legacy tokens. */
  sid?: string;
}

export function signSession(userId: number, sessionVersion: number, sid?: string | null): string {
  return jwt.sign(sid ? { sv: sessionVersion, sid } : { sv: sessionVersion }, config.jwtSecret, {
    algorithm: "HS256",
    subject: String(userId),
    expiresIn: `${config.sessionHours}h`,
  });
}

/** The claims of a valid token, or null if the token is missing, forged or expired. */
export function readSession(token: string | undefined): SessionClaims | null {
  if (!token) return null;
  try {
    const payload = jwt.verify(token, config.jwtSecret, { algorithms: ["HS256"] });
    if (typeof payload !== "object") return null;
    const userId = Number(payload.sub);
    const sessionVersion = Number(payload.sv ?? 0);
    if (!Number.isInteger(userId) || userId <= 0 || !Number.isInteger(sessionVersion)) return null;
    const sid = typeof payload.sid === "string" ? payload.sid : undefined;
    return { userId, sessionVersion, ...(sid ? { sid } : {}) };
  } catch {
    return null;
  }
}

export const sessionCookieOptions: CookieOptions = {
  httpOnly: true, // not readable from JavaScript (XSS cannot steal it)
  secure: config.isProduction, // HTTPS only once deployed
  sameSite: "lax",
  path: "/",
};

/** Sets the session cookie for the given account and session (`sid` from sessionStore.create). */
export function setSessionCookie(res: Response, userId: number, sessionVersion: number, sid: string | null) {
  res.cookie(config.sessionCookie, signSession(userId, sessionVersion, sid), {
    ...sessionCookieOptions,
    maxAge: config.sessionHours * 60 * 60 * 1000,
  });
}

/** "test-supervisor" -> "Test Supervisor" for accounts without a name. */
export function displayNameFrom(loginIdentifier: string): string {
  return loginIdentifier
    .split(/[-_.\s]+/)
    .filter(Boolean)
    .map((part) => part[0].toUpperCase() + part.slice(1))
    .join(" ");
}

/**
 * Loads an active user as a SessionUser, or null if missing, inactive, or
 * (when `sessionVersion` is given) signed in with an outdated session.
 */
export async function loadSessionUser(userId: number, sessionVersion?: number): Promise<SessionUser | null> {
  const user = await prisma.appUser.findUnique({
    where: { userId },
    include: { role: { include: { permissions: { select: { permissionKey: true } } } }, employee: true },
  });
  if (!user || user.accountStatus !== "active") return null;
  if (sessionVersion !== undefined && sessionVersion !== user.sessionVersion) return null;
  return {
    userId: user.userId,
    loginIdentifier: user.loginIdentifier,
    role: user.role.roleName as RoleName,
    displayName: user.fullName ?? user.employee?.name ?? displayNameFrom(user.loginIdentifier),
    fullName: user.fullName,
    email: user.email,
    employeeId: user.employee?.employeeId ?? null,
    permissions: user.role.permissions.map((p) => p.permissionKey).sort(),
    mustChangePassword: user.mustChangePassword,
  };
}
