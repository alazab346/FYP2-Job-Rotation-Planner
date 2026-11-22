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

function authed(method: "get" | "put" | "post" | "patch", url: string, token: string) {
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

// ================================================================
// Scoring Configurations
// ================================================================

describe("GET /api/scoring-configurations", () => {
  it("returns an empty array when no configs exist", async () => {
    const res = await authed("get", "/api/scoring-configurations", seed.adminToken);
    expect(res.status).toBe(200);
    expect(res.body).toEqual([]);
  });

  it("returns configs sorted by effectiveDate desc, configId desc", async () => {
    await testPrisma.scoringConfiguration.createMany({
      data: [
        { weightGap: 0.4, weightBackupRisk: 0.3, weightCriticality: 0.2, weightNeed: 0.1, normalizationMethod: "min_max", effectiveDate: new Date("2027-01-01") },
        { weightGap: 0.25, weightBackupRisk: 0.25, weightCriticality: 0.25, weightNeed: 0.25, normalizationMethod: "max_scale", effectiveDate: new Date("2027-02-01") },
      ],
    });
    const res = await authed("get", "/api/scoring-configurations", seed.adminToken);
    expect(res.status).toBe(200);
    expect(res.body).toHaveLength(2);
    expect(res.body[0].effectiveDate).toBe("2027-02-01");
    expect(res.body[1].effectiveDate).toBe("2027-01-01");
  });

  it("maps Prisma field names to shared type names", async () => {
    await testPrisma.scoringConfiguration.create({
      data: { weightGap: 0.35, weightBackupRisk: 0.3, weightCriticality: 0.2, weightNeed: 0.15, normalizationMethod: "min_max", effectiveDate: new Date("2027-01-01") },
    });
    const res = await authed("get", "/api/scoring-configurations", seed.adminToken);
    const c = res.body[0];
    expect(c).toHaveProperty("skillGapWeight", 0.35);
    expect(c).toHaveProperty("backupRiskWeight", 0.3);
    expect(c).toHaveProperty("criticalityWeight", 0.2);
    expect(c).toHaveProperty("operationalNeedWeight", 0.15);
    expect(c).not.toHaveProperty("weightGap");
  });

  it("allows a viewer (settings.view) to read", async () => {
    const res = await authed("get", "/api/scoring-configurations", seed.viewerToken);
    expect(res.status).toBe(200);
  });

  it("rejects unauthenticated requests", async () => {
    const res = await request(app).get("/api/scoring-configurations");
    expect(res.status).toBe(401);
  });

  it("rejects a user without settings.view", async () => {
    const res = await authed("get", "/api/scoring-configurations", seed.noPermsToken);
    expect(res.status).toBe(403);
  });
});

describe("POST /api/scoring-configurations", () => {
  const validInput = {
    skillGapWeight: 0.4,
    backupRiskWeight: 0.3,
    criticalityWeight: 0.2,
    operationalNeedWeight: 0.1,
    normalizationMethod: "min_max",
    effectiveDate: "2027-03-01",
  };

  it("creates a new scoring configuration", async () => {
    const res = await authed("post", "/api/scoring-configurations", seed.adminToken).send(validInput);
    expect(res.status).toBe(201);
    expect(res.body).toMatchObject({
      skillGapWeight: 0.4,
      backupRiskWeight: 0.3,
      criticalityWeight: 0.2,
      operationalNeedWeight: 0.1,
      normalizationMethod: "min_max",
      effectiveDate: "2027-03-01",
    });
    expect(res.body.configId).toBeTypeOf("number");
  });

  it("rejects weights that do not sum to 1", async () => {
    const res = await authed("post", "/api/scoring-configurations", seed.adminToken)
      .send({ ...validInput, skillGapWeight: 0.5 });
    expect(res.status).toBe(400);
  });

  it("rejects negative weights", async () => {
    const res = await authed("post", "/api/scoring-configurations", seed.adminToken)
      .send({ ...validInput, skillGapWeight: -0.1, operationalNeedWeight: 0.6 });
    expect(res.status).toBe(400);
  });

  it("rejects weight above 1", async () => {
    const res = await authed("post", "/api/scoring-configurations", seed.adminToken)
      .send({ ...validInput, skillGapWeight: 1.5, backupRiskWeight: -0.2, criticalityWeight: -0.1, operationalNeedWeight: -0.2 });
    expect(res.status).toBe(400);
  });

  it("rejects invalid normalization method", async () => {
    const res = await authed("post", "/api/scoring-configurations", seed.adminToken)
      .send({ ...validInput, normalizationMethod: "z_score" });
    expect(res.status).toBe(400);
  });

  it("rejects invalid date format", async () => {
    const res = await authed("post", "/api/scoring-configurations", seed.adminToken)
      .send({ ...validInput, effectiveDate: "March 2027" });
    expect(res.status).toBe(400);
  });

  it("rejects a viewer from creating", async () => {
    const res = await authed("post", "/api/scoring-configurations", seed.viewerToken).send(validInput);
    expect(res.status).toBe(403);
  });

  it("rejects unauthenticated requests", async () => {
    const res = await request(app).post("/api/scoring-configurations").send(validInput);
    expect(res.status).toBe(401);
  });

  it("response matches the ScoringConfiguration shared type", async () => {
    const res = await authed("post", "/api/scoring-configurations", seed.adminToken).send(validInput);
    expect(Object.keys(res.body).sort()).toEqual(
      ["backupRiskWeight", "configId", "criticalityWeight", "effectiveDate", "normalizationMethod", "operationalNeedWeight", "skillGapWeight"].sort(),
    );
  });
});

// ================================================================
// Constraint Rules
// ================================================================

describe("GET /api/constraint-rules", () => {
  it("returns an empty array when no rules exist", async () => {
    const res = await authed("get", "/api/constraint-rules", seed.adminToken);
    expect(res.status).toBe(200);
    expect(res.body).toEqual([]);
  });

  it("returns rules sorted by constraintId", async () => {
    await testPrisma.constraintRule.createMany({
      data: [
        { constraintType: "availability", description: "Check shift availability", isActive: true },
        { constraintType: "safety_certification", description: "Require safety cert", parameterValue: "level_2", isActive: false },
      ],
    });
    const res = await authed("get", "/api/constraint-rules", seed.adminToken);
    expect(res.status).toBe(200);
    expect(res.body).toHaveLength(2);
    expect(res.body[0].constraintId).toBeLessThan(res.body[1].constraintId);
  });

  it("maps null parameterValue to empty string", async () => {
    await testPrisma.constraintRule.create({
      data: { constraintType: "test_type", description: "No param", parameterValue: null, isActive: true },
    });
    const res = await authed("get", "/api/constraint-rules", seed.adminToken);
    expect(res.body[0].parameterValue).toBe("");
  });

  it("allows a viewer to read", async () => {
    const res = await authed("get", "/api/constraint-rules", seed.viewerToken);
    expect(res.status).toBe(200);
  });

  it("rejects unauthenticated requests", async () => {
    const res = await request(app).get("/api/constraint-rules");
    expect(res.status).toBe(401);
  });

  it("rejects a user without settings.view", async () => {
    const res = await authed("get", "/api/constraint-rules", seed.noPermsToken);
    expect(res.status).toBe(403);
  });
});

describe("PATCH /api/constraint-rules/:id", () => {
  let ruleId: number;

  beforeEach(async () => {
    const rule = await testPrisma.constraintRule.create({
      data: { constraintType: "availability", description: "Original", parameterValue: "v1", isActive: true },
    });
    ruleId = rule.constraintId;
  });

  it("updates description only", async () => {
    const res = await authed("patch", `/api/constraint-rules/${ruleId}`, seed.adminToken)
      .send({ description: "Updated desc" });
    expect(res.status).toBe(200);
    expect(res.body.description).toBe("Updated desc");
    expect(res.body.parameterValue).toBe("v1");
    expect(res.body.isActive).toBe(true);
  });

  it("updates isActive only", async () => {
    const res = await authed("patch", `/api/constraint-rules/${ruleId}`, seed.adminToken)
      .send({ isActive: false });
    expect(res.status).toBe(200);
    expect(res.body.isActive).toBe(false);
    expect(res.body.description).toBe("Original");
  });

  it("updates parameterValue only", async () => {
    const res = await authed("patch", `/api/constraint-rules/${ruleId}`, seed.adminToken)
      .send({ parameterValue: "v2" });
    expect(res.status).toBe(200);
    expect(res.body.parameterValue).toBe("v2");
  });

  it("stores empty parameterValue as null in DB, returns empty string", async () => {
    const res = await authed("patch", `/api/constraint-rules/${ruleId}`, seed.adminToken)
      .send({ parameterValue: "" });
    expect(res.status).toBe(200);
    expect(res.body.parameterValue).toBe("");
    const dbRow = await testPrisma.constraintRule.findUnique({ where: { constraintId: ruleId } });
    expect(dbRow!.parameterValue).toBeNull();
  });

  it("updates multiple fields at once", async () => {
    const res = await authed("patch", `/api/constraint-rules/${ruleId}`, seed.adminToken)
      .send({ description: "New", parameterValue: "new_v", isActive: false });
    expect(res.status).toBe(200);
    expect(res.body).toMatchObject({ description: "New", parameterValue: "new_v", isActive: false });
  });

  it("rejects empty body", async () => {
    const res = await authed("patch", `/api/constraint-rules/${ruleId}`, seed.adminToken)
      .send({});
    expect(res.status).toBe(400);
  });

  it("rejects empty description", async () => {
    const res = await authed("patch", `/api/constraint-rules/${ruleId}`, seed.adminToken)
      .send({ description: "   " });
    expect(res.status).toBe(400);
  });

  it("returns 404 for non-existent rule", async () => {
    const res = await authed("patch", "/api/constraint-rules/99999", seed.adminToken)
      .send({ isActive: false });
    expect(res.status).toBe(404);
  });

  it("rejects a viewer from writing", async () => {
    const res = await authed("patch", `/api/constraint-rules/${ruleId}`, seed.viewerToken)
      .send({ isActive: false });
    expect(res.status).toBe(403);
  });

  it("rejects unauthenticated requests", async () => {
    const res = await request(app).patch(`/api/constraint-rules/${ruleId}`).send({ isActive: false });
    expect(res.status).toBe(401);
  });

  it("response matches the ConstraintRule shared type", async () => {
    const res = await authed("patch", `/api/constraint-rules/${ruleId}`, seed.adminToken)
      .send({ isActive: false });
    expect(Object.keys(res.body).sort()).toEqual(
      ["constraintId", "constraintType", "description", "isActive", "parameterValue"].sort(),
    );
  });
});

describe("PATCH /api/constraint-rules/:id (trainer capacity)", () => {
  let capacityId: number;

  beforeEach(async () => {
    const rule = await testPrisma.constraintRule.create({
      data: { constraintType: "mentor_capacity", description: "Trainer capacity", parameterValue: "2", isActive: true },
    });
    capacityId = rule.constraintId;
  });

  it.each(["1", "3", "1000"])("lets an administrator set the capacity to %s", async (value) => {
    const res = await authed("patch", `/api/constraint-rules/${capacityId}`, seed.adminToken).send({ parameterValue: value });
    expect(res.status).toBe(200);
    expect(res.body.parameterValue).toBe(value);
    expect((await testPrisma.constraintRule.findUnique({ where: { constraintId: capacityId } }))?.parameterValue).toBe(value);
  });

  it.each(["0", "-2", "1001", "2.5", "many", ""])("rejects the invalid capacity %j without changing the stored value", async (value) => {
    const res = await authed("patch", `/api/constraint-rules/${capacityId}`, seed.adminToken).send({ parameterValue: value });
    expect(res.status).toBe(400);
    expect(res.body.error).toContain("Trainer capacity must be a whole number from 1 to 1000");
    expect((await testPrisma.constraintRule.findUnique({ where: { constraintId: capacityId } }))?.parameterValue).toBe("2");
  });

  it("still lets the rule be switched off or described without touching the parameter", async () => {
    const res = await authed("patch", `/api/constraint-rules/${capacityId}`, seed.adminToken).send({ isActive: false, description: "x" });
    expect(res.status).toBe(200);
    expect(res.body.parameterValue).toBe("2");
  });

  it("keeps the capacity change behind settings.manage", async () => {
    const res = await authed("patch", `/api/constraint-rules/${capacityId}`, seed.viewerToken).send({ parameterValue: "3" });
    expect(res.status).toBe(403);
  });
});

// ================================================================
// Employee Availability
// ================================================================

describe("GET /api/availability/:period", () => {
  it("returns an empty array for a period with no data", async () => {
    const res = await authed("get", "/api/availability/2027-01", seed.adminToken);
    expect(res.status).toBe(200);
    expect(res.body).toEqual([]);
  });

  it("returns existing availability for a period", async () => {
    await testPrisma.employeeAvailability.create({
      data: { employeeId: seed.employee1.employeeId, planningPeriod: "2027-01", shiftIdentifier: "A", availabilityStatus: "available" },
    });
    const res = await authed("get", "/api/availability/2027-01", seed.adminToken);
    expect(res.status).toBe(200);
    expect(res.body).toHaveLength(1);
    expect(res.body[0]).toMatchObject({
      employeeId: seed.employee1.employeeId,
      planningPeriod: "2027-01",
      shiftIdentifier: "A",
      availabilityStatus: "available",
    });
  });

  it("filters by period", async () => {
    await testPrisma.employeeAvailability.createMany({
      data: [
        { employeeId: seed.employee1.employeeId, planningPeriod: "2027-01", shiftIdentifier: "A", availabilityStatus: "available" },
        { employeeId: seed.employee1.employeeId, planningPeriod: "2027-02", shiftIdentifier: "A", availabilityStatus: "unavailable" },
      ],
    });
    const res = await authed("get", "/api/availability/2027-01", seed.adminToken);
    expect(res.body).toHaveLength(1);
    expect(res.body[0].planningPeriod).toBe("2027-01");
  });

  it("rejects an invalid period", async () => {
    const res = await authed("get", "/api/availability/bad", seed.adminToken);
    expect(res.status).toBe(400);
  });

  it("allows a viewer to read", async () => {
    const res = await authed("get", "/api/availability/2027-01", seed.viewerToken);
    expect(res.status).toBe(200);
  });

  it("rejects unauthenticated requests", async () => {
    const res = await request(app).get("/api/availability/2027-01");
    expect(res.status).toBe(401);
  });

  it("rejects a user without settings.view", async () => {
    const res = await authed("get", "/api/availability/2027-01", seed.noPermsToken);
    expect(res.status).toBe(403);
  });
});

describe("PUT /api/availability/:period", () => {
  it("creates new availability entries", async () => {
    const entries = [
      { employeeId: seed.employee1.employeeId, shiftIdentifier: "A", availabilityStatus: "available" },
      { employeeId: seed.employee2.employeeId, shiftIdentifier: "B", availabilityStatus: "partial" },
    ];
    const res = await authed("put", "/api/availability/2027-01", seed.adminToken).send(entries);
    expect(res.status).toBe(200);
    expect(res.body).toHaveLength(2);
  });

  it("updates existing entries", async () => {
    await testPrisma.employeeAvailability.create({
      data: { employeeId: seed.employee1.employeeId, planningPeriod: "2027-01", shiftIdentifier: "A", availabilityStatus: "available" },
    });
    const res = await authed("put", "/api/availability/2027-01", seed.adminToken)
      .send([{ employeeId: seed.employee1.employeeId, shiftIdentifier: "A", availabilityStatus: "unavailable" }]);
    expect(res.status).toBe(200);
    const updated = res.body.find((a: { employeeId: number }) => a.employeeId === seed.employee1.employeeId);
    expect(updated.availabilityStatus).toBe("unavailable");
  });

  it("returns the full period list after upsert", async () => {
    await testPrisma.employeeAvailability.create({
      data: { employeeId: seed.employee1.employeeId, planningPeriod: "2027-01", shiftIdentifier: "A", availabilityStatus: "available" },
    });
    const res = await authed("put", "/api/availability/2027-01", seed.adminToken)
      .send([{ employeeId: seed.employee2.employeeId, shiftIdentifier: "A", availabilityStatus: "partial" }]);
    expect(res.status).toBe(200);
    expect(res.body).toHaveLength(2);
  });

  it("preserves other periods", async () => {
    await testPrisma.employeeAvailability.create({
      data: { employeeId: seed.employee1.employeeId, planningPeriod: "2027-02", shiftIdentifier: "A", availabilityStatus: "available" },
    });
    await authed("put", "/api/availability/2027-01", seed.adminToken)
      .send([{ employeeId: seed.employee1.employeeId, shiftIdentifier: "A", availabilityStatus: "unavailable" }]);
    const other = await testPrisma.employeeAvailability.findMany({ where: { planningPeriod: "2027-02" } });
    expect(other).toHaveLength(1);
    expect(other[0].availabilityStatus).toBe("available");
  });

  it("rejects duplicate employee-shift in same request", async () => {
    const res = await authed("put", "/api/availability/2027-01", seed.adminToken)
      .send([
        { employeeId: seed.employee1.employeeId, shiftIdentifier: "A", availabilityStatus: "available" },
        { employeeId: seed.employee1.employeeId, shiftIdentifier: "A", availabilityStatus: "unavailable" },
      ]);
    expect(res.status).toBe(400);
    expect(res.body.error).toMatch(/duplicate/i);
  });

  it("rejects a non-existent employee", async () => {
    const res = await authed("put", "/api/availability/2027-01", seed.adminToken)
      .send([{ employeeId: 99999, shiftIdentifier: "A", availabilityStatus: "available" }]);
    expect(res.status).toBe(400);
    expect(res.body.error).toMatch(/99999.*not found/i);
  });

  it("rejects an inactive employee with 409", async () => {
    const res = await authed("put", "/api/availability/2027-01", seed.adminToken)
      .send([{ employeeId: seed.inactiveEmployee.employeeId, shiftIdentifier: "A", availabilityStatus: "available" }]);
    expect(res.status).toBe(409);
  });

  it("rejects an empty array", async () => {
    const res = await authed("put", "/api/availability/2027-01", seed.adminToken).send([]);
    expect(res.status).toBe(400);
  });

  it("rejects an invalid period", async () => {
    const res = await authed("put", "/api/availability/bad", seed.adminToken)
      .send([{ employeeId: seed.employee1.employeeId, shiftIdentifier: "A", availabilityStatus: "available" }]);
    expect(res.status).toBe(400);
  });

  it("rejects unsupported shift identifier", async () => {
    const res = await authed("put", "/api/availability/2027-01", seed.adminToken)
      .send([{ employeeId: seed.employee1.employeeId, shiftIdentifier: "C", availabilityStatus: "available" }]);
    expect(res.status).toBe(400);
  });

  it("rejects unsupported availability status", async () => {
    const res = await authed("put", "/api/availability/2027-01", seed.adminToken)
      .send([{ employeeId: seed.employee1.employeeId, shiftIdentifier: "A", availabilityStatus: "sick" }]);
    expect(res.status).toBe(400);
  });

  it("accepts on_leave status", async () => {
    const res = await authed("put", "/api/availability/2027-01", seed.adminToken)
      .send([{ employeeId: seed.employee1.employeeId, shiftIdentifier: "A", availabilityStatus: "on_leave" }]);
    expect(res.status).toBe(200);
    expect(res.body[0].availabilityStatus).toBe("on_leave");
  });

  it("accepts partial status", async () => {
    const res = await authed("put", "/api/availability/2027-01", seed.adminToken)
      .send([{ employeeId: seed.employee1.employeeId, shiftIdentifier: "B", availabilityStatus: "partial" }]);
    expect(res.status).toBe(200);
    expect(res.body[0].availabilityStatus).toBe("partial");
  });

  it("rejects a viewer from writing", async () => {
    const res = await authed("put", "/api/availability/2027-01", seed.viewerToken)
      .send([{ employeeId: seed.employee1.employeeId, shiftIdentifier: "A", availabilityStatus: "available" }]);
    expect(res.status).toBe(403);
  });

  it("rejects unauthenticated PUT requests", async () => {
    const res = await request(app).put("/api/availability/2027-01")
      .send([{ employeeId: seed.employee1.employeeId, shiftIdentifier: "A", availabilityStatus: "available" }]);
    expect(res.status).toBe(401);
  });

  it("response matches the EmployeeAvailability shared type", async () => {
    const res = await authed("put", "/api/availability/2027-01", seed.adminToken)
      .send([{ employeeId: seed.employee1.employeeId, shiftIdentifier: "A", availabilityStatus: "available" }]);
    expect(Object.keys(res.body[0]).sort()).toEqual(
      ["availabilityId", "availabilityStatus", "employeeId", "planningPeriod", "shiftIdentifier"].sort(),
    );
  });

  it("saved data persists and is returned by subsequent GET", async () => {
    await authed("put", "/api/availability/2027-03", seed.adminToken)
      .send([{ employeeId: seed.employee1.employeeId, shiftIdentifier: "B", availabilityStatus: "partial" }]);
    const res = await authed("get", "/api/availability/2027-03", seed.adminToken);
    expect(res.body).toHaveLength(1);
    expect(res.body[0].availabilityStatus).toBe("partial");
  });
});

// ================================================================
// Process Eligibility
// ================================================================

describe("GET /api/eligibility", () => {
  it("returns an empty array when no eligibility records exist", async () => {
    const res = await authed("get", "/api/eligibility", seed.adminToken);
    expect(res.status).toBe(200);
    expect(res.body).toEqual([]);
  });

  it("returns existing eligibility records", async () => {
    await testPrisma.employeeProcessEligibility.create({
      data: { employeeId: seed.employee1.employeeId, processId: seed.process1.processId, eligibilityType: "certification", status: "certified" },
    });
    const res = await authed("get", "/api/eligibility", seed.adminToken);
    expect(res.status).toBe(200);
    expect(res.body).toHaveLength(1);
    expect(res.body[0]).toMatchObject({
      employeeId: seed.employee1.employeeId,
      processId: seed.process1.processId,
      eligibilityType: "certification",
      status: "certified",
    });
  });

  it("allows a viewer to read", async () => {
    const res = await authed("get", "/api/eligibility", seed.viewerToken);
    expect(res.status).toBe(200);
  });

  it("rejects unauthenticated requests", async () => {
    const res = await request(app).get("/api/eligibility");
    expect(res.status).toBe(401);
  });

  it("rejects a user without settings.view", async () => {
    const res = await authed("get", "/api/eligibility", seed.noPermsToken);
    expect(res.status).toBe(403);
  });
});

describe("PUT /api/eligibility/:employeeId/:processId", () => {
  const validBody = { eligibilityType: "certification", status: "certified" };

  it("creates a new eligibility record", async () => {
    const url = `/api/eligibility/${seed.employee1.employeeId}/${seed.process1.processId}`;
    const res = await authed("put", url, seed.adminToken).send(validBody);
    expect(res.status).toBe(200);
    expect(res.body).toMatchObject({
      employeeId: seed.employee1.employeeId,
      processId: seed.process1.processId,
      eligibilityType: "certification",
      status: "certified",
    });
    expect(res.body.eligibilityId).toBeTypeOf("number");
  });

  it("updates an existing eligibility record", async () => {
    await testPrisma.employeeProcessEligibility.create({
      data: { employeeId: seed.employee1.employeeId, processId: seed.process1.processId, eligibilityType: "certification", status: "not_certified" },
    });
    const url = `/api/eligibility/${seed.employee1.employeeId}/${seed.process1.processId}`;
    const res = await authed("put", url, seed.adminToken).send(validBody);
    expect(res.status).toBe(200);
    expect(res.body.status).toBe("certified");
  });

  it("does not create duplicates on repeated PUT", async () => {
    const url = `/api/eligibility/${seed.employee1.employeeId}/${seed.process1.processId}`;
    await authed("put", url, seed.adminToken).send(validBody);
    await authed("put", url, seed.adminToken).send({ ...validBody, status: "pending" });
    const rows = await testPrisma.employeeProcessEligibility.findMany({
      where: { employeeId: seed.employee1.employeeId, processId: seed.process1.processId },
    });
    expect(rows).toHaveLength(1);
    expect(rows[0].status).toBe("pending");
  });

  it("rejects a non-existent employee", async () => {
    const res = await authed("put", `/api/eligibility/99999/${seed.process1.processId}`, seed.adminToken)
      .send(validBody);
    expect(res.status).toBe(400);
    expect(res.body.error).toMatch(/99999.*not found/i);
  });

  it("rejects a non-existent process", async () => {
    const res = await authed("put", `/api/eligibility/${seed.employee1.employeeId}/99999`, seed.adminToken)
      .send(validBody);
    expect(res.status).toBe(400);
    expect(res.body.error).toMatch(/99999.*not found/i);
  });

  it("rejects an inactive employee with 409", async () => {
    const res = await authed("put", `/api/eligibility/${seed.inactiveEmployee.employeeId}/${seed.process1.processId}`, seed.adminToken)
      .send(validBody);
    expect(res.status).toBe(409);
  });

  it("rejects an inactive process with 409", async () => {
    const res = await authed("put", `/api/eligibility/${seed.employee1.employeeId}/${seed.inactiveProcess.processId}`, seed.adminToken)
      .send(validBody);
    expect(res.status).toBe(409);
  });

  it("rejects empty eligibilityType", async () => {
    const url = `/api/eligibility/${seed.employee1.employeeId}/${seed.process1.processId}`;
    const res = await authed("put", url, seed.adminToken).send({ eligibilityType: "", status: "certified" });
    expect(res.status).toBe(400);
  });

  it("rejects empty status", async () => {
    const url = `/api/eligibility/${seed.employee1.employeeId}/${seed.process1.processId}`;
    const res = await authed("put", url, seed.adminToken).send({ eligibilityType: "certification", status: "" });
    expect(res.status).toBe(400);
  });

  it("rejects invalid eligibility type", async () => {
    const url = `/api/eligibility/${seed.employee1.employeeId}/${seed.process1.processId}`;
    const res = await authed("put", url, seed.adminToken).send({ eligibilityType: "safety_certification", status: "eligible" });
    expect(res.status).toBe(400);
  });

  it("rejects mismatched status for certification type", async () => {
    const url = `/api/eligibility/${seed.employee1.employeeId}/${seed.process1.processId}`;
    const res = await authed("put", url, seed.adminToken).send({ eligibilityType: "certification", status: "active" });
    expect(res.status).toBe(400);
  });

  it("rejects mismatched status for process_restriction type", async () => {
    const url = `/api/eligibility/${seed.employee1.employeeId}/${seed.process1.processId}`;
    const res = await authed("put", url, seed.adminToken).send({ eligibilityType: "process_restriction", status: "certified" });
    expect(res.status).toBe(400);
  });

  it("accepts process_restriction with active status", async () => {
    const url = `/api/eligibility/${seed.employee1.employeeId}/${seed.process1.processId}`;
    const res = await authed("put", url, seed.adminToken).send({ eligibilityType: "process_restriction", status: "active" });
    expect(res.status).toBe(200);
    expect(res.body.eligibilityType).toBe("process_restriction");
    expect(res.body.status).toBe("active");
  });

  it("accepts certification with pending status", async () => {
    const url = `/api/eligibility/${seed.employee1.employeeId}/${seed.process1.processId}`;
    const res = await authed("put", url, seed.adminToken).send({ eligibilityType: "certification", status: "pending" });
    expect(res.status).toBe(200);
    expect(res.body.status).toBe("pending");
  });

  it("rejects a viewer from writing", async () => {
    const url = `/api/eligibility/${seed.employee1.employeeId}/${seed.process1.processId}`;
    const res = await authed("put", url, seed.viewerToken).send(validBody);
    expect(res.status).toBe(403);
  });

  it("rejects unauthenticated requests", async () => {
    const url = `/api/eligibility/${seed.employee1.employeeId}/${seed.process1.processId}`;
    const res = await request(app).put(url).send(validBody);
    expect(res.status).toBe(401);
  });

  it("response matches the EmployeeProcessEligibility shared type", async () => {
    const url = `/api/eligibility/${seed.employee1.employeeId}/${seed.process1.processId}`;
    const res = await authed("put", url, seed.adminToken).send(validBody);
    expect(Object.keys(res.body).sort()).toEqual(
      ["eligibilityId", "eligibilityType", "employeeId", "processId", "status"].sort(),
    );
  });

  it("saved data persists in GET", async () => {
    const url = `/api/eligibility/${seed.employee1.employeeId}/${seed.process1.processId}`;
    await authed("put", url, seed.adminToken).send(validBody);
    const res = await authed("get", "/api/eligibility", seed.adminToken);
    expect(res.body).toHaveLength(1);
    expect(res.body[0].status).toBe("certified");
  });
});
