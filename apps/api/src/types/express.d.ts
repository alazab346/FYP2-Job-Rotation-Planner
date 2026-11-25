import type { SessionUser } from "../lib/session.js";

declare global {
  namespace Express {
    interface Request {
      /** Set by requireAuth. */
      user?: SessionUser;
      /** Correlation id set by middleware/request-context.ts. */
      id?: string;
    }
  }
}

export {};
