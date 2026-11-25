// Development-only extras on top of the synthetic dataset seed (prisma/seed.ts).
// Run after `pnpm db:seed` (or `pnpm db:reset`): `pnpm db:seed:dev`.
//
// Adds, idempotently:
//  1. A test Employee login `test-employee`, linked to employee 1 ("Operator 01"),
//     so the Employee self-service pages (FR-11 to FR-17) can be demonstrated.
//     Password: SEED_PASSWORD from .env (hashed with bcrypt, never stored in plain text).
//  2. A default scoring configuration (weights 0.35 / 0.30 / 0.20 / 0.15, min-max),
//     only if none exists. These weights are unconfirmed placeholders (O-02) that the
//     Administrator can change on the Scoring page.
// The dataset CSVs in datasets/seed/ are not changed (D-24).
import { PrismaClient } from "@prisma/client";
import bcrypt from "bcrypt";
import dotenv from "dotenv";
import { resolve } from "path";

dotenv.config({ path: resolve(import.meta.dirname, "..", ".env"), quiet: true });

const prisma = new PrismaClient();

const DEV_EMPLOYEE_LOGIN = "test-employee";
const DEV_EMPLOYEE_ID = 1;

async function seedEmployeeLogin() {
  const seedPassword = process.env.SEED_PASSWORD;
  if (!seedPassword || seedPassword.includes("<")) {
    throw new Error("SEED_PASSWORD must be set in .env before running the dev seed.");
  }

  const role = await prisma.role.findFirst({ where: { roleName: "Employee" } });
  const employee = await prisma.employee.findUnique({ where: { employeeId: DEV_EMPLOYEE_ID } });
  if (!role || !employee) throw new Error("Run `pnpm db:seed` first: the Employee role or employee 1 is missing.");

  const passwordHash = await bcrypt.hash(seedPassword, 10);
  const user = await prisma.appUser.upsert({
    where: { loginIdentifier: DEV_EMPLOYEE_LOGIN },
    update: { passwordHash, accountStatus: "active", roleId: role.roleId },
    create: { loginIdentifier: DEV_EMPLOYEE_LOGIN, passwordHash, accountStatus: "active", roleId: role.roleId },
  });

  if (employee.userId !== null && employee.userId !== user.userId) {
    throw new Error(`Employee ${DEV_EMPLOYEE_ID} is already linked to another account.`);
  }
  await prisma.employee.update({ where: { employeeId: DEV_EMPLOYEE_ID }, data: { userId: user.userId } });
  console.log(`  app_user: ${DEV_EMPLOYEE_LOGIN} (user ${user.userId}) linked to employee ${DEV_EMPLOYEE_ID} "${employee.name}"`);
}

async function seedScoringConfiguration() {
  if ((await prisma.scoringConfiguration.count()) > 0) {
    console.log("  scoring_configuration: already present, unchanged");
    return;
  }
  const config = await prisma.scoringConfiguration.create({
    data: {
      weightGap: 0.35,
      weightBackupRisk: 0.3,
      weightCriticality: 0.2,
      weightNeed: 0.15,
      normalizationMethod: "min_max",
      effectiveDate: new Date("2027-01-01"),
    },
  });
  console.log(`  scoring_configuration: default placeholder weights (config ${config.configId})`);
}

async function main() {
  // The seed creates synthetic test accounts (test-administrator, test-supervisor, test-employee). Never create them in production.
  if (process.env.NODE_ENV === "production") throw new Error("The synthetic seed must not be run with NODE_ENV=production.");
  console.log("Adding development extras...\n");
  await seedEmployeeLogin();
  await seedScoringConfiguration();
  console.log("\nDev seed complete.");
}

main()
  .catch((e) => {
    console.error(e instanceof Error ? e.message : e);
    process.exitCode = 1;
  })
  .finally(() => prisma.$disconnect());
