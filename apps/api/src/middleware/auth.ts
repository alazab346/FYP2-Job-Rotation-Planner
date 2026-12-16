// Authentication and authorisation (FR-1, FR-2, FR-17; ENGINEERING_RULES.md rule 13).
// The server is the enforcement point; the web app's checks are navigation only.
import type { NextFunction, Request, Response } from "express";
import { config } from "../config.js";
import { HttpError } from "../lib/http-error.js";
import type { PermissionKey } from "../lib/permissions.js";
import { loadSessionUser, readSession, sessionCookieOptions, type RoleName, type SessionUser } from "../lib/session.js";
import { sessionStore, sessionStoreMode } from "../lib/session-store.js";

/**
 * Routes still allowed while the account must change its password (D-35):
 * reading the session, signing out and changing the password itself.
 */
const ALLOWED_BEFORE_PASSWORD_CHANGE = new Set(["GET /api/auth/me", "POST /api/account/password"]);

/** Requires a valid, current session; attaches req.user. */
export async function requireAuth(req: Request, res: Response, next: NextFunction) {
  const claims = readSession(req.cookies?.[config.sessionCookie]);
  let user = claims ? await loadSessionUser(claims.userId, claims.sessionVersion) : null;
  // Persistent sessions: the token must name a live session of this user. A token without one (issued before the
  // session table existed) is refused. A database error fails closed (the request errors, it is not let through).
  if (user && claims && (await sessionStoreMode()) === "database") {
    if (!claims.sid || !(await sessionStore.isActive(claims.sid, claims.userId))) user = null;
  }
  if (!user) {
    res.clearCookie(config.sessionCookie, sessionCookieOptions);
    throw new HttpError(401, "Please sign in.");
  }
  if (user.mustChangePassword && !ALLOWED_BEFORE_PASSWORD_CHANGE.has(`${req.method} ${req.baseUrl}${req.path}`)) {
    throw new HttpError(403, "Please choose a new password before continuing.");
  }
  req.user = user;
  next();
}

/** True if the user's role has the permission. */
export function hasPermission(user: SessionUser | undefined, key: PermissionKey): boolean {
  return !!user && user.permissions.includes(key);
}

/** Allows users holding ANY of the given permissions (D-34). Use after requireAuth. */
export function requirePermission(...keys: PermissionKey[]) {
  return (req: Request, _res: Response, next: NextFunction) => {
    if (!keys.some((key) => hasPermission(req.user, key))) {
      throw new HttpError(403, "You do not have permission to do this.");
    }
    next();
  };
}

/** Allows only the given roles. Use after requireAuth. Prefer requirePermission. */
export function requireRole(...roles: RoleName[]) {
  return (req: Request, _res: Response, next: NextFunction) => {
    if (!req.user || !roles.includes(req.user.role)) {
      throw new HttpError(403, "You do not have access to this resource.");
    }
    next();
  };
}

/**
 * Own-record check (FR-17): an Employee may only touch their own employee
 * record. Administrators and Supervisors pass. Use after requireAuth.
 */
export function assertOwnEmployee(req: Request, employeeId: number) {
  const user = req.user;
  if (!user) throw new HttpError(401, "Please sign in.");
  if (user.role === "Employee" && user.employeeId !== employeeId) {
    throw new HttpError(403, "You can only access your own records.");
  }
}
