import type { NextFunction, Request, Response } from "express";
import { ZodError } from "zod";
import { HttpError } from "../lib/http-error.js";
import { logger } from "../lib/logger.js";

export function notFound(_req: Request, _res: Response, next: NextFunction) {
  next(new HttpError(404, "Not found."));
}

/** Turns every error into a JSON body `{ error }`; never leaks stack traces or SQL. */
export function errorHandler(err: unknown, req: Request, res: Response, _next: NextFunction) {
  if (err instanceof HttpError) {
    if (err.retryAfterSeconds !== undefined) {
      res.setHeader("Retry-After", err.retryAfterSeconds);
      res.status(err.status).json({ error: err.message, retryAfterSeconds: err.retryAfterSeconds });
      return;
    }
    res.status(err.status).json({ error: err.message });
    return;
  }
  if (err instanceof ZodError) {
    res.status(400).json({
      error: "Invalid request.",
      issues: err.issues.map((i) => ({ path: i.path.join("."), message: i.message })),
    });
    return;
  }
  // Malformed JSON body from express.json()
  if (err instanceof SyntaxError && "body" in err) {
    res.status(400).json({ error: "Request body is not valid JSON." });
    return;
  }
  // Other body-parser rejections (oversized body, unsupported charset): a client error with a fixed message, not a 500.
  const type = typeof err === "object" && err !== null && "type" in err ? String((err as { type: unknown }).type) : "";
  if (type === "entity.too.large") {
    res.status(413).json({ error: "Request body is too large." });
    return;
  }
  if (type === "encoding.unsupported" || type === "charset.unsupported") {
    res.status(415).json({ error: "Unsupported request encoding." });
    return;
  }
  // Unexpected: log the error class, message and a truncated stack with the request id; the client gets a generic
  // message and the request id to quote, never the details.
  logger.error("unhandled error", {
    requestId: req.id,
    route: `${req.method} ${req.baseUrl}${req.route?.path ?? ""}`,
    error: err instanceof Error ? { name: err.name, message: err.message, stack: err.stack } : String(err),
  });
  res.status(500).json({ error: "Something went wrong on the server.", requestId: req.id });
}
