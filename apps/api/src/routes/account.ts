// My account (D-35): every signed-in user can see and update their own
// profile and change their own password. Nobody can change another user's
// details here; that needs users.manage on /api/users.
import { Router } from "express";
import bcrypt from "bcrypt";
import { z } from "zod";
import { accountView, assertEmailFree, newPasswordData } from "../lib/accounts.js";
import { HttpError } from "../lib/http-error.js";
import { prisma } from "../lib/prisma.js";
import { loadSessionUser, setSessionCookie } from "../lib/session.js";
import { sessionStore } from "../lib/session-store.js";
import { passwordField, profileFields } from "../lib/validation.js";
import { requireAuth } from "../middleware/auth.js";
import { rateLimit } from "../middleware/rate-limit.js";

export const accountRouter = Router();

/** GET /api/account: own account details. */
accountRouter.get("/account", requireAuth, async (req, res) => {
  const user = await prisma.appUser.findUniqueOrThrow({ where: { userId: req.user!.userId } });
  res.json(accountView(user));
});

const profileInput = z.object(profileFields);

/** PATCH /api/account: update own full name, email and phone. */
accountRouter.patch("/account", requireAuth, async (req, res) => {
  const input = profileInput.parse(req.body);
  await assertEmailFree(input.email, req.user!.userId);
  const user = await prisma.appUser.update({ where: { userId: req.user!.userId }, data: input });
  res.json(accountView(user));
});

const passwordInput = z
  .object({ currentPassword: z.string().min(1).max(200), newPassword: passwordField })
  .refine((v) => v.currentPassword !== v.newPassword, {
    message: "Choose a password different from the current one.",
    path: ["newPassword"],
  });

/**
 * POST /api/account/password: change own password (current password required).
 * Signs out every other session; this one gets a fresh cookie.
 */
accountRouter.post(
  "/account/password",
  rateLimit({ max: 10, windowMs: 15 * 60_000 }),
  requireAuth,
  async (req, res) => {
    const { currentPassword, newPassword } = passwordInput.parse(req.body);
    const existing = await prisma.appUser.findUniqueOrThrow({ where: { userId: req.user!.userId } });
    if (!(await bcrypt.compare(currentPassword, existing.passwordHash)))
      throw new HttpError(400, "Your current password is not correct.");

    const updated = await prisma.appUser.update({
      where: { userId: existing.userId },
      data: await newPasswordData(newPassword, false),
    });
    // The raised session_version already invalidates every older token; the rows are revoked too, and this device
    // gets a brand-new session.
    await sessionStore.revokeAll(updated.userId);
    const sid = await sessionStore.create(updated.userId);
    setSessionCookie(res, updated.userId, updated.sessionVersion, sid);
    res.json(await loadSessionUser(updated.userId));
  },
);
