import path from "node:path";
import { defineConfig } from "vitest/config";

// Unit tests for pure front-end logic (no DOM): date helpers and settings adapters.
export default defineConfig({
  resolve: { alias: { "@": path.resolve(__dirname, "./src") } },
  // Tests exercise the mock adapters, so they get the mock demo password (see vite.config.ts).
  define: { __MOCK_DEMO_PASSWORD__: JSON.stringify("demo1234") },
  test: { environment: "node", include: ["src/**/*.test.ts"] },
});
