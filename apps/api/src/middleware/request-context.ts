// Request correlation and access logging (Phase 4A). Every response carries X-Request-Id: a well-formed id sent by a
// trusted proxy is kept, anything else is replaced with a fresh UUID (so a client cannot inject log content). One
// structured line is logged per request with the route pattern (not the raw URL or query string), status, duration
// and the signed-in user's id only.
import { randomUUID } from "node:crypto";
import type { NextFunction, Request, Response } from "express";
import { logger } from "../lib/logger.js";
import { recordRequest } from "../lib/metrics.js";

const SAFE_ID = /^[A-Za-z0-9._-]{8,64}$/;

export function requestContext(req: Request, res: Response, next: NextFunction) {
  const incoming = req.get("x-request-id");
  req.id = incoming && SAFE_ID.test(incoming) ? incoming : randomUUID();
  res.setHeader("X-Request-Id", req.id);
  const started = process.hrtime.bigint();
  res.on("finish", () => {
    const durationMs = Number(process.hrtime.bigint() - started) / 1e6;
    recordRequest(res.statusCode, durationMs);
    // Express resets req.baseUrl once the router is left, so the mount prefix is taken from the original URL.
    const route = req.route?.path ? `${req.originalUrl.startsWith("/api/") ? "/api" : ""}${req.route.path}` : "unmatched";
    const fields = { requestId: req.id, method: req.method, route, status: res.statusCode, durationMs: Math.round(durationMs), userId: req.user?.userId };
    if (res.statusCode >= 500) logger.error("request", fields);
    else if (res.statusCode >= 400) logger.info("request", fields);
    else logger.debug("request", fields);
  });
  next();
}
