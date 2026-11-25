// Employee self-service (FR-11 to FR-21) and the planning settings every signed-in page may show. Every /me route
// is scoped to the signed-in user's own linked employee record; no employee id is taken from the request.
import { Router, type Request } from "express";
import { z } from "zod";
import { assertEmailFree } from "../lib/accounts.js";
import { HttpError } from "../lib/http-error.js";
import { prisma } from "../lib/prisma.js";
import { isDemonstrationMode } from "../lib/business-date.js";
import { toIsoDate, todayIso } from "../lib/dates.js";
import { profileFields } from "../lib/validation.js";
import { requireAuth, requirePermission } from "../middleware/auth.js";
import { resolveRules } from "../services/planning-rules.js";
import type { ActionType, ExecutionRecordStatus, MyActionView, MyProfileView, PlanningSettingsView } from "../services/monthly-plan-types.js";

export const selfServiceRouter = Router();

function ownEmployeeId(req: Request): number {
  const id = req.user!.employeeId;
  if (id === null) throw new HttpError(404, "Your account is not linked to an employee record.");
  return id;
}

/**
 * GET /api/me/actions (self.view): the employee's own accepted actions of FINALISED plans only (provisional X-10),
 * with execution status and reassessed level. Pending, rejected or not-yet-finalised items are not shown.
 */
selfServiceRouter.get("/me/actions", requireAuth, requirePermission("self.view"), async (req, res) => {
  const employeeId = ownEmployeeId(req);
  const items = await prisma.monthlyPlanItem.findMany({
    where: { status: { in: ["approved", "modified"] }, monthlyPlan: { status: "finalized" }, candidateAction: { employeeId } },
    include: {
      monthlyPlan: { select: { planningPeriod: true } },
      candidateAction: { select: { currentLevel: true, targetLevel: true, process: { select: { name: true } } } },
      effectiveTrainer: { select: { name: true } },
      executionRecord: { select: { executionStatus: true, scheduledDate: true, startedDate: true, completedAt: true, assessments: { select: { assessedLevel: true } } } },
    },
    orderBy: [{ monthlyPlan: { planningPeriod: "desc" } }, { selectionOrder: "asc" }],
  });
  const view: MyActionView[] = items.map((i) => {
    const r = i.executionRecord;
    const when = r?.completedAt ?? r?.startedDate ?? r?.scheduledDate ?? null;
    return {
      planItemId: i.planItemId,
      period: i.monthlyPlan.planningPeriod,
      processName: i.candidateAction.process.name,
      actionType: i.effectiveActionType as ActionType,
      outcome: i.status as "approved" | "modified",
      trainerName: i.effectiveTrainer?.name ?? null,
      levelAtPlan: i.candidateAction.currentLevel ?? 0,
      targetLevel: i.candidateAction.targetLevel ?? 0,
      executionStatus: (r?.executionStatus as ExecutionRecordStatus | undefined) ?? null,
      executionDate: when ? toIsoDate(when) : null,
      reassessedLevel: r?.assessments[0]?.assessedLevel ?? null,
    };
  });
  res.json(view);
});

async function profileView(userId: number, employeeId: number): Promise<MyProfileView> {
  const employee = await prisma.employee.findUniqueOrThrow({
    where: { employeeId },
    select: { employeeId: true, name: true, department: { select: { name: true } }, user: { select: { userId: true, loginIdentifier: true, email: true, phone: true } } },
  });
  // The contact details are the employee's own account email and phone (D-35); the schema has no other contact fields.
  if (employee.user?.userId !== userId) throw new HttpError(403, "You do not have permission to do this.");
  return {
    employeeId: employee.employeeId,
    name: employee.name,
    departmentName: employee.department.name,
    loginIdentifier: employee.user.loginIdentifier,
    contactPhone: employee.user.phone ?? "",
    contactEmail: employee.user.email ?? "",
  };
}

/** GET /api/me/profile (self.view): own employee record and account contact details. */
selfServiceRouter.get("/me/profile", requireAuth, requirePermission("self.view"), async (req, res) => {
  res.json(await profileView(req.user!.userId, ownEmployeeId(req)));
});

const contactInput = z.object({ contactPhone: profileFields.phone, contactEmail: profileFields.email }).strict();

/** PATCH /api/me/profile (self.view): own contact phone and email (stored on the own account). */
selfServiceRouter.patch("/me/profile", requireAuth, requirePermission("self.view"), async (req, res) => {
  const employeeId = ownEmployeeId(req);
  const input = contactInput.parse(req.body);
  await assertEmailFree(input.contactEmail, req.user!.userId);
  await prisma.appUser.update({ where: { userId: req.user!.userId }, data: { phone: input.contactPhone, email: input.contactEmail } });
  res.json(await profileView(req.user!.userId, employeeId));
});

/**
 * GET /api/planning-settings (any signed-in user): the qualified-backup level shown on competency pages and the
 * business date the app validates dates against. The business date is today's server date unless a local
 * demonstration reference date is configured (docs/decisions.md X-15); only that date and a flag are exposed.
 */
selfServiceRouter.get("/planning-settings", requireAuth, async (_req, res) => {
  const rows = await prisma.constraintRule.findMany({ select: { constraintId: true, constraintType: true, parameterValue: true, isActive: true } });
  const view: PlanningSettingsView = {
    qualifiedBackupLevel: resolveRules(rows).rules.qualifiedThreshold,
    businessDate: todayIso(),
    demonstrationMode: isDemonstrationMode(),
  };
  res.json(view);
});
