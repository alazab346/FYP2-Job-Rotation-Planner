import cookieParser from "cookie-parser";
import cors from "cors";
import express from "express";
import { config } from "./config.js";
import { errorHandler, notFound } from "./middleware/errors.js";
import { requestContext } from "./middleware/request-context.js";
import { apiRateLimit } from "./middleware/rate-limit.js";
import { sameOriginWrites } from "./middleware/same-origin.js";
import { securityHeaders } from "./middleware/security-headers.js";
import { authRouter } from "./routes/auth.js";
import { createHealthRouter, type ReadinessCheck } from "./routes/health.js";
import { masterDataRouter } from "./routes/master-data.js";
import { usersRouter } from "./routes/users.js";
import { competencyRouter } from "./routes/competency.js";
import { permissionsRouter } from "./routes/permissions.js";
import { accountRouter } from "./routes/account.js";
import { operationalNeedsRouter } from "./routes/operational-needs.js";
import { scoringConfigurationsRouter } from "./routes/scoring-configurations.js";
import { constraintRulesRouter } from "./routes/constraint-rules.js";
import { availabilityRouter } from "./routes/availability.js";
import { eligibilityRouter } from "./routes/eligibility.js";
import { planningAnalysisRouter } from "./routes/planning-analysis.js";
import { monthlyPlansRouter } from "./routes/monthly-plans.js";
import { executionRouter } from "./routes/execution.js";
import { analyticsRouter } from "./routes/analytics.js";
import { selfServiceRouter } from "./routes/self-service.js";
import { passwordResetRouter } from "./routes/password-reset.js";
import { privacyRequestsRouter } from "./routes/privacy-requests.js";

/** `readinessCheck` and `apiRateLimitPerMinute` are replaceable for tests; production uses the configured values. */
export function createApp({ readinessCheck, apiRateLimitPerMinute }: { readinessCheck?: ReadinessCheck; apiRateLimitPerMinute?: number } = {}) {
  const app = express();

  app.disable("x-powered-by");
  // Only the declared number of reverse-proxy hops is trusted for the client IP (TRUST_PROXY, default none).
  app.set("trust proxy", config.trustProxy);
  app.use(requestContext);
  app.use(securityHeaders({ production: config.isProduction }));
  // Only the web app may call the API with the session cookie.
  app.use(cors({ origin: config.webOrigin, credentials: true, exposedHeaders: ["X-Total-Count"] }));
  app.use(cookieParser());
  // Counted before the body is parsed, so a flood is refused cheaply.
  app.use(apiRateLimit(apiRateLimitPerMinute));
  app.use(express.json({ limit: "100kb" }));
  app.use(sameOriginWrites);

  app.get("/", (_req, res) => {
    res.json({
      message: "Job Rotation & Multi-Skill Development Planner API",
      status: "Running",
    });
  });

  app.use("/api", createHealthRouter({ check: readinessCheck, metricsToken: config.metricsToken }));
  app.use("/api", authRouter);
  app.use("/api", masterDataRouter);
  app.use("/api", usersRouter);
  app.use("/api", competencyRouter);
  app.use("/api", permissionsRouter);
  app.use("/api", accountRouter);
  app.use("/api", operationalNeedsRouter);
  app.use("/api", scoringConfigurationsRouter);
  app.use("/api", constraintRulesRouter);
  app.use("/api", availabilityRouter);
  app.use("/api", eligibilityRouter);
  app.use("/api", planningAnalysisRouter);
  app.use("/api", monthlyPlansRouter);
  app.use("/api", executionRouter);
  app.use("/api", analyticsRouter);
  app.use("/api", selfServiceRouter);
  app.use("/api", passwordResetRouter);
  app.use("/api", privacyRequestsRouter);

  app.use(notFound);
  app.use(errorHandler);

  return app;
}
