// JWT session handling. The token only carries the user id; role and account
// status are re-read from the database on every request, so a deactivated
// account or a role change takes effect immediately.
import jwt from "jsonwebtoken";
import type { CookieOptions } from "express";
import { config } from "../config.js";
import { prisma } from "./prisma.js";

export type RoleName = "Administrator" | "Supervisor" | "Employee";

/** Same shape as SessionUser in packages/shared. */
export interface SessionUser {
  userId: number;
  loginIdentifier: string;
  role: RoleName;
  displayName: string;
  employeeId: number | null;
  /** Permission keys granted to the user's role (D-34). */
  permissions: string[];
}

export function signSession(userId: number): string {
  return jwt.sign({}, config.jwtSecret, {
    algorithm: "HS256",
    subject: String(userId),
    expiresIn: `${config.sessionHours}h`,
  });
}

/** The user id inside a valid token, or null if the token is missing, forged or expired. */
export function readSession(token: string | undefined): number | null {
  if (!token) return null;
  try {
    const payload = jwt.verify(token, config.jwtSecret, { algorithms: ["HS256"] });
    const userId = typeof payload === "object" ? Number(payload.sub) : NaN;
    return Number.isInteger(userId) && userId > 0 ? userId : null;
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

/** "test-supervisor" -> "Test Supervisor" for accounts without an employee record. */
function displayNameFrom(loginIdentifier: string): string {
  return loginIdentifier
    .split(/[-_.\s]+/)
    .filter(Boolean)
    .map((part) => part[0].toUpperCase() + part.slice(1))
    .join(" ");
}

/** Loads an active user as a SessionUser, or null if missing/inactive. */
export async function loadSessionUser(userId: number): Promise<SessionUser | null> {
  const user = await prisma.appUser.findUnique({
    where: { userId },
    include: { role: { include: { permissions: { select: { permissionKey: true } } } }, employee: true },
  });
  if (!user || user.accountStatus !== "active") return null;
  return {
    userId: user.userId,
    loginIdentifier: user.loginIdentifier,
    role: user.role.roleName as RoleName,
    displayName: user.employee?.name ?? displayNameFrom(user.loginIdentifier),
    employeeId: user.employee?.employeeId ?? null,
    permissions: user.role.permissions.map((p) => p.permissionKey).sort(),
  };
}
