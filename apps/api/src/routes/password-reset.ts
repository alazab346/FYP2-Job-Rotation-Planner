// Password recovery with a six-digit code sent by email (D-37, revised 2026-11-28). Public, rate-limited routes:
//
//   POST /api/auth/forgot-password  { loginIdentifier, email }        -> 202, always the same answer
//   POST /api/auth/verify-otp       { loginIdentifier, email, code }  -> 200 { resetToken } (the code is used up)
//   POST /api/auth/reset-password   { resetToken, newPassword }       -> 200, password changed, every session ended
//
// Account binding: the Login ID names the account; the email typed must equal the email REGISTERED on that exact
// account. The code is sent to the address stored in the database, never to the address typed, so nobody can direct a
// code to an address of their choosing. Login ID and email are both required; the email alone never selects an account.
// A verified code is exchanged for a one-time reset authorization (lib/otp.ts) bound to that account's user id; the
// reset uses only that authorization, so no client-supplied identifier can point the reset at another account.
//
// No enumeration: every request answer is identical (unknown Login ID, wrong email, no email on file, inactive account,
// ambiguous address); the email is sent after the answer; a wrong code, a wrong pair and an expired code get the same
// message; the per-identity limits below behave the same whether or not the account exists.
// Codes: 6 random digits, valid 5 minutes, one use, stored only as a keyed hash; a new code cancels the previous ones
// (and any open reset authorization); at most one code per minute and five per hour per Login ID; five wrong codes
// cancel the current code. The role, permissions, department and email of the account are never touched. The user then
// signs in normally; no session is created here.
import bcrypt from "bcrypt";
import { Router } from "express";
import { z } from "zod";
import { mailConfig } from "../config.js";
import { newPasswordData } from "../lib/accounts.js";
import { isValidEmail } from "../lib/email-policy.js";
import { HttpError } from "../lib/http-error.js";
import { mailReadiness, sendPasswordResetCode } from "../lib/mailer.js";
import { logger } from "../lib/logger.js";
import { RESET_GRANT_PATTERN, generateOtp, generateResetGrant, otpHash, otpMatches, resetGrantHash } from "../lib/otp.js";
import { prisma } from "../lib/prisma.js";
import { sessionStore } from "../lib/session-store.js";
import { passwordField } from "../lib/validation.js";
import { rateLimit } from "../middleware/rate-limit.js";

export const passwordResetRouter = Router();

// ---------------------------------------------------------------- input rules
/** C0/C1 control characters and Unicode line/paragraph separators: never valid in a Login ID, email or code. */
const isControl = (c: number) => c <= 0x1f || (c >= 0x7f && c <= 0x9f) || c === 0x2028 || c === 0x2029;
const noControl = (s: string) => ![...s].some((ch) => isControl(ch.codePointAt(0)!));

/** Same normalisation as sign-in (trim, lower case, 1–100 characters), plus no control characters. */
export const recoveryLoginIdField = z
  .string({ error: "Enter your Login ID." })
  .max(200, "Enter a valid Login ID.")
  .refine(noControl, "Enter a valid Login ID.")
  .trim()
  .toLowerCase()
  .min(1, "Please enter your Login ID before recovering your password.")
  .max(100, "Enter a valid Login ID.");

/**
 * Same normalisation as stored emails (trim, lower case; users.ts / validation.ts), standard syntax (letters, digits and
 * . _ - + ' are accepted in the local part), at most 254 characters, no control characters or line breaks (so header
 * injection is impossible even though the typed address is never used as a recipient).
 */
export const recoveryEmailField = z
  .string({ error: "Please enter your registered email address." })
  .max(400, "Please enter a valid email address.")
  .refine(noControl, "Please enter a valid email address.")
  .trim()
  .toLowerCase()
  .min(1, "Please enter your registered email address.")
  .max(254, "Please enter a valid email address.")
  .refine(isValidEmail, "Please enter a valid email address.");

const codeField = z.string({ error: "Enter the six-digit code." }).trim().regex(/^\d{6}$/, "Enter the six-digit code.");
const resetTokenField = z.string({ error: "Your verification has expired. Request a new code." }).regex(RESET_GRANT_PATTERN, "Your verification has expired. Request a new code.");

const INVALID_CODE = "The code is incorrect or has expired. Check the latest email, or request a new code.";
const TOO_MANY_WRONG = "Too many incorrect codes. Request a new code.";
const GRANT_INVALID = "Your verification has expired or was already used. Request a new code.";
const SAME_PASSWORD = "Choose a new password that is different from your current password.";
const RECOVERY_UNAVAILABLE =
  "Password recovery by email is not available right now because the server's email service is not configured or cannot be reached. Ask an administrator to reset your password.";
/**
 * The ONLY answer to a recovery request that passed validation, whatever the Login ID and email are. It must never say
 * that a code was sent, and the response, status, timing and the screen that follows are the same whether or not the
 * pair matches an account: telling a visitor "these do not match" would reveal which Login IDs exist and which
 * addresses are registered to them (account enumeration). The help text on the code screen covers the honest case
 * "no email arrived" without confirming anything.
 */
export const REQUEST_ACCEPTED = "If these details match a registered account, a verification code will be sent to the registered email address.";

// ---------------------------------------------------------------- per-identity state (in memory, same for every Login ID)
interface IdentityState {
  issuedAt: number[]; // times a code was (or, for non-matching requests, would have been) issued, newest last
  wrong: number;
}
const MAX_IDENTITIES = 10_000;
const identities = new Map<string, IdentityState>();
const stateFor = (loginId: string) => {
  let s = identities.get(loginId);
  if (!s) {
    s = { issuedAt: [], wrong: 0 };
    if (identities.size >= MAX_IDENTITIES) identities.delete(identities.keys().next().value!);
    identities.set(loginId, s);
  }
  return s;
};

/** Whether a new code may be issued for this Login ID now (resend cooldown and hourly cap); records it when allowed. */
function allowIssue(loginId: string, now: number): boolean {
  const s = stateFor(loginId);
  s.issuedAt = s.issuedAt.filter((t) => now - t < 60 * 60_000);
  const last = s.issuedAt.at(-1);
  if (last !== undefined && now - last < mailConfig.otpResendSeconds * 1000) return false;
  if (s.issuedAt.length >= mailConfig.otpMaxPerHour) return false;
  s.issuedAt.push(now);
  s.wrong = 0; // a fresh code gets a fresh allowance of attempts
  return true;
}

/**
 * The account named by `loginId` if, and only if, it is active, has a registered email, and that email equals `email`
 * (both normalised to lower case, like stored emails). Null otherwise, without saying why.
 */
async function accountFor(loginId: string, email: string) {
  const user = await prisma.appUser.findUnique({ where: { loginIdentifier: loginId }, include: { employee: { select: { name: true } } } });
  if (!user || user.accountStatus !== "active" || !user.email) return null;
  if (user.email.trim().toLowerCase() !== email) return null;
  // The unique index on email is case-sensitive; never act on an address that another account also uses.
  const sharing = await prisma.appUser.count({ where: { email: { equals: user.email, mode: "insensitive" } } });
  if (sharing > 1) {
    logger.warn("password reset: the registered email of an account is shared with another account; no code was sent");
    return null;
  }
  return user;
}

const cancelOpen = (userId: number) =>
  prisma.passwordResetToken.updateMany({ where: { userId, usedAt: null }, data: { usedAt: new Date() } });

async function issueCode(loginId: string, email: string, requestId: string | undefined) {
  const user = await accountFor(loginId, email);
  if (!user) return;
  const code = generateOtp();
  const expiresAt = new Date(Date.now() + mailConfig.otpMinutes * 60_000);
  await prisma.$transaction([
    cancelOpen(user.userId), // only the newest code works; an open reset authorization is cancelled too
    prisma.passwordResetToken.create({ data: { userId: user.userId, tokenHash: otpHash(user.userId, expiresAt, code), expiresAt } }),
  ]);
  try {
    // The REGISTERED address from the database, never the typed one.
    await sendPasswordResetCode(user.email!, user.fullName ?? user.employee?.name ?? user.loginIdentifier, code, mailConfig.otpMinutes);
  } catch (e) {
    await cancelOpen(user.userId); // the code cannot reach its owner: do not leave a valid, undelivered code behind
    logger.error("password reset code email could not be sent", { requestId, reason: e instanceof Error ? e.message : "unknown" });
  }
}

/** Checks a code for the (Login ID, email) pair; counts wrong ones; cancels the code after too many. */
async function checkCode(loginId: string, email: string, code: string) {
  const s = stateFor(loginId);
  if (s.wrong >= mailConfig.otpMaxWrongAttempts) throw new HttpError(429, TOO_MANY_WRONG);
  const user = await accountFor(loginId, email);
  const token = user
    ? await prisma.passwordResetToken.findFirst({ where: { userId: user.userId, usedAt: null, expiresAt: { gt: new Date() } }, orderBy: { tokenId: "desc" } })
    : null;
  if (user && token && otpMatches(token.tokenHash, user.userId, token.expiresAt, code)) return { user, token };
  s.wrong += 1;
  if (s.wrong >= mailConfig.otpMaxWrongAttempts) {
    if (user) await cancelOpen(user.userId);
    throw new HttpError(429, TOO_MANY_WRONG);
  }
  throw new HttpError(400, INVALID_CODE);
}

// IP limits (on top of the per-identity rules). Exposed so tests can start from zero.
export const recoveryLimiters = {
  request: rateLimit({ max: 10, windowMs: 15 * 60_000, message: "Too many password reset requests. Please wait and try again." }),
  verify: rateLimit({ max: 30, windowMs: 15 * 60_000, message: "Too many verification attempts. Please wait and try again." }),
  reset: rateLimit({ max: 10, windowMs: 15 * 60_000, message: "Too many password reset attempts. Please wait and try again." }),
};
/** Forgets all recovery counters (tests). */
export function resetRecoveryState() {
  identities.clear();
  for (const l of Object.values(recoveryLimiters)) l.reset();
}

/** POST /api/auth/forgot-password { loginIdentifier, email } */
passwordResetRouter.post("/auth/forgot-password", recoveryLimiters.request, async (req, res) => {
  const { loginIdentifier, email } = z.object({ loginIdentifier: recoveryLoginIdField, email: recoveryEmailField }).parse(req.body);
  // The mail service cannot deliver (not configured, not running, login refused): say so rather than pretend a code was
  // sent. The check is cached and bounded (lib/mail-readiness.ts) and depends only on the server and its mail service,
  // never on the account, so every request gets the same answer and nothing is revealed.
  if (!(await mailReadiness.check())) throw new HttpError(503, RECOVERY_UNAVAILABLE);
  const allowed = allowIssue(loginIdentifier, Date.now());
  res.status(202).json({
    message: REQUEST_ACCEPTED,
    expiresInSeconds: mailConfig.otpMinutes * 60,
    resendAfterSeconds: mailConfig.otpResendSeconds,
  });
  // After answering, so the response time does not reveal whether the account exists.
  if (allowed)
    issueCode(loginIdentifier, email, req.id).catch((e) =>
      logger.error("password reset request failed", { requestId: req.id, reason: e instanceof Error ? e.message : "unknown" }),
    );
});

/**
 * POST /api/auth/verify-otp { loginIdentifier, email, code }: uses up the code and returns a one-time reset
 * authorization for that account (valid `resetGrantMinutes`). Nothing about the account changes yet.
 */
passwordResetRouter.post("/auth/verify-otp", recoveryLimiters.verify, async (req, res) => {
  const { loginIdentifier, email, code } = z
    .object({ loginIdentifier: recoveryLoginIdField, email: recoveryEmailField, code: codeField })
    .parse(req.body);
  const { user, token } = await checkCode(loginIdentifier, email, code);
  const grant = generateResetGrant();
  const expiresAt = new Date(Date.now() + mailConfig.resetGrantMinutes * 60_000);
  const consumed = await prisma.$transaction(async (tx) => {
    // Single use even under concurrent requests: only one request can mark this code row as used.
    const used = await tx.passwordResetToken.updateMany({ where: { tokenId: token.tokenId, usedAt: null }, data: { usedAt: new Date() } });
    if (used.count !== 1) return false;
    await tx.passwordResetToken.updateMany({ where: { userId: user.userId, usedAt: null }, data: { usedAt: new Date() } });
    await tx.passwordResetToken.create({ data: { userId: user.userId, tokenHash: resetGrantHash(grant), expiresAt } });
    return true;
  });
  if (!consumed) throw new HttpError(400, INVALID_CODE);
  stateFor(loginIdentifier).wrong = 0;
  res.json({ verified: true, resetToken: grant, expiresInSeconds: mailConfig.resetGrantMinutes * 60 });
});

/** POST /api/auth/reset-password { resetToken, newPassword }: other fields (user ids, Login IDs, emails) are ignored. */
passwordResetRouter.post("/auth/reset-password", recoveryLimiters.reset, async (req, res) => {
  const { resetToken, newPassword } = z.object({ resetToken: resetTokenField, newPassword: passwordField }).parse(req.body);
  const grant = await prisma.passwordResetToken.findUnique({ where: { tokenHash: resetGrantHash(resetToken) } });
  if (!grant || grant.usedAt || grant.expiresAt <= new Date()) throw new HttpError(400, GRANT_INVALID);
  const user = await prisma.appUser.findUnique({ where: { userId: grant.userId } });
  if (!user || user.accountStatus !== "active") throw new HttpError(400, GRANT_INVALID);
  // Not the current password again (the authorization stays usable so the user can choose another one).
  if (await bcrypt.compare(newPassword, user.passwordHash)) throw new HttpError(400, SAME_PASSWORD);

  const passwordData = await newPasswordData(newPassword, false);
  const done = await prisma.$transaction(async (tx) => {
    const used = await tx.passwordResetToken.updateMany({ where: { tokenId: grant.tokenId, usedAt: null }, data: { usedAt: new Date() } });
    if (used.count !== 1) return false; // used by a concurrent request
    // New hash, session_version + 1 (every existing token stops working), no forced change; role, permissions,
    // department and email untouched. Only the account the authorization was issued for.
    await tx.appUser.update({ where: { userId: grant.userId }, data: passwordData });
    await tx.passwordResetToken.updateMany({ where: { userId: grant.userId, usedAt: null }, data: { usedAt: new Date() } });
    return true;
  });
  if (!done) throw new HttpError(400, GRANT_INVALID);
  await sessionStore.revokeAll(grant.userId); // persistent sessions on every device
  res.json({ message: "Your password has been successfully reset. Please sign in using your new password." });
});
