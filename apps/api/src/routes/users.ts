// User accounts and roles (FR-1 to FR-4).
// users.view: list. users.manage: create, change role/linked employee, activate/deactivate (D-34).
// Public: employee self-registration onto an EXISTING employee record (FR-4).
// Passwords are bcrypt-hashed and never returned.
import { Router } from "express";
import bcrypt from "bcrypt";
import { z } from "zod";
import type { Prisma } from "@prisma/client";
import { accountView, assertEmailFree, newPasswordData, SALT_ROUNDS } from "../lib/accounts.js";
import { selfRegistrationAllowed } from "../config.js";
import { sessionStore } from "../lib/session-store.js";
import { HttpError } from "../lib/http-error.js";
import { prisma } from "../lib/prisma.js";
import { idParam, passwordField, profileFields, statusSchema } from "../lib/validation.js";
import { requireAuth, requirePermission } from "../middleware/auth.js";
import { rateLimit } from "../middleware/rate-limit.js";

export const usersRouter = Router();
const canView = [requireAuth, requirePermission("users.view")];
const adminOnly = [requireAuth, requirePermission("users.manage")];

const user = accountView;

const loginIdentifierField = z
  .string()
  .trim()
  .toLowerCase()
  .regex(/^[a-z0-9._-]{3,30}$/, "Login ID must be 3–30 characters: a–z, 0–9, dot, dash or underscore.");
const employeeLink = z.number().int().positive().nullable();

async function roleIdFor(name: "Administrator" | "Supervisor" | "Employee") {
  const role = await prisma.role.findFirst({ where: { roleName: name } });
  if (!role) throw new Error(`Role ${name} is missing from the database.`);
  return role.roleId;
}

async function assertLoginFree(loginIdentifier: string) {
  if (await prisma.appUser.findUnique({ where: { loginIdentifier } }))
    throw new HttpError(409, "This login ID is already taken.");
}

/** The employee record exists, is active and is not linked to a different account. */
async function assertLinkable(employeeId: number, userId: number | null) {
  const e = await prisma.employee.findUnique({ where: { employeeId } });
  if (!e) throw new HttpError(400, "Employee record not found.");
  if (!e.isActive) throw new HttpError(409, "That employee record is inactive.");
  if (e.userId !== null && e.userId !== userId) throw new HttpError(409, "That employee already has an account.");
}

/** Makes `employeeId` (or nothing) the only employee record linked to `userId`. */
async function linkEmployee(tx: Prisma.TransactionClient, userId: number, employeeId: number | null) {
  await tx.employee.updateMany({ where: { userId, NOT: { employeeId: employeeId ?? -1 } }, data: { userId: null } });
  if (employeeId !== null) await tx.employee.update({ where: { employeeId }, data: { userId } });
}

const activeAdminCount = async (adminRoleId: number) =>
  prisma.appUser.count({ where: { roleId: adminRoleId, accountStatus: "active" } });

// ---------------------------------------------------------------- roles

usersRouter.get("/roles", requireAuth, async (_req, res) => {
  res.json(await prisma.role.findMany({ orderBy: { roleId: "asc" } }));
});

// ---------------------------------------------------------------- accounts (Administrator)

usersRouter.get("/users", ...canView, async (_req, res) => {
  const rows = await prisma.appUser.findMany({ orderBy: { userId: "asc" } });
  res.json(rows.map(user));
});

const createInput = z.object({
  loginIdentifier: loginIdentifierField,
  roleId: z.number().int().positive(),
  employeeId: employeeLink,
  password: passwordField,
  ...profileFields,
});

usersRouter.post("/users", ...adminOnly, async (req, res) => {
  const input = createInput.parse(req.body);
  if (!(await prisma.role.findUnique({ where: { roleId: input.roleId } }))) throw new HttpError(400, "Role not found.");
  if (input.roleId === (await roleIdFor("Employee")) && input.employeeId === null)
    throw new HttpError(400, "An Employee account must be linked to an employee record.");
  await assertLoginFree(input.loginIdentifier);
  await assertEmailFree(input.email);
  if (input.employeeId !== null) await assertLinkable(input.employeeId, null);

  const passwordHash = await bcrypt.hash(input.password, SALT_ROUNDS);
  const created = await prisma.$transaction(async (tx) => {
    const u = await tx.appUser.create({
      data: {
        loginIdentifier: input.loginIdentifier,
        roleId: input.roleId,
        passwordHash,
        accountStatus: "active",
        fullName: input.fullName,
        email: input.email,
        phone: input.phone,
        // The Administrator chose this password, so the user must replace it (D-35).
        mustChangePassword: true,
        passwordChangedAt: new Date(),
      },
    });
    await linkEmployee(tx, u.userId, input.employeeId);
    return u;
  });
  res.status(201).json(user(created));
});

const updateInput = z.object({ roleId: z.number().int().positive(), employeeId: employeeLink, ...profileFields });

usersRouter.patch("/users/:id", ...adminOnly, async (req, res) => {
  const id = idParam(req.params.id);
  const input = updateInput.parse(req.body);
  const existing = await prisma.appUser.findUnique({ where: { userId: id } });
  if (!existing) throw new HttpError(404, "Account not found.");
  if (!(await prisma.role.findUnique({ where: { roleId: input.roleId } }))) throw new HttpError(400, "Role not found.");
  if (input.roleId === (await roleIdFor("Employee")) && input.employeeId === null)
    throw new HttpError(400, "An Employee account must be linked to an employee record.");
  if (input.employeeId !== null) await assertLinkable(input.employeeId, id);
  await assertEmailFree(input.email, id);

  const adminRoleId = await roleIdFor("Administrator");
  if (existing.roleId === adminRoleId && input.roleId !== adminRoleId) {
    if (id === req.user!.userId) throw new HttpError(409, "You cannot remove your own Administrator role.");
    if (existing.accountStatus === "active" && (await activeAdminCount(adminRoleId)) <= 1)
      throw new HttpError(409, "At least one active Administrator is required.");
  }

  const updated = await prisma.$transaction(async (tx) => {
    const u = await tx.appUser.update({
      where: { userId: id },
      data: { roleId: input.roleId, fullName: input.fullName, email: input.email, phone: input.phone },
    });
    await linkEmployee(tx, id, input.employeeId);
    return u;
  });
  res.json(user(updated));
});

usersRouter.patch("/users/:id/status", ...adminOnly, async (req, res) => {
  const id = idParam(req.params.id);
  const { isActive } = statusSchema.parse(req.body);
  const existing = await prisma.appUser.findUnique({ where: { userId: id } });
  if (!existing) throw new HttpError(404, "Account not found.");
  if (!isActive) {
    if (id === req.user!.userId) throw new HttpError(409, "You cannot deactivate your own account.");
    const adminRoleId = await roleIdFor("Administrator");
    if (existing.roleId === adminRoleId && (await activeAdminCount(adminRoleId)) <= 1)
      throw new HttpError(409, "At least one active Administrator is required.");
  }
  const updated = await prisma.appUser.update({
    where: { userId: id },
    // Deactivating also ends every open session of the account.
    data: { accountStatus: isActive ? "active" : "inactive", ...(isActive ? {} : { sessionVersion: { increment: 1 } }) },
  });
  if (!isActive) await sessionStore.revokeAll(id);
  res.json(user(updated));
});

const resetInput = z.object({ newPassword: passwordField });

/**
 * POST /api/users/:id/password (users.manage): sets a temporary password.
 * The user must choose a new one at the next sign-in, and is signed out everywhere now.
 */
usersRouter.post("/users/:id/password", ...adminOnly, async (req, res) => {
  const id = idParam(req.params.id);
  const { newPassword } = resetInput.parse(req.body);
  if (id === req.user!.userId) throw new HttpError(409, "Use My account to change your own password.");
  const existing = await prisma.appUser.findUnique({ where: { userId: id } });
  if (!existing) throw new HttpError(404, "Account not found.");
  const updated = await prisma.appUser.update({ where: { userId: id }, data: await newPasswordData(newPassword, true) });
  await sessionStore.revokeAll(id);
  res.json(user(updated));
});

// ---------------------------------------------------------------- self-registration (FR-4, public)

const registrationInput = z.object({
  employeeId: z.number().int().positive(),
  fullName: z.string().trim().min(1).max(100),
  loginIdentifier: loginIdentifierField,
  password: passwordField,
  email: profileFields.email.optional(),
});

usersRouter.post("/auth/register", rateLimit({ max: 10, windowMs: 15 * 60_000 }), async (req, res) => {
  // Phase 4A policy: accounts are created by an Administrator. Public registration exists only when explicitly enabled
  // (ALLOW_SELF_REGISTRATION=true); otherwise the route behaves as if it did not exist, before reading the body.
  if (!selfRegistrationAllowed()) throw new HttpError(404, "Not found.");
  const input = registrationInput.parse(req.body);
  const employee = await prisma.employee.findUnique({ where: { employeeId: input.employeeId } });
  // Same message for "not found" and "name mismatch", so the form cannot be used to probe records.
  if (!employee || employee.name.trim().toLowerCase() !== input.fullName.toLowerCase())
    throw new HttpError(400, "No employee record matches that employee number and name. Check with your administrator.");
  await assertLinkable(employee.employeeId, null);
  await assertLoginFree(input.loginIdentifier);
  await assertEmailFree(input.email);

  const [roleId, passwordHash] = await Promise.all([roleIdFor("Employee"), bcrypt.hash(input.password, SALT_ROUNDS)]);
  await prisma.$transaction(async (tx) => {
    const u = await tx.appUser.create({
      data: {
        loginIdentifier: input.loginIdentifier,
        roleId,
        passwordHash,
        accountStatus: "active",
        fullName: employee.name,
        email: input.email ?? null,
        passwordChangedAt: new Date(),
      },
    });
    await linkEmployee(tx, u.userId, employee.employeeId);
  });
  res.status(201).json({ loginIdentifier: input.loginIdentifier });
});

// ---------------------------------------------------------------- permanent deletion (D-36)

/**
 * What deleting this account would affect. An account that recorded
 * assessments or decided recommendations can't be deleted: that history must
 * keep its author (NFR-4), so it can only be deactivated.
 */
async function deletionImpact(id: number) {
  const [assessments, decisions, plans, executionEvents, employee] = await Promise.all([
    prisma.competencyAssessment.count({ where: { assessedByUserId: id } }),
    prisma.supervisorDecision.count({ where: { decidedByUserId: id } }),
    prisma.monthlyPlan.count({ where: { OR: [{ generatedByUserId: id }, { finalizedByUserId: id }] } }),
    prisma.executionEvent.count({ where: { recordedByUserId: id } }),
    prisma.employee.findUnique({ where: { userId: id }, select: { employeeId: true, name: true } }),
  ]);
  // Saved plans the account generated or finalised, and execution changes it recorded, count as plan decisions:
  // they must keep their author too. (Every execution record write also writes an execution event.)
  const planDecisions = decisions + plans + executionEvents;
  return { assessments, decisions: planDecisions, linkedEmployee: employee, canDelete: assessments === 0 && planDecisions === 0 };
}

async function assertDeletable(id: number, actingUserId: number) {
  const existing = await prisma.appUser.findUnique({ where: { userId: id } });
  if (!existing) throw new HttpError(404, "Account not found.");
  if (id === actingUserId) throw new HttpError(409, "You cannot delete your own account.");
  const adminRoleId = await roleIdFor("Administrator");
  if (existing.roleId === adminRoleId && existing.accountStatus === "active" && (await activeAdminCount(adminRoleId)) <= 1)
    throw new HttpError(409, "At least one active Administrator is required.");
  return existing;
}

/** GET /api/users/:id/deletion-check (users.manage): shown in the confirmation dialog before deleting. */
usersRouter.get("/users/:id/deletion-check", ...adminOnly, async (req, res) => {
  const id = idParam(req.params.id);
  await assertDeletable(id, req.user!.userId);
  res.json(await deletionImpact(id));
});

/**
 * DELETE /api/users/:id (users.manage): permanently removes an account that has
 * no recorded history. Its employee record stays and is simply unlinked.
 */
usersRouter.delete("/users/:id", ...adminOnly, async (req, res) => {
  const id = idParam(req.params.id);
  await assertDeletable(id, req.user!.userId);
  const impact = await deletionImpact(id);
  if (!impact.canDelete)
    throw new HttpError(
      409,
      `This account recorded ${impact.assessments} assessment(s) and ${impact.decisions} plan decision(s). ` +
        "Deleting it would remove who did that work, so deactivate it instead.",
    );
  await prisma.appUser.delete({ where: { userId: id } }); // employee.user_id is set to NULL by the database
  res.status(204).end();
});
