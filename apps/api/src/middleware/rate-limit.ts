// Small in-memory limiter for the login route (no extra dependency).
// Good enough for a single API process; a shared store would be needed if the
// API ever runs as several instances.
import type { NextFunction, Request, Response } from "express";
import { HttpError } from "../lib/http-error.js";

export function rateLimit({ max, windowMs }: { max: number; windowMs: number }) {
  const hits = new Map<string, { count: number; resetAt: number }>();

  return (req: Request, res: Response, next: NextFunction) => {
    const now = Date.now();
    const key = req.ip ?? "unknown";
    let entry = hits.get(key);
    if (!entry || entry.resetAt <= now) {
      entry = { count: 0, resetAt: now + windowMs };
      hits.set(key, entry);
    }
    entry.count += 1;

    // Occasional cleanup so the map cannot grow without bound.
    if (hits.size > 10_000) for (const [k, v] of hits) if (v.resetAt <= now) hits.delete(k);

    if (entry.count > max) {
      res.setHeader("Retry-After", Math.ceil((entry.resetAt - now) / 1000));
      throw new HttpError(429, "Too many sign-in attempts. Please wait a few minutes and try again.");
    }
    next();
  };
}
