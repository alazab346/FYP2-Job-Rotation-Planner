import path from "node:path";
import { defineConfig } from "vitest/config";

// Unit tests for pure front-end logic (no DOM): date helpers and settings adapters.
export default defineConfig({
  resolve: { alias: { "@": path.resolve(__dirname, "./src") } },
  test: { environment: "node", include: ["src/**/*.test.ts"] },
});
