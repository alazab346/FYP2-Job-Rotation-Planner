// Runtime configuration. Values come from the root .env (docs/TECH_STACK.md §11);
// the API refuses to start with a missing or placeholder JWT secret.
import dotenv from "dotenv";
import { resolve } from "node:path";

// src/config.ts and dist/config.js both sit three levels below the repo root.
dotenv.config({ path: resolve(import.meta.dirname, "..", "..", "..", ".env"), quiet: true });

const isProduction = process.env.NODE_ENV === "production";

function jwtSecret(): string {
  const secret = process.env.JWT_SECRET?.trim() ?? "";
  if (secret.length < 32 || secret.includes("<") || secret === "change-me") {
    throw new Error("JWT_SECRET must be set in .env to a random value of at least 32 characters.");
  }
  return secret;
}

export const config = {
  port: Number(process.env.PORT) || 4000,
  isProduction,
  jwtSecret: jwtSecret(),
  /** How long a sign-in lasts. */
  sessionHours: 8,
  sessionCookie: "jrp_session",
  /** The web app allowed to call the API with credentials (CORS). */
  webOrigin: process.env.WEB_ORIGIN ?? "http://localhost:5173",
};
