import type { NextFunction, Request, Response } from "express";
import { config } from "../config.js";
import { HttpError } from "../lib/http-error.js";

const SAFE_METHODS = new Set(["GET", "HEAD", "OPTIONS"]);

/**
 * CSRF defence in depth for the cookie session (in addition to SameSite=Lax and the CORS allow-list): a
 * state-changing request that a browser marks as coming from another origin is refused. Requests without
 * browser origin headers (server-to-server, tests) are unaffected; they still need a valid session cookie.
 */
export function sameOriginWrites(req: Request, _res: Response, next: NextFunction) {
  if (SAFE_METHODS.has(req.method)) return next();
  const origin = req.get("origin");
  const site = req.get("sec-fetch-site");
  if ((origin && origin !== config.webOrigin) || site === "cross-site") return next(new HttpError(403, "Cross-site request refused."));
  next();
}
