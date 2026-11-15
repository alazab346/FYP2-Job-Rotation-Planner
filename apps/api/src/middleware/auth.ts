// Authentication and authorisation (FR-1, FR-2, FR-17; AGENTS.md rule 13).
// The server is the enforcement point; the web app's checks are navigation only.
import type { NextFunction, Request, Response } from "express";
import { config } from "../config.js";
import { HttpError } from "../lib/http-error.js";
import { loadSessionUser, readSession, sessionCookieOptions, type RoleName } from "../lib/session.js";

/** Requires a valid session; attaches req.user. */
export async function requireAuth(req: Request, res: Response, next: NextFunction) {
  const userId = readSession(req.cookies?.[config.sessionCookie]);
  const user = userId ? await loadSessionUser(userId) : null;
  if (!user) {
    res.clearCookie(config.sessionCookie, sessionCookieOptions);
    throw new HttpError(401, "Please sign in.");
  }
  req.user = user;
  next();
}

/** Allows only the given roles. Use after requireAuth. */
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
