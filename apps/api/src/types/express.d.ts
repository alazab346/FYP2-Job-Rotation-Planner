import type { SessionUser } from "../lib/session.js";

declare global {
  namespace Express {
    interface Request {
      /** Set by requireAuth. */
      user?: SessionUser;
    }
  }
}

export {};
