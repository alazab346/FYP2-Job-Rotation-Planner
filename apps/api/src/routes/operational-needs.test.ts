import { afterAll, beforeAll, beforeEach, describe, expect, it } from "vitest";
import request from "supertest";
import { createApp } from "../app.js";
import {
  cleanTestData,
  seedTestData,
  setupTestDatabase,
  testPrisma,
  type TestSeed,
} from "../test-setup.js";

const app = createApp();
let seed: TestSeed;

function authed(method: "get" | "put", url: string, token: string) {
  return request(app)[method](url).set("Cookie", `jrp_session=${token}`);
}

beforeAll(async () => {
  await setupTestDatabase();
});

beforeEach(async () => {
  await cleanTestData();
  seed = await seedTestData();
});

afterAll(async () => {
  await testPrisma.$disconnect();
});

// ---------------------------------------------------------------- GET

describe("GET /api/operational-needs/:period", () => {
  it("returns an empty array for a period with no data", async () => {
    const res = await authed("get", "/api/operational-needs/2027-01", seed.adminToken);
    expect(res.status).toBe(200);
    expect(res.body).toEqual([]);
  });

  it("returns existing needs for a period", async () => {
    await testPrisma.operationalNeed.create({
      data: { processId: seed.process1.processId, needLevel: 3, planningPeriod: "2027-01" },
    });
    const res = await authed("get", "/api/operational-needs/2027-01", seed.adminToken);
    expect(res.status).toBe(200);
    expect(res.body).toHaveLength(1);
    expect(res.body[0]).toMatchObject({
      processId: seed.process1.processId,
      needLevel: 3,
      planningPeriod: "2027-01",
    });
    expect(res.body[0].operationalNeedId).toBeTypeOf("number");
  });

  it("filters by period (does not leak other periods)", async () => {
    await testPrisma.operationalNeed.createMany({
      data: [
        { processId: seed.process1.processId, needLevel: 2, planningPeriod: "2027-01" },
        { processId: seed.process1.processId, needLevel: 4, planningPeriod: "2027-02" },
      ],
    });
    const res = await authed("get", "/api/operational-needs/2027-01", seed.adminToken);
    expect(res.body).toHaveLength(1);
    expect(res.body[0].planningPeriod).toBe("2027-01");
  });

  it("rejects an invalid period format", async () => {
    const res = await authed("get", "/api/operational-needs/2027-13", seed.adminToken);
    expect(res.status).toBe(400);
    expect(res.body.error).toMatch(/planning period/i);
  });

  it("rejects a non-YYYY-MM string", async () => {
    const res = await authed("get", "/api/operational-needs/january", seed.adminToken);
    expect(res.status).toBe(400);
  });

  it("allows a viewer (settings.view) to read", async () => {
    const res = await authed("get", "/api/operational-needs/2027-01", seed.viewerToken);
    expect(res.status).toBe(200);
  });

  it("rejects unauthenticated requests", async () => {
    const res = await request(app).get("/api/operational-needs/2027-01");
    expect(res.status).toBe(401);
  });

  it("rejects a user without settings.view", async () => {
    const res = await authed("get", "/api/operational-needs/2027-01", seed.noPermsToken);
    expect(res.status).toBe(403);
  });
});

// ---------------------------------------------------------------- PUT

describe("PUT /api/operational-needs/:period", () => {
  it("creates new need entries", async () => {
    const entries = [
      { processId: seed.process1.processId, needLevel: 3 },
      { processId: seed.process2.processId, needLevel: 5 },
    ];
    const res = await authed("put", "/api/operational-needs/2027-01", seed.adminToken).send(entries);
    expect(res.status).toBe(200);
    expect(res.body).toHaveLength(2);
    expect(res.body.map((n: { processId: number }) => n.processId).sort()).toEqual(
      [seed.process1.processId, seed.process2.processId].sort(),
    );
  });

  it("updates existing need entries", async () => {
    await testPrisma.operationalNeed.create({
      data: { processId: seed.process1.processId, needLevel: 2, planningPeriod: "2027-01" },
    });
    const res = await authed("put", "/api/operational-needs/2027-01", seed.adminToken)
      .send([{ processId: seed.process1.processId, needLevel: 4 }]);
    expect(res.status).toBe(200);
    const updated = res.body.find((n: { processId: number }) => n.processId === seed.process1.processId);
    expect(updated.needLevel).toBe(4);
  });

  it("returns the full period list after update", async () => {
    await testPrisma.operationalNeed.create({
      data: { processId: seed.process1.processId, needLevel: 1, planningPeriod: "2027-01" },
    });
    const res = await authed("put", "/api/operational-needs/2027-01", seed.adminToken)
      .send([{ processId: seed.process2.processId, needLevel: 5 }]);
    expect(res.status).toBe(200);
    expect(res.body).toHaveLength(2);
  });

  it("is idempotent (same input produces same result)", async () => {
    const entries = [{ processId: seed.process1.processId, needLevel: 3 }];
    await authed("put", "/api/operational-needs/2027-01", seed.adminToken).send(entries);
    const res = await authed("put", "/api/operational-needs/2027-01", seed.adminToken).send(entries);
    expect(res.status).toBe(200);
    expect(res.body).toHaveLength(1);
    expect(res.body[0].needLevel).toBe(3);
  });

  it("preserves other periods when updating one", async () => {
    await testPrisma.operationalNeed.create({
      data: { processId: seed.process1.processId, needLevel: 1, planningPeriod: "2027-02" },
    });
    await authed("put", "/api/operational-needs/2027-01", seed.adminToken)
      .send([{ processId: seed.process1.processId, needLevel: 5 }]);
    const other = await testPrisma.operationalNeed.findMany({ where: { planningPeriod: "2027-02" } });
    expect(other).toHaveLength(1);
    expect(other[0].needLevel).toBe(1);
  });

  // --- validation ---

  it("rejects need level below 1", async () => {
    const res = await authed("put", "/api/operational-needs/2027-01", seed.adminToken)
      .send([{ processId: seed.process1.processId, needLevel: 0 }]);
    expect(res.status).toBe(400);
  });

  it("rejects need level above 5", async () => {
    const res = await authed("put", "/api/operational-needs/2027-01", seed.adminToken)
      .send([{ processId: seed.process1.processId, needLevel: 6 }]);
    expect(res.status).toBe(400);
  });

  it("rejects non-integer need levels", async () => {
    const res = await authed("put", "/api/operational-needs/2027-01", seed.adminToken)
      .send([{ processId: seed.process1.processId, needLevel: 2.5 }]);
    expect(res.status).toBe(400);
  });

  it("rejects a non-existent process", async () => {
    const res = await authed("put", "/api/operational-needs/2027-01", seed.adminToken)
      .send([{ processId: 99999, needLevel: 3 }]);
    expect(res.status).toBe(400);
    expect(res.body.error).toMatch(/99999.*not found/i);
  });

  it("rejects an inactive process with 409", async () => {
    const res = await authed("put", "/api/operational-needs/2027-01", seed.adminToken)
      .send([{ processId: seed.inactiveProcess.processId, needLevel: 2 }]);
    expect(res.status).toBe(409);
    expect(res.body.error).toMatch(/inactive/i);
  });

  it("rejects duplicate process IDs in the same request", async () => {
    const res = await authed("put", "/api/operational-needs/2027-01", seed.adminToken)
      .send([
        { processId: seed.process1.processId, needLevel: 1 },
        { processId: seed.process1.processId, needLevel: 2 },
      ]);
    expect(res.status).toBe(400);
    expect(res.body.error).toMatch(/duplicate/i);
  });

  it("rejects an empty array", async () => {
    const res = await authed("put", "/api/operational-needs/2027-01", seed.adminToken).send([]);
    expect(res.status).toBe(400);
  });

  it("rejects an invalid period format", async () => {
    const res = await authed("put", "/api/operational-needs/bad-period", seed.adminToken)
      .send([{ processId: seed.process1.processId, needLevel: 3 }]);
    expect(res.status).toBe(400);
  });

  it("rejects a malformed request body", async () => {
    const res = await authed("put", "/api/operational-needs/2027-01", seed.adminToken)
      .set("Content-Type", "application/json")
      .send("not json{");
    expect(res.status).toBe(400);
  });

  // --- authorization ---

  it("rejects unauthenticated PUT requests", async () => {
    const res = await request(app)
      .put("/api/operational-needs/2027-01")
      .send([{ processId: seed.process1.processId, needLevel: 3 }]);
    expect(res.status).toBe(401);
  });

  it("rejects a viewer (settings.view only) from writing", async () => {
    const res = await authed("put", "/api/operational-needs/2027-01", seed.viewerToken)
      .send([{ processId: seed.process1.processId, needLevel: 3 }]);
    expect(res.status).toBe(403);
  });

  it("rejects a user with no permissions from writing", async () => {
    const res = await authed("put", "/api/operational-needs/2027-01", seed.noPermsToken)
      .send([{ processId: seed.process1.processId, needLevel: 3 }]);
    expect(res.status).toBe(403);
  });

  // --- response contract ---

  it("response matches the OperationalNeed shared type", async () => {
    const res = await authed("put", "/api/operational-needs/2027-01", seed.adminToken)
      .send([{ processId: seed.process1.processId, needLevel: 3 }]);
    expect(res.status).toBe(200);
    const item = res.body[0];
    expect(item).toHaveProperty("operationalNeedId");
    expect(item).toHaveProperty("processId");
    expect(item).toHaveProperty("needLevel");
    expect(item).toHaveProperty("planningPeriod");
    expect(Object.keys(item).sort()).toEqual(
      ["needLevel", "operationalNeedId", "planningPeriod", "processId"].sort(),
    );
  });

  // --- transaction atomicity ---

  it("does not partially save when one entry is invalid", async () => {
    const res = await authed("put", "/api/operational-needs/2027-01", seed.adminToken)
      .send([
        { processId: seed.process1.processId, needLevel: 3 },
        { processId: 99999, needLevel: 2 },
      ]);
    expect(res.status).toBe(400);
    const rows = await testPrisma.operationalNeed.findMany({ where: { planningPeriod: "2027-01" } });
    expect(rows).toHaveLength(0);
  });

  // --- concurrency ---

  it("concurrent upserts for the same process-period do not create duplicates", async () => {
    const payload = [{ processId: seed.process1.processId, needLevel: 3 }];
    const results = await Promise.all([
      authed("put", "/api/operational-needs/2027-01", seed.adminToken).send(payload),
      authed("put", "/api/operational-needs/2027-01", seed.adminToken).send(payload),
      authed("put", "/api/operational-needs/2027-01", seed.adminToken).send(payload),
    ]);
    // All should succeed (200) — the unique index + upsert handles the race.
    for (const res of results) {
      expect(res.status).toBe(200);
    }
    // Only one row should exist for this process-period.
    const rows = await testPrisma.operationalNeed.findMany({
      where: { processId: seed.process1.processId, planningPeriod: "2027-01" },
    });
    expect(rows).toHaveLength(1);
  });

  it("concurrent upserts for different processes succeed independently", async () => {
    const results = await Promise.all([
      authed("put", "/api/operational-needs/2027-01", seed.adminToken)
        .send([{ processId: seed.process1.processId, needLevel: 2 }]),
      authed("put", "/api/operational-needs/2027-01", seed.adminToken)
        .send([{ processId: seed.process2.processId, needLevel: 4 }]),
    ]);
    for (const res of results) {
      expect(res.status).toBe(200);
    }
    const rows = await testPrisma.operationalNeed.findMany({
      where: { planningPeriod: "2027-01" },
      orderBy: { processId: "asc" },
    });
    expect(rows).toHaveLength(2);
  });

  // --- database persistence ---

  it("saved data persists and is returned by subsequent GET", async () => {
    await authed("put", "/api/operational-needs/2027-03", seed.adminToken)
      .send([{ processId: seed.process1.processId, needLevel: 5 }]);
    const res = await authed("get", "/api/operational-needs/2027-03", seed.adminToken);
    expect(res.status).toBe(200);
    expect(res.body).toHaveLength(1);
    expect(res.body[0].needLevel).toBe(5);
  });

  // --- preservation of unrelated records ---

  it("updating one process does not change another in the same period", async () => {
    await authed("put", "/api/operational-needs/2027-01", seed.adminToken)
      .send([
        { processId: seed.process1.processId, needLevel: 1 },
        { processId: seed.process2.processId, needLevel: 2 },
      ]);
    await authed("put", "/api/operational-needs/2027-01", seed.adminToken)
      .send([{ processId: seed.process1.processId, needLevel: 5 }]);
    const res = await authed("get", "/api/operational-needs/2027-01", seed.adminToken);
    const p1 = res.body.find((n: { processId: number }) => n.processId === seed.process1.processId);
    const p2 = res.body.find((n: { processId: number }) => n.processId === seed.process2.processId);
    expect(p1.needLevel).toBe(5);
    expect(p2.needLevel).toBe(2);
  });
});
