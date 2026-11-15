// Competency matrix and assessments (FR-13, FR-14, FR-16, FR-18 to FR-22).
//
// Rules (AGENTS.md rules 7 and 15):
//  - levels are 0-4;
//  - the current level changes ONLY through a recorded assessment, and the
//    newest assessment (by date, then id) decides it;
//  - an assessment and the current-level update are one transaction, with the
//    competency row locked so two simultaneous assessments cannot race.
//
// Built for large workforces: lists can be filtered by department, process or
// employee; the assessment history is paged; heavy lookups are single queries
// (no per-row queries), backed by the indexes in migration 0004 (D-33).
import { Router, type Request } from "express";
import { z } from "zod";
import { HttpError } from "../lib/http-error.js";
import { prisma } from "../lib/prisma.js";
import { fromIsoDate, toIsoDate, todayIso } from "../lib/dates.js";
import { hasPermission, requireAuth, requirePermission } from "../middleware/auth.js";

export const competencyRouter = Router();

const level = z.number().int().min(0, "Level must be 0–4.").max(4, "Level must be 0–4.");
const optionalId = z.coerce.number().int().positive().optional();

// ---------------------------------------------------------------- helpers

/** Display name of an assessor: their employee name, else a name derived from the login ID. */
function assessorName(user: { loginIdentifier: string; employee: { name: string } | null }) {
  if (user.employee) return user.employee.name;
  return user.loginIdentifier
    .split(/[-_.]+/)
    .filter(Boolean)
    .map((p) => p[0].toUpperCase() + p.slice(1))
    .join(" ");
}

/**
 * competency.view sees everyone; otherwise self.view sees only the user's own
 * employee id (FR-17); anyone else is refused.
 */
function scopedEmployeeId(req: Request, requested: number | undefined): number | undefined {
  const user = req.user!;
  if (hasPermission(user, "competency.view")) return requested;
  if (!hasPermission(user, "self.view")) throw new HttpError(403, "You do not have permission to do this.");
  if (user.employeeId === null) throw new HttpError(403, "Your account is not linked to an employee record.");
  return user.employeeId;
}

async function activeEmployeeAndProcess(employeeId: number, processId: number) {
  const [employee, process] = await Promise.all([
    prisma.employee.findUnique({ where: { employeeId }, select: { isActive: true } }),
    prisma.process.findUnique({ where: { processId }, select: { isActive: true } }),
  ]);
  if (!employee || !process) throw new HttpError(404, "Employee or process not found.");
  if (!employee.isActive || !process.isActive) throw new HttpError(409, "Employee or process is inactive.");
}

// ---------------------------------------------------------------- competency matrix (FR-18, FR-20)

const competencyQuery = z.object({ departmentId: optionalId, processId: optionalId, employeeId: optionalId });

/** GET /api/competencies?departmentId=&processId=&employeeId= */
competencyRouter.get("/competencies", requireAuth, async (req, res) => {
  const q = competencyQuery.parse(req.query);
  const employeeId = scopedEmployeeId(req, q.employeeId);
  const rows = await prisma.competency.findMany({
    where: {
      employeeId,
      processId: q.processId,
      employee: q.departmentId ? { departmentId: q.departmentId } : undefined,
    },
    select: { competencyId: true, employeeId: true, processId: true, currentLevel: true, targetLevel: true },
    orderBy: [{ employeeId: "asc" }, { processId: "asc" }],
  });
  res.json(rows);
});

/** PUT /api/competencies/:employeeId/:processId/target (competency.set_target), FR-19 */
competencyRouter.put(
  "/competencies/:employeeId/:processId/target",
  requireAuth,
  requirePermission("competency.set_target"),
  async (req, res) => {
    const employeeId = z.coerce.number().int().positive().parse(req.params.employeeId);
    const processId = z.coerce.number().int().positive().parse(req.params.processId);
    const { targetLevel } = z.object({ targetLevel: level }).parse(req.body);
    await activeEmployeeAndProcess(employeeId, processId);
    const row = await prisma.competency.upsert({
      where: { employeeId_processId: { employeeId, processId } },
      update: { targetLevel },
      create: { employeeId, processId, currentLevel: 0, targetLevel },
      select: { competencyId: true, employeeId: true, processId: true, currentLevel: true, targetLevel: true },
    });
    res.json(row);
  },
);

// ---------------------------------------------------------------- assessments (FR-21, FR-22)

const assessmentQuery = z.object({
  employeeId: optionalId,
  processId: optionalId,
  limit: z.coerce.number().int().min(1).max(2000).default(500),
  offset: z.coerce.number().int().min(0).default(0),
});

/**
 * GET /api/assessments?employeeId=&processId=&limit=&offset= (newest first).
 * Paged because the history grows every month; the total is sent in X-Total-Count.
 */
competencyRouter.get("/assessments", requireAuth, async (req, res) => {
  const q = assessmentQuery.parse(req.query);
  const employeeId = scopedEmployeeId(req, q.employeeId);
  const where = { competency: { employeeId, processId: q.processId } };
  const [total, rows] = await Promise.all([
    prisma.competencyAssessment.count({ where }),
    prisma.competencyAssessment.findMany({
      where,
      orderBy: [{ assessedDate: "desc" }, { assessmentId: "desc" }],
      skip: q.offset,
      take: q.limit,
      include: { assessedBy: { select: { loginIdentifier: true, employee: { select: { name: true } } } } },
    }),
  ]);
  res.setHeader("X-Total-Count", String(total));
  res.json(
    rows.map((a) => ({
      assessmentId: a.assessmentId,
      competencyId: a.competencyId,
      assessedByUserId: a.assessedByUserId,
      executionRecordId: a.executionRecordId,
      assessedLevel: a.assessedLevel,
      assessedDate: toIsoDate(a.assessedDate),
      assessedByName: assessorName(a.assessedBy),
    })),
  );
});

const assessmentInput = z.object({
  employeeId: z.number().int().positive(),
  processId: z.number().int().positive(),
  assessedLevel: level,
  assessedDate: z.string().regex(/^\d{4}-\d{2}-\d{2}$/, "Enter a valid date."),
  executionRecordId: z.number().int().positive().nullable().optional(),
});

/** POST /api/assessments (competency.assess): records the assessment and updates the current level together. */
competencyRouter.post("/assessments", requireAuth, requirePermission("competency.assess"), async (req, res) => {
  const input = assessmentInput.parse(req.body);
  if (Number.isNaN(fromIsoDate(input.assessedDate).getTime())) throw new HttpError(400, "Enter a valid date.");
  if (input.assessedDate > todayIso()) throw new HttpError(400, "The assessment date cannot be in the future.");
  await activeEmployeeAndProcess(input.employeeId, input.processId);
  if (input.executionRecordId) {
    const exists = await prisma.executionRecord.findUnique({ where: { executionRecordId: input.executionRecordId } });
    if (!exists) throw new HttpError(400, "Execution record not found.");
  }

  const created = await prisma.$transaction(async (tx) => {
    const competency = await tx.competency.upsert({
      where: { employeeId_processId: { employeeId: input.employeeId, processId: input.processId } },
      update: {},
      create: { employeeId: input.employeeId, processId: input.processId, currentLevel: 0, targetLevel: 0 },
    });
    // Lock this competency row until the transaction ends.
    await tx.$queryRaw`SELECT competency_id FROM competency WHERE competency_id = ${competency.competencyId} FOR UPDATE`;

    const assessment = await tx.competencyAssessment.create({
      data: {
        competencyId: competency.competencyId,
        assessedByUserId: req.user!.userId,
        executionRecordId: input.executionRecordId ?? null,
        assessedLevel: input.assessedLevel,
        assessedDate: fromIsoDate(input.assessedDate),
      },
    });
    // The newest assessment decides the current level; a back-dated entry only adds history.
    const latest = await tx.competencyAssessment.findFirst({
      where: { competencyId: competency.competencyId },
      orderBy: [{ assessedDate: "desc" }, { assessmentId: "desc" }],
      select: { assessedLevel: true },
    });
    await tx.competency.update({
      where: { competencyId: competency.competencyId },
      data: { currentLevel: latest!.assessedLevel },
    });
    return assessment;
  });

  res.status(201).json({
    assessmentId: created.assessmentId,
    competencyId: created.competencyId,
    assessedByUserId: created.assessedByUserId,
    executionRecordId: created.executionRecordId,
    assessedLevel: created.assessedLevel,
    assessedDate: toIsoDate(created.assessedDate),
  });
});

// ---------------------------------------------------------------- employee self-service (FR-13, FR-14, FR-16)

function ownEmployeeId(req: Request): number {
  const id = req.user!.employeeId;
  if (id === null) throw new HttpError(404, "Your account is not linked to an employee record.");
  return id;
}

/** GET /api/me/competencies: own levels for active processes, by process name. */
competencyRouter.get("/me/competencies", requireAuth, requirePermission("self.view"), async (req, res) => {
  const rows = await prisma.competency.findMany({
    where: { employeeId: ownEmployeeId(req), process: { isActive: true } },
    include: { process: { select: { name: true, criticalityRating: true } } },
    orderBy: { process: { name: "asc" } },
  });
  res.json(
    rows.map((c) => ({
      competencyId: c.competencyId,
      processId: c.processId,
      processName: c.process.name,
      criticalityRating: c.process.criticalityRating,
      currentLevel: c.currentLevel,
      targetLevel: c.targetLevel,
    })),
  );
});

/** GET /api/me/assessments: own history, oldest first, with the level before each assessment. */
competencyRouter.get("/me/assessments", requireAuth, requirePermission("self.view"), async (req, res) => {
  const rows = await prisma.competencyAssessment.findMany({
    where: { competency: { employeeId: ownEmployeeId(req) } },
    orderBy: [{ assessedDate: "asc" }, { assessmentId: "asc" }],
    include: { competency: { select: { processId: true, process: { select: { name: true } } } } },
  });
  const last = new Map<number, number>();
  res.json(
    rows.map((a) => {
      const previousLevel = last.get(a.competencyId) ?? null;
      last.set(a.competencyId, a.assessedLevel);
      return {
        assessmentId: a.assessmentId,
        processId: a.competency.processId,
        processName: a.competency.process.name,
        assessedLevel: a.assessedLevel,
        previousLevel,
        assessedDate: toIsoDate(a.assessedDate),
        afterAction: a.executionRecordId !== null,
      };
    }),
  );
});
