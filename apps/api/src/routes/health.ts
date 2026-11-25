// Health endpoints (Phase 4A).
//  - GET /api/health and /api/health/live: liveness. The process is up and serving; no dependency is checked, so a
//    database outage does not make the platform restart a healthy process.
//  - GET /api/health/ready: readiness. PostgreSQL answers a trivial query within a time limit; 503 otherwise, so a
//    load balancer stops sending traffic. Responses never contain hostnames, versions or error details.
//  - GET /api/metrics: in-process counters, only with `Authorization: Bearer <METRICS_TOKEN>`; 404 when no token is
//    configured, so the endpoint does not exist by default.
import { timingSafeEqual } from "node:crypto";
import { Router } from "express";
import { logger } from "../lib/logger.js";
import { metricsSnapshot, recordReadinessFailure } from "../lib/metrics.js";
import { prisma } from "../lib/prisma.js";

export type ReadinessCheck = () => Promise<void>;

const databaseCheck: ReadinessCheck = async () => {
  await prisma.$queryRaw`SELECT 1`;
};

function withTimeout(check: ReadinessCheck, ms: number): Promise<void> {
  return new Promise((resolve, reject) => {
    const timer = setTimeout(() => reject(new Error(`readiness check timed out after ${ms} ms`)), ms);
    check().then(
      () => {
        clearTimeout(timer);
        resolve();
      },
      (e: unknown) => {
        clearTimeout(timer);
        reject(e);
      },
    );
  });
}

const sameToken = (a: string, b: string) => a.length === b.length && timingSafeEqual(Buffer.from(a), Buffer.from(b));

export function createHealthRouter({
  check = databaseCheck,
  timeoutMs = 2000,
  metricsToken = null,
}: { check?: ReadinessCheck; timeoutMs?: number; metricsToken?: string | null } = {}) {
  const router = Router();
  const live = (_req: unknown, res: { json: (b: unknown) => void }) => res.json({ status: "ok" });
  router.get("/health", live);
  router.get("/health/live", live);

  router.get("/health/ready", async (req, res) => {
    try {
      await withTimeout(check, timeoutMs);
      res.json({ status: "ready" });
    } catch (e) {
      recordReadinessFailure();
      logger.warn("readiness check failed", { requestId: req.id, reason: e instanceof Error ? e.message : "unknown" });
      res.status(503).json({ status: "unavailable" });
    }
  });

  router.get("/metrics", (req, res) => {
    const header = req.get("authorization") ?? "";
    const supplied = header.startsWith("Bearer ") ? header.slice(7) : "";
    if (!metricsToken) return void res.status(404).json({ error: "Not found." });
    if (!supplied || !sameToken(supplied, metricsToken)) return void res.status(401).json({ error: "Please sign in." });
    res.json(metricsSnapshot());
  });
  return router;
}
