import cookieParser from "cookie-parser";
import cors from "cors";
import express from "express";
import { config } from "./config.js";
import { errorHandler, notFound } from "./middleware/errors.js";
import { sameOriginWrites } from "./middleware/same-origin.js";
import { authRouter } from "./routes/auth.js";
import { healthRouter } from "./routes/health.js";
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

export function createApp() {
  const app = express();

  app.disable("x-powered-by");
  // Only the web app may call the API with the session cookie.
  app.use(cors({ origin: config.webOrigin, credentials: true, exposedHeaders: ["X-Total-Count"] }));
  app.use(express.json({ limit: "100kb" }));
  app.use(cookieParser());
  app.use(sameOriginWrites);
  app.use((_req, res, next) => {
    res.setHeader("X-Content-Type-Options", "nosniff");
    res.setHeader("Referrer-Policy", "no-referrer");
    res.setHeader("Cache-Control", "no-store");
    next();
  });

  app.get("/", (_req, res) => {
    res.json({
      message: "Job Rotation & Multi-Skill Development Planner API",
      status: "Running",
    });
  });

  app.use("/api", healthRouter);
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

  app.use(notFound);
  app.use(errorHandler);

  return app;
}
