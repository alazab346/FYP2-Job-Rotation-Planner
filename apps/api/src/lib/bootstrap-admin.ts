// First-Administrator bootstrap for a new (staging or production) database. Public registration stays disabled and
// no default account or password exists: an operator runs this once, after `prisma migrate deploy`, and chooses the
// password. It refuses to run when any active Administrator already exists, so it cannot be used to take over a live
// system. It creates the three roles when the database has none (a fresh database has only the schema), lets the API
// write its default permission grants, and marks the new account "must change password".
import bcrypt from "bcrypt";
import { z } from "zod";
import { SALT_ROUNDS } from "./accounts.js";
import { isValidEmail } from "./email-policy.js";
import { HttpError } from "./http-error.js";
import { ensurePermissions } from "./permissions.js";
import { prisma } from "./prisma.js";
import { passwordField } from "./validation.js";

const ROLES = ["Administrator", "Supervisor", "Employee"] as const;

export const bootstrapInput = z.object({
  loginIdentifier: z
    .string()
    .trim()
    .toLowerCase()
    .regex(/^[a-z0-9._-]{3,30}$/, "Login ID must be 3–30 characters: a–z, 0–9, dot, dash or underscore."),
  password: passwordField,
  fullName: z.string().trim().min(1).max(100).optional(),
  email: z.string().trim().toLowerCase().max(255).refine(isValidEmail, "Enter a valid email address.").optional(),
});
export type BootstrapInput = z.infer<typeof bootstrapInput>;

export async function bootstrapAdministrator(raw: unknown): Promise<{ userId: number; loginIdentifier: string; rolesCreated: number }> {
  const input = bootstrapInput.parse(raw);

  const passwordHash = await bcrypt.hash(input.password, SALT_ROUNDS);
  let rolesCreated = 0;
  // One transaction, serialised by an advisory lock: roles, permission grants and the account are created together or
  // not at all, and two concurrent runs cannot both create roles or Administrators.
  const user = await prisma.$transaction(async (tx) => {
    await tx.$queryRaw`SELECT 1 FROM (SELECT pg_advisory_xact_lock(hashtext('jrp:bootstrap-admin'))) AS locked`;
    const existing = await tx.role.findMany({ where: { roleName: { in: [...ROLES] } }, select: { roleName: true } });
    const missing = ROLES.filter((r) => !existing.some((e) => e.roleName === r));
    if (missing.length) await tx.role.createMany({ data: missing.map((roleName) => ({ roleName })) });
    rolesCreated = missing.length;
    await ensurePermissions(tx);
    const admins = await tx.appUser.count({ where: { accountStatus: "active", role: { roleName: "Administrator" } } });
    if (admins > 0) throw new HttpError(409, "An active Administrator already exists. Create further accounts in the app (Users).");
    if (await tx.appUser.findUnique({ where: { loginIdentifier: input.loginIdentifier } })) throw new HttpError(409, "That login ID is already used.");
    const role = await tx.role.findFirstOrThrow({ where: { roleName: "Administrator" } });
    return tx.appUser.create({
      data: {
        roleId: role.roleId,
        loginIdentifier: input.loginIdentifier,
        passwordHash,
        accountStatus: "active",
        fullName: input.fullName ?? null,
        email: input.email ?? null,
        mustChangePassword: true,
        passwordChangedAt: new Date(),
      },
    });
  });
  return { userId: user.userId, loginIdentifier: user.loginIdentifier, rolesCreated };
}
