// Shared account helpers (D-35).
import bcrypt from "bcrypt";
import type { AppUser } from "@prisma/client";
import { HttpError } from "./http-error.js";
import { prisma } from "./prisma.js";

export const SALT_ROUNDS = 10;

/** An account as the API returns it: never the password hash or session version. */
export const accountView = (u: AppUser) => ({
  userId: u.userId,
  roleId: u.roleId,
  loginIdentifier: u.loginIdentifier,
  accountStatus: u.accountStatus,
  fullName: u.fullName,
  email: u.email,
  phone: u.phone,
  mustChangePassword: u.mustChangePassword,
  passwordChangedAt: u.passwordChangedAt?.toISOString() ?? null,
  createdAt: u.createdAt.toISOString(),
});

/** Refuses an email already used by another account (emails are stored lower-case). */
export async function assertEmailFree(email: string | null | undefined, exceptUserId?: number) {
  if (!email) return;
  const other = await prisma.appUser.findUnique({ where: { email } });
  if (other && other.userId !== exceptUserId) throw new HttpError(409, "Another account already uses this email address.");
}

/**
 * Data for a new password. Raising the session version signs out every
 * existing session of the account.
 */
export async function newPasswordData(password: string, mustChangePassword: boolean) {
  return {
    passwordHash: await bcrypt.hash(password, SALT_ROUNDS),
    mustChangePassword,
    passwordChangedAt: new Date(),
    sessionVersion: { increment: 1 },
  } as const;
}
