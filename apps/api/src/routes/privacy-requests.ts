import { Router } from "express";
import { z } from "zod";
import { HttpError } from "../lib/http-error.js";
import { prisma } from "../lib/prisma.js";
import { requireAuth, requirePermission } from "../middleware/auth.js";

export const privacyRequestsRouter = Router();

const REQUEST_TYPES = ["deletion", "export", "access"] as const;

// eslint-disable-next-line @typescript-eslint/no-explicit-any
function toView(r: any) {
  return {
    requestId: r.requestId as number,
    requestType: r.requestType as string,
    status: r.status as string,
    reason: (r.reason as string | null) ?? null,
    reviewNote: (r.reviewNote as string | null) ?? null,
    reviewedAt: r.reviewedAt?.toISOString() ?? null,
    reviewedBy: r.reviewedBy ? { userId: r.reviewedBy.userId as number, name: (r.reviewedBy.fullName ?? r.reviewedBy.loginIdentifier) as string } : null,
    completedAt: r.completedAt?.toISOString() ?? null,
    createdAt: (r.createdAt as Date).toISOString(),
    updatedAt: (r.updatedAt as Date).toISOString(),
  };
}

// eslint-disable-next-line @typescript-eslint/no-explicit-any
function toAdminView(r: any) {
  return {
    ...toView(r),
    userId: r.userId as number,
    userName: ((r.user?.fullName ?? r.user?.loginIdentifier) as string) ?? "Unknown",
    userEmail: (r.user?.email as string | null) ?? null,
    userRole: (r.user?.role?.roleName as string) ?? "Unknown",
  };
}

const submitInput = z.object({
  requestType: z.enum(REQUEST_TYPES),
  reason: z.string().max(2000).optional(),
});

/** POST /api/privacy-requests — authenticated user submits a request. */
privacyRequestsRouter.post("/privacy-requests", requireAuth, async (req, res) => {
  const { requestType, reason } = submitInput.parse(req.body);
  const existing = await prisma.privacyRequest.findFirst({
    where: { userId: req.user!.userId, requestType, status: { in: ["pending", "approved"] } },
  });
  if (existing) throw new HttpError(409, `You already have a pending or approved ${requestType} request.`);
  const created = await prisma.privacyRequest.create({
    data: { userId: req.user!.userId, requestType, reason: reason ?? null },
    include: { reviewedBy: true },
  });
  res.status(201).json(toView(created));
});

/** GET /api/privacy-requests — authenticated user lists their own requests. */
privacyRequestsRouter.get("/privacy-requests", requireAuth, async (req, res) => {
  const rows = await prisma.privacyRequest.findMany({
    where: { userId: req.user!.userId },
    include: { reviewedBy: true },
    orderBy: { createdAt: "desc" },
  });
  res.json(rows.map(toView));
});

/** GET /api/admin/privacy-requests — administrator lists all requests. */
privacyRequestsRouter.get(
  "/admin/privacy-requests",
  requireAuth,
  requirePermission("privacy.manage"),
  async (_req, res) => {
    const rows = await prisma.privacyRequest.findMany({
      include: { reviewedBy: true, user: { include: { role: true } } },
      orderBy: { createdAt: "desc" },
    });
    res.json(rows.map(toAdminView));
  },
);

const reviewInput = z.object({
  status: z.enum(["approved", "rejected", "completed"]),
  reviewNote: z.string().max(2000).optional(),
}).refine(
  (d) => d.status !== "completed" || (d.reviewNote && d.reviewNote.trim().length > 0),
  { message: "A review note describing the action taken is required when completing a request.", path: ["reviewNote"] },
);

/** PATCH /api/admin/privacy-requests/:id — administrator reviews a request. */
privacyRequestsRouter.patch(
  "/admin/privacy-requests/:id",
  requireAuth,
  requirePermission("privacy.manage"),
  async (req, res) => {
    const requestId = Number(req.params.id);
    if (!Number.isInteger(requestId) || requestId <= 0) throw new HttpError(400, "Invalid request ID.");
    const { status, reviewNote } = reviewInput.parse(req.body);

    const existing = await prisma.privacyRequest.findUnique({ where: { requestId } });
    if (!existing) throw new HttpError(404, "Privacy request not found.");
    if (existing.status === "completed" || existing.status === "rejected") {
      throw new HttpError(409, `This request is already ${existing.status}.`);
    }
    if (status === "completed" && existing.status !== "approved") {
      throw new HttpError(409, "Only an approved request can be marked as completed.");
    }

    const now = new Date();
    const updated = await prisma.privacyRequest.update({
      where: { requestId },
      data: {
        status,
        reviewNote: reviewNote ?? null,
        reviewedById: req.user!.userId,
        reviewedAt: now,
        ...(status === "completed" ? { completedAt: now } : {}),
      },
      include: { reviewedBy: true, user: { include: { role: true } } },
    });
    res.json(toAdminView(updated));
  },
);
