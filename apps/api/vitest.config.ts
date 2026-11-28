import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { defineConfig } from "vitest/config";

// Derive the test DATABASE_URL from the project's .env before any test module
// loads, so the shared Prisma client in lib/prisma.ts connects to planner_test.
function testDatabaseUrl(): string {
  // CI has no .env: it passes the URL of its throwaway database explicitly. test-setup.ts still refuses any database that
  // is not called planner_test, so this can never point the tests at planner or planner_smoke.
  if (process.env.TEST_DATABASE_URL) return process.env.TEST_DATABASE_URL;
  const envPath = resolve(import.meta.dirname, "..", "..", ".env");
  const envText = readFileSync(envPath, "utf8");
  const match = envText.match(/^DATABASE_URL=(.+)$/m);
  if (!match) throw new Error("DATABASE_URL not found in .env");
  const devUrl = match[1].trim();
  const url = devUrl.replace(/\/planner(\?|$)/, "/planner_test$1");
  if (url === devUrl) throw new Error("Could not derive test DATABASE_URL");
  return url;
}

export default defineConfig({
  test: {
    globals: true,
    environment: "node",
    include: ["src/**/*.test.ts"],
    fileParallelism: false,
    testTimeout: 15_000,
    hookTimeout: 30_000,
    env: {
      DATABASE_URL: testDatabaseUrl(),
      // Tests must never use the developer's real mail settings (which dotenv would otherwise load from .env): empty
      // values count as "no mail server", and mail-sending tests replace the mailer with a spy.
      SMTP_HOST: "",
      SMTP_PORT: "",
      SMTP_SECURE: "",
      SMTP_USER: "",
      SMTP_PASSWORD: "",
      MAIL_FROM: "",
    },
  },
});
