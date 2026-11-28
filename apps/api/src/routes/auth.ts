// FR-1 sign in / sign out, plus "who am I" for restoring a session after reload.
import { Router } from "express";
import bcrypt from "bcrypt";
import { z } from "zod";
import { config, selfRegistrationAllowed } from "../config.js";
import { HttpError } from "../lib/http-error.js";
import { mailReadiness } from "../lib/mailer.js";
import { recordAuthFailure } from "../lib/metrics.js";
import { prisma } from "../lib/prisma.js";
import { loadSessionUser, readSession, sessionCookieOptions, setSessionCookie } from "../lib/session.js";
import { sessionStore } from "../lib/session-store.js";
import { logger } from "../lib/logger.js";
import { requireAuth } from "../middleware/auth.js";
import { loginThrottle, tooManyAttempts } from "../middleware/login-throttle.js";

export const authRouter = Router();

const loginSchema = z.object({
  loginIdentifier: z.string().trim().toLowerCase().min(1).max(100),
  password: z.string().min(1).max(200),
});

// Compared against when the login ID does not exist, so a wrong ID and a wrong
// password take the same time and give the same message (no account probing).
const DUMMY_HASH = bcrypt.hashSync("not-a-real-password", 10);
const INVALID = "Invalid login ID or password.";

// Five consecutive failures from one client for one login ID start a 60-second cooldown (middleware/login-throttle.ts).
// The rule is keyed by what was typed, never by whether the account exists, so every answer is the same for known and
// unknown login IDs. The server clock decides: a refused request carries the seconds left, and a request made during the
// cooldown is refused without checking the password, so waiting is the only way through.
authRouter.post("/auth/login", async (req, res) => {
  const { loginIdentifier, password } = loginSchema.parse(req.body);
  const ip = req.ip ?? "unknown";

  const wait = loginThrottle.check(ip, loginIdentifier);
  if (wait > 0) throw tooManyAttempts(wait);

  const user = await prisma.appUser.findUnique({ where: { loginIdentifier } });
  const passwordOk = await bcrypt.compare(password, user?.passwordHash || DUMMY_HASH);
  if (!user || !passwordOk) {
    recordAuthFailure();
    const blockedFor = loginThrottle.recordFailure(ip, loginIdentifier);
    if (blockedFor > 0) throw tooManyAttempts(blockedFor); // the fifth failure answers 429 so the browser can start counting
    throw new HttpError(401, INVALID);
  }
  if (user.accountStatus !== "active") {
    recordAuthFailure();
    throw new HttpError(403, "This account is deactivated.");
  }
  loginThrottle.recordSuccess(ip, loginIdentifier);

  const sessionUser = await loadSessionUser(user.userId);
  if (!sessionUser) throw new HttpError(401, INVALID);

  // A fresh session for every sign-in (no session fixation). A session this browser still had is ended first.
  const previous = readSession(req.cookies?.[config.sessionCookie]);
  if (previous?.sid) await sessionStore.revoke(previous.sid).catch(() => 0);
  const sid = await sessionStore.create(user.userId); // a database error fails the sign-in: no cookie is set
  setSessionCookie(res, user.userId, user.sessionVersion, sid);
  res.json(sessionUser);
});

/**
 * POST /api/auth/logout: ends THIS device's session on the server (other devices stay signed in) and clears the
 * cookie. Idempotent: an unknown, expired or already revoked session still answers 204. If the server cannot record
 * the revocation, it says so (503) instead of pretending the session ended; the cookie is cleared either way.
 */
authRouter.post("/auth/logout", async (req, res) => {
  const claims = readSession(req.cookies?.[config.sessionCookie]);
  res.clearCookie(config.sessionCookie, sessionCookieOptions);
  if (claims?.sid) {
    try {
      await sessionStore.revoke(claims.sid);
    } catch (e) {
      logger.error("session revocation failed at logout", { requestId: req.id, userId: claims.userId, reason: e instanceof Error ? e.message : "unknown" });
      throw new HttpError(503, "You are signed out in this browser, but the server could not end the session. Sign in and out again, or change your password.");
    }
  }
  res.status(204).end();
});

/** GET /api/auth/options: public sign-in options the web app needs before anyone signs in. */
authRouter.get("/auth/options", async (_req, res) => {
  // passwordRecoveryByEmail: whether recovery emails can be delivered right now (a cached check of the mail server, so
  // this never waits on it for long), so the web app can say honestly when no code can be delivered.
  res.json({ selfRegistration: selfRegistrationAllowed(), passwordRecoveryByEmail: await mailReadiness.check() });
});

authRouter.get("/auth/me", requireAuth, (req, res) => {
  res.json(req.user);
});
