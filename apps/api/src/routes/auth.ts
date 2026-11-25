// FR-1 sign in / sign out, plus "who am I" for restoring a session after reload.
import { Router } from "express";
import bcrypt from "bcrypt";
import { z } from "zod";
import { config, selfRegistrationAllowed } from "../config.js";
import { HttpError } from "../lib/http-error.js";
import { recordAuthFailure } from "../lib/metrics.js";
import { prisma } from "../lib/prisma.js";
import { loadSessionUser, sessionCookieOptions, setSessionCookie } from "../lib/session.js";
import { requireAuth } from "../middleware/auth.js";
import { rateLimit } from "../middleware/rate-limit.js";

export const authRouter = Router();

const loginSchema = z.object({
  loginIdentifier: z.string().trim().toLowerCase().min(1).max(100),
  password: z.string().min(1).max(200),
});

// Compared against when the login ID does not exist, so a wrong ID and a wrong
// password take the same time and give the same message (no account probing).
const DUMMY_HASH = bcrypt.hashSync("not-a-real-password", 10);
const INVALID = "Invalid login ID or password.";

authRouter.post("/auth/login", rateLimit({ max: 10, windowMs: 15 * 60_000 }), async (req, res) => {
  const { loginIdentifier, password } = loginSchema.parse(req.body);

  const user = await prisma.appUser.findUnique({ where: { loginIdentifier } });
  const passwordOk = await bcrypt.compare(password, user?.passwordHash || DUMMY_HASH);
  if (!user || !passwordOk) {
    recordAuthFailure();
    throw new HttpError(401, INVALID);
  }
  if (user.accountStatus !== "active") {
    recordAuthFailure();
    throw new HttpError(403, "This account is deactivated.");
  }

  const sessionUser = await loadSessionUser(user.userId);
  if (!sessionUser) throw new HttpError(401, INVALID);

  setSessionCookie(res, user.userId, user.sessionVersion);
  res.json(sessionUser);
});

authRouter.post("/auth/logout", (_req, res) => {
  res.clearCookie(config.sessionCookie, sessionCookieOptions);
  res.status(204).end();
});

/** GET /api/auth/options: public sign-in options the web app needs before anyone signs in. */
authRouter.get("/auth/options", (_req, res) => {
  res.json({ selfRegistration: selfRegistrationAllowed() });
});

authRouter.get("/auth/me", requireAuth, (req, res) => {
  res.json(req.user);
});
