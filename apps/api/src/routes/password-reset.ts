// "Forgot password" by email (D-37). Public routes, rate-limited.
//  - The answer to a reset request is always the same, and it is sent before
//    any lookup or email work, so nobody can tell which emails are registered.
//  - Tokens: 32 random bytes; only their SHA-256 hash is stored; one use;
//    expire after 5 minutes; a new request cancels the older links.
//  - A successful reset signs the account out everywhere (session_version).
import { Router } from "express";
import { createHash, randomBytes } from "node:crypto";
import { z } from "zod";
import { mailConfig } from "../config.js";
import { newPasswordData } from "../lib/accounts.js";
import { HttpError } from "../lib/http-error.js";
import { sendPasswordResetEmail } from "../lib/mailer.js";
import { logger } from "../lib/logger.js";
import { prisma } from "../lib/prisma.js";
import { sessionStore } from "../lib/session-store.js";
import { passwordField } from "../lib/validation.js";
import { rateLimit } from "../middleware/rate-limit.js";

export const passwordResetRouter = Router();

const hashToken = (token: string) => createHash("sha256").update(token).digest("hex");

const requestInput = z.object({ email: z.string().trim().toLowerCase().email("Enter a valid email address.").max(255) });

async function issueResetLink(email: string) {
  const user = await prisma.appUser.findUnique({ where: { email }, include: { employee: { select: { name: true } } } });
  if (!user || user.accountStatus !== "active") return;

  const token = randomBytes(32).toString("base64url");
  await prisma.$transaction([
    // Only the newest link works.
    prisma.passwordResetToken.updateMany({ where: { userId: user.userId, usedAt: null }, data: { usedAt: new Date() } }),
    prisma.passwordResetToken.create({
      data: {
        userId: user.userId,
        tokenHash: hashToken(token),
        expiresAt: new Date(Date.now() + mailConfig.resetLinkMinutes * 60_000),
      },
    }),
  ]);
  await sendPasswordResetEmail(email, user.fullName ?? user.employee?.name ?? user.loginIdentifier, token);
}

/** POST /api/auth/forgot-password { email } */
passwordResetRouter.post("/auth/forgot-password", rateLimit({ max: 5, windowMs: 15 * 60_000 }), (req, res) => {
  const { email } = requestInput.parse(req.body);
  res.status(202).json({
    message: "If an active account uses that email address, we have sent it a link to reset the password.",
  });
  // After answering, so the response time does not reveal whether the account exists.
  // The address is not logged (personal data); the request id ties the failure to the request.
  issueResetLink(email).catch((e) => logger.error("password reset email failed", { requestId: req.id, reason: e instanceof Error ? e.message : "unknown" }));
});

const resetInput = z.object({ token: z.string().min(20).max(200), newPassword: passwordField });

/** POST /api/auth/reset-password { token, newPassword } */
passwordResetRouter.post("/auth/reset-password", rateLimit({ max: 10, windowMs: 15 * 60_000 }), async (req, res) => {
  const { token, newPassword } = resetInput.parse(req.body);
  const row = await prisma.passwordResetToken.findUnique({ where: { tokenHash: hashToken(token) }, include: { user: true } });
  if (!row || row.usedAt || row.expiresAt < new Date() || row.user.accountStatus !== "active")
    throw new HttpError(400, "This reset link is invalid or has expired. Ask for a new one.");

  await prisma.$transaction([
    prisma.appUser.update({ where: { userId: row.userId }, data: await newPasswordData(newPassword, false) }),
    prisma.passwordResetToken.updateMany({ where: { userId: row.userId, usedAt: null }, data: { usedAt: new Date() } }),
  ]);
  await sessionStore.revokeAll(row.userId);
  res.json({ message: "Your password was changed. Sign in with the new password." });
});
