// Small in-memory fixed-window limiters (no extra dependency). Suitable for the single API instance of the academic
// pilot; with several instances each would count separately and a shared store is needed (docs/operations/BACKLOG.md
// R-04). Memory is bounded: expired windows are pruned, and when MAX_KEYS live windows exist the oldest are dropped.
import type { NextFunction, Request, Response } from "express";
import { config } from "../config.js";
import { HttpError } from "../lib/http-error.js";
import { readSession } from "../lib/session.js";

const MAX_KEYS = 10_000;

interface Options {
  max: number;
  windowMs: number;
  /** Message of the 429 response. */
  message?: string;
  /** Bucket key; the client IP (proxy-aware through TRUST_PROXY) by default. */
  key?: (req: Request) => string;
  /** Requests for which the limiter does not count. */
  skip?: (req: Request) => boolean;
}

export function rateLimit({ max, windowMs, message = "Too many sign-in attempts. Please wait a few minutes and try again.", key, skip }: Options) {
  const hits = new Map<string, { count: number; resetAt: number }>();

  const middleware = (req: Request, res: Response, next: NextFunction) => {
    if (skip?.(req)) return next();
    const now = Date.now();
    const k = key ? key(req) : (req.ip ?? "unknown");
    let entry = hits.get(k);
    if (!entry || entry.resetAt <= now) {
      hits.delete(k); // re-inserted at the end, so Map order stays oldest-first
      entry = { count: 0, resetAt: now + windowMs };
      hits.set(k, entry);
    }
    entry.count += 1;

    if (hits.size > MAX_KEYS) {
      for (const [hk, v] of hits) if (v.resetAt <= now) hits.delete(hk);
      // Still too many live windows (many distinct clients): drop the oldest rather than grow without bound.
      for (const hk of hits.keys()) {
        if (hits.size <= MAX_KEYS) break;
        if (hk !== k) hits.delete(hk);
      }
    }

    if (entry.count > max) {
      const retryAfter = Math.max(1, Math.ceil((entry.resetAt - now) / 1000));
      throw new HttpError(429, message, retryAfter); // the error handler sets Retry-After and retryAfterSeconds
    }
    next();
  };
  /** Forgets all counts (tests). */
  middleware.reset = () => hits.clear();
  return middleware;
}

/**
 * Overall API request limit per signed-in user (or per client IP without a valid session), so one account or one
 * client cannot monopolise the single pilot instance with expensive report or planning requests. Health and
 * metrics endpoints are not counted. `perMinute` 0 disables it (the default only under NODE_ENV=test).
 */
export function apiRateLimit(perMinute: number = config.apiRateLimitPerMinute) {
  if (perMinute <= 0) return (_req: Request, _res: Response, next: NextFunction) => next();
  return rateLimit({
    max: perMinute,
    windowMs: 60_000,
    message: "Too many requests. Please wait a minute and try again.",
    skip: (req) => req.path.startsWith("/api/health") || req.path === "/api/metrics",
    key: (req) => {
      const claims = readSession(req.cookies?.[config.sessionCookie]);
      return claims ? `user:${claims.userId}` : `ip:${req.ip ?? "unknown"}`;
    },
  });
}
