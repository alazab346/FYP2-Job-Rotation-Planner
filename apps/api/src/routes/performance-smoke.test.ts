// Bounded performance and resource-limit smoke test (Phase 4A). Synthetic fixture on planner_test only; a fixed, small
// number of sequential requests (no load generation). Thresholds are generous: the point is to catch a regression of
// an order of magnitude (an N+1 query, an unbounded scan), not to benchmark the machine.
import request from "supertest";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { createApp } from "../app.js";
import { cleanTestData, seedTestData, setupTestDatabase, testPrisma } from "../test-setup.js";
import { finalizedPlan, PERIOD, seedWorkflow, today } from "../test-workflow-fixture.js";

const app = createApp();
let token = "";

beforeAll(async () => {
  await setupTestDatabase();
  await cleanTestData();
  const seed = await seedTestData();
  await seedWorkflow(seed);
  token = seed.viewerToken;
  await finalizedPlan(app, token);
});
afterAll(async () => {
  await testPrisma.$disconnect();
});

const ROUNDS = 15;
const p95 = (xs: number[]) => [...xs].sort((a, b) => a - b)[Math.ceil(xs.length * 0.95) - 1];

describe("latency of the main read endpoints (sequential, bounded)", () => {
  const endpoints = [
    `/api/analytics/overview?period=${PERIOD}`,
    "/api/analytics/progress",
    `/api/execution?period=${PERIOD}`,
    `/api/monthly-plans?period=${PERIOD}`,
    `/api/planning/preview/${PERIOD}`,
    `/api/competencies/snapshot?asOf=${today()}`,
    "/api/assessments?limit=200",
  ];
  it.each(endpoints)("%s answers with p95 under 1.5 s", async (url) => {
    const times: number[] = [];
    for (let i = 0; i < ROUNDS; i++) {
      const t = performance.now();
      const res = await request(app).get(url).set("Cookie", `jrp_session=${token}`);
      times.push(performance.now() - t);
      expect(res.status, url).toBe(200);
    }
    console.info(`perf ${url}: p95 ${p95(times).toFixed(0)} ms, max ${Math.max(...times).toFixed(0)} ms over ${ROUNDS} requests`);
    expect(p95(times)).toBeLessThan(1500);
  });
});

describe("resource limits", () => {
  const auth = (r: request.Test) => r.set("Cookie", `jrp_session=${token}`);
  it("rejects oversized JSON bodies (100 kB limit)", async () => {
    const res = await auth(request(app).post("/api/monthly-plans")).send({ period: PERIOD, padding: "x".repeat(150_000) });
    expect(res.status).toBe(413);
  });
  it("caps page sizes and report ranges", async () => {
    expect((await auth(request(app).get("/api/assessments?limit=5000"))).status).toBe(400);
    expect((await auth(request(app).get("/api/analytics/progress?from=2020-01&to=2027-01"))).status).toBe(400); // > 24 months
  });
});
