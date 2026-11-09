import cors from "cors";
import express from "express";
import { healthRouter } from "./routes/health.js";

export function createApp() {
  const app = express();

  app.use(cors());
  app.use(express.json());

  app.get("/", (_req, res) => {
    res.json({
      message: "Job Rotation & Multi-Skill Development Planner API",
      status: "Running",
    });
  });

  app.use("/api", healthRouter);

  return app;
}
