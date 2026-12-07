// Integration tests for privacy-request endpoints (compliance).
// Runs only against planner_test (test-setup.ts refuses any other database).
import { afterAll, beforeAll, beforeEach, describe, expect, it } from "vitest";
import request from "supertest";
import { createApp } from "../app.js";
import { cleanTestData, issueTestToken, setupTestDatabase, testPrisma } from "../test-setup.js";
import { ensurePermissions } from "../lib/permissions.js";

const app = createApp();
const tokens: Record<string, string> = {};
const userIds: Record<string, number> = {};

beforeAll(async () => {
  await setupTestDatabase();
});

beforeEach(async () => {
  await cleanTestData();
  await testPrisma.role.createMany({
    data: [
      { roleName: "Administrator" },
      { roleName: "Supervisor" },
      { roleName: "Employee" },
    ],
  });
  await ensurePermissions();

  for (const [role, login] of [
    ["Administrator", "priv-admin"],
    ["Supervisor", "priv-supervisor"],
    ["Employee", "priv-employee"],
  ] as const) {
    const r = await testPrisma.role.findFirstOrThrow({ where: { roleName: role } });
    const u = await testPrisma.appUser.create({
      data: { roleId: r.roleId, loginIdentifier: login, passwordHash: "x", accountStatus: "active" },
    });
    tokens[role] = await issueTestToken(u.userId, u.sessionVersion);
    userIds[role] = u.userId;
  }
});

afterAll(async () => {
  await testPrisma.$disconnect();
});

const as = (role: string) => ({
  get: (url: string) => request(app).get(url).set("Cookie", `jrp_session=${tokens[role]}`),
  post: (url: string, body: object = {}) =>
    request(app).post(url).set("Cookie", `jrp_session=${tokens[role]}`).send(body),
  patch: (url: string, body: object = {}) =>
    request(app).patch(url).set("Cookie", `jrp_session=${tokens[role]}`).send(body),
});

describe("POST /api/privacy-requests — submission", () => {
  it("allows an authenticated Employee to submit a deletion request", async () => {
    const res = await as("Employee").post("/api/privacy-requests", { requestType: "deletion" });
    expect(res.status).toBe(201);
    expect(res.body).toMatchObject({
      requestType: "deletion",
      status: "pending",
      reason: null,
    });
    expect(res.body.requestId).toBeGreaterThan(0);
    expect(res.body.createdAt).toBeTruthy();
  });

  it("allows a Supervisor to submit an export request with a reason", async () => {
    const res = await as("Supervisor").post("/api/privacy-requests", {
      requestType: "export",
      reason: "I need a copy of my data for personal records.",
    });
    expect(res.status).toBe(201);
    expect(res.body.requestType).toBe("export");
    expect(res.body.reason).toBe("I need a copy of my data for personal records.");
  });

  it("allows an Administrator to submit an access request", async () => {
    const res = await as("Administrator").post("/api/privacy-requests", { requestType: "access" });
    expect(res.status).toBe(201);
    expect(res.body.requestType).toBe("access");
  });

  it("rejects unauthenticated requests", async () => {
    const res = await request(app).post("/api/privacy-requests").send({ requestType: "deletion" });
    expect(res.status).toBe(401);
  });

  it("rejects invalid request types", async () => {
    const res = await as("Employee").post("/api/privacy-requests", { requestType: "invalid" });
    expect(res.status).toBe(400);
  });

  it("rejects missing request type", async () => {
    const res = await as("Employee").post("/api/privacy-requests", {});
    expect(res.status).toBe(400);
  });

  it("rejects a reason longer than 2000 characters", async () => {
    const res = await as("Employee").post("/api/privacy-requests", {
      requestType: "deletion",
      reason: "x".repeat(2001),
    });
    expect(res.status).toBe(400);
  });

  it("prevents duplicate pending requests of the same type", async () => {
    const first = await as("Employee").post("/api/privacy-requests", { requestType: "deletion" });
    expect(first.status).toBe(201);
    const second = await as("Employee").post("/api/privacy-requests", { requestType: "deletion" });
    expect(second.status).toBe(409);
    expect(second.body.error).toContain("pending or approved");
  });

  it("allows different request types from the same user", async () => {
    expect((await as("Employee").post("/api/privacy-requests", { requestType: "deletion" })).status).toBe(201);
    expect((await as("Employee").post("/api/privacy-requests", { requestType: "export" })).status).toBe(201);
    expect((await as("Employee").post("/api/privacy-requests", { requestType: "access" })).status).toBe(201);
  });
});

describe("GET /api/privacy-requests — user-specific access", () => {
  it("returns only the requesting user's own requests", async () => {
    await as("Employee").post("/api/privacy-requests", { requestType: "deletion" });
    await as("Supervisor").post("/api/privacy-requests", { requestType: "export" });

    const empRes = await as("Employee").get("/api/privacy-requests");
    expect(empRes.status).toBe(200);
    expect(empRes.body).toHaveLength(1);
    expect(empRes.body[0].requestType).toBe("deletion");

    const supRes = await as("Supervisor").get("/api/privacy-requests");
    expect(supRes.status).toBe(200);
    expect(supRes.body).toHaveLength(1);
    expect(supRes.body[0].requestType).toBe("export");
  });

  it("returns an empty array when the user has no requests", async () => {
    const res = await as("Employee").get("/api/privacy-requests");
    expect(res.status).toBe(200);
    expect(res.body).toEqual([]);
  });

  it("rejects unauthenticated access", async () => {
    expect((await request(app).get("/api/privacy-requests")).status).toBe(401);
  });

  it("does not expose sensitive fields in user view", async () => {
    await as("Employee").post("/api/privacy-requests", { requestType: "deletion" });
    const res = await as("Employee").get("/api/privacy-requests");
    const r = res.body[0];
    expect(r).not.toHaveProperty("userId");
    expect(r).not.toHaveProperty("userName");
    expect(r).not.toHaveProperty("userEmail");
    expect(r).not.toHaveProperty("userRole");
  });
});

describe("GET /api/admin/privacy-requests — Administrator authorization", () => {
  it("allows Administrator with privacy.manage to list all requests", async () => {
    await as("Employee").post("/api/privacy-requests", { requestType: "deletion" });
    await as("Supervisor").post("/api/privacy-requests", { requestType: "export" });

    const res = await as("Administrator").get("/api/admin/privacy-requests");
    expect(res.status).toBe(200);
    expect(res.body).toHaveLength(2);
    expect(res.body[0]).toHaveProperty("userId");
    expect(res.body[0]).toHaveProperty("userName");
    expect(res.body[0]).toHaveProperty("userRole");
  });

  it("denies Supervisor access to admin endpoint", async () => {
    expect((await as("Supervisor").get("/api/admin/privacy-requests")).status).toBe(403);
  });

  it("denies Employee access to admin endpoint", async () => {
    expect((await as("Employee").get("/api/admin/privacy-requests")).status).toBe(403);
  });

  it("denies unauthenticated access to admin endpoint", async () => {
    expect((await request(app).get("/api/admin/privacy-requests")).status).toBe(401);
  });
});

describe("PATCH /api/admin/privacy-requests/:id — review permissions", () => {
  let requestId: number;

  beforeEach(async () => {
    const res = await as("Employee").post("/api/privacy-requests", { requestType: "deletion", reason: "GDPR" });
    requestId = res.body.requestId;
  });

  it("allows Administrator to approve a pending request", async () => {
    const res = await as("Administrator").patch(`/api/admin/privacy-requests/${requestId}`, {
      status: "approved",
      reviewNote: "Approved per GDPR compliance.",
    });
    expect(res.status).toBe(200);
    expect(res.body.status).toBe("approved");
    expect(res.body.reviewNote).toBe("Approved per GDPR compliance.");
    expect(res.body.reviewedAt).toBeTruthy();
    expect(res.body.reviewedBy).toMatchObject({ userId: userIds.Administrator });
  });

  it("allows Administrator to reject a pending request", async () => {
    const res = await as("Administrator").patch(`/api/admin/privacy-requests/${requestId}`, {
      status: "rejected",
      reviewNote: "Retained for audit purposes.",
    });
    expect(res.status).toBe(200);
    expect(res.body.status).toBe("rejected");
  });

  it("allows Administrator to mark an approved request as completed", async () => {
    await as("Administrator").patch(`/api/admin/privacy-requests/${requestId}`, { status: "approved" });
    const res = await as("Administrator").patch(`/api/admin/privacy-requests/${requestId}`, {
      status: "completed",
      reviewNote: "Data anonymized.",
    });
    expect(res.status).toBe(200);
    expect(res.body.status).toBe("completed");
    expect(res.body.completedAt).toBeTruthy();
  });

  it("prevents re-review of a completed request", async () => {
    await as("Administrator").patch(`/api/admin/privacy-requests/${requestId}`, { status: "approved" });
    await as("Administrator").patch(`/api/admin/privacy-requests/${requestId}`, {
      status: "completed",
      reviewNote: "Data removed from active tables.",
    });
    const res = await as("Administrator").patch(`/api/admin/privacy-requests/${requestId}`, { status: "approved" });
    expect(res.status).toBe(409);
  });

  it("requires a review note when marking a request as completed", async () => {
    await as("Administrator").patch(`/api/admin/privacy-requests/${requestId}`, { status: "approved" });
    const noNote = await as("Administrator").patch(`/api/admin/privacy-requests/${requestId}`, {
      status: "completed",
    });
    expect(noNote.status).toBe(400);
    const emptyNote = await as("Administrator").patch(`/api/admin/privacy-requests/${requestId}`, {
      status: "completed",
      reviewNote: "   ",
    });
    expect(emptyNote.status).toBe(400);
  });

  it("prevents completing a pending request directly (must approve first)", async () => {
    const res = await as("Administrator").patch(`/api/admin/privacy-requests/${requestId}`, {
      status: "completed",
      reviewNote: "Skipping approval.",
    });
    expect(res.status).toBe(409);
    expect(res.body.error).toContain("approved");
  });

  it("prevents re-review of a rejected request", async () => {
    await as("Administrator").patch(`/api/admin/privacy-requests/${requestId}`, { status: "rejected" });
    const res = await as("Administrator").patch(`/api/admin/privacy-requests/${requestId}`, { status: "approved" });
    expect(res.status).toBe(409);
  });

  it("allows a new request after a previous one was rejected", async () => {
    await as("Administrator").patch(`/api/admin/privacy-requests/${requestId}`, { status: "rejected" });
    const res = await as("Employee").post("/api/privacy-requests", { requestType: "deletion" });
    expect(res.status).toBe(201);
  });

  it("denies Supervisor from reviewing requests", async () => {
    expect(
      (await as("Supervisor").patch(`/api/admin/privacy-requests/${requestId}`, { status: "approved" })).status,
    ).toBe(403);
  });

  it("denies Employee from reviewing requests", async () => {
    expect(
      (await as("Employee").patch(`/api/admin/privacy-requests/${requestId}`, { status: "approved" })).status,
    ).toBe(403);
  });

  it("returns 404 for non-existent request", async () => {
    expect(
      (await as("Administrator").patch("/api/admin/privacy-requests/999999", { status: "approved" })).status,
    ).toBe(404);
  });

  it("returns 400 for invalid request ID", async () => {
    expect(
      (await as("Administrator").patch("/api/admin/privacy-requests/abc", { status: "approved" })).status,
    ).toBe(400);
  });

  it("returns 400 for invalid status", async () => {
    expect(
      (await as("Administrator").patch(`/api/admin/privacy-requests/${requestId}`, { status: "pending" })).status,
    ).toBe(400);
  });

  it("records the reviewer identity in the audit trail", async () => {
    await as("Administrator").patch(`/api/admin/privacy-requests/${requestId}`, {
      status: "approved",
      reviewNote: "Verified identity and processing.",
    });
    const row = await testPrisma.privacyRequest.findUniqueOrThrow({ where: { requestId } });
    expect(row.reviewedById).toBe(userIds.Administrator);
    expect(row.reviewedAt).toBeTruthy();
    expect(row.reviewNote).toBe("Verified identity and processing.");
  });
});

describe("data deletion safety — business records and auditability", () => {
  it("deletion request uses RESTRICT foreign key — user record cannot be deleted while requests exist", async () => {
    await as("Employee").post("/api/privacy-requests", { requestType: "deletion" });
    await expect(
      testPrisma.appUser.delete({ where: { userId: userIds.Employee } }),
    ).rejects.toThrow();
  });

  it("reviewer link uses RESTRICT — reviewer account cannot be deleted after reviewing", async () => {
    const res = await as("Employee").post("/api/privacy-requests", { requestType: "deletion" });
    await as("Administrator").patch(`/api/admin/privacy-requests/${res.body.requestId}`, { status: "approved" });
    await expect(
      testPrisma.appUser.delete({ where: { userId: userIds.Administrator } }),
    ).rejects.toThrow();
  });

  it("completed request preserves full audit chain", async () => {
    const sub = await as("Employee").post("/api/privacy-requests", { requestType: "deletion", reason: "GDPR request" });
    await as("Administrator").patch(`/api/admin/privacy-requests/${sub.body.requestId}`, {
      status: "approved",
      reviewNote: "Identity verified.",
    });
    await as("Administrator").patch(`/api/admin/privacy-requests/${sub.body.requestId}`, {
      status: "completed",
      reviewNote: "Data anonymized per policy.",
    });

    const row = await testPrisma.privacyRequest.findUniqueOrThrow({ where: { requestId: sub.body.requestId } });
    expect(row.userId).toBe(userIds.Employee);
    expect(row.reviewedById).toBe(userIds.Administrator);
    expect(row.status).toBe("completed");
    expect(row.completedAt).toBeTruthy();
    expect(row.reason).toBe("GDPR request");
    expect(row.reviewNote).toBe("Data anonymized per policy.");
  });
});
