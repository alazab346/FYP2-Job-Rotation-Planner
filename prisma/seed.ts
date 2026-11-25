import { PrismaClient } from "@prisma/client";
import bcrypt from "bcrypt";
import dotenv from "dotenv";
import { createReadStream, existsSync } from "fs";
import { createInterface } from "readline";
import { resolve } from "path";

dotenv.config({ path: resolve(import.meta.dirname, "..", ".env") });

const prisma = new PrismaClient();
const SEED_DIR = resolve(import.meta.dirname, "..", "datasets", "seed");
const SALT_ROUNDS = 10;

async function readCsv<T extends Record<string, string>>(
  filename: string,
): Promise<T[]> {
  const filepath = resolve(SEED_DIR, filename);
  const lines: string[] = [];
  const rl = createInterface({
    input: createReadStream(filepath, "utf-8"),
    crlfDelay: Infinity,
  });
  for await (const line of rl) lines.push(line);

  const headers = lines[0].split(",");
  return lines.slice(1).filter(Boolean).map((line) => {
    const values = line.split(",");
    const row: Record<string, string> = {};
    headers.forEach((h, i) => (row[h] = values[i] ?? ""));
    return row as T;
  });
}

function intOrNull(val: string): number | null {
  return val === "" ? null : parseInt(val, 10);
}

async function seedRoles() {
  const rows = await readCsv("role.csv");
  await prisma.role.createMany({
    data: rows.map((r) => ({
      roleId: parseInt(r.roleId, 10),
      roleName: r.roleName,
    })),
    skipDuplicates: true,
  });
  console.log(`  role: ${rows.length} rows`);
}

async function seedAppUsers() {
  const rows = await readCsv("app_user.csv");
  const seedPassword = process.env.SEED_PASSWORD;
  if (!seedPassword) {
    throw new Error(
      "SEED_PASSWORD environment variable is required for seeding test accounts",
    );
  }
  const hash = await bcrypt.hash(seedPassword, SALT_ROUNDS);

  await prisma.appUser.createMany({
    data: rows.map((r) => ({
      userId: parseInt(r.userId, 10),
      roleId: parseInt(r.roleId, 10),
      loginIdentifier: r.loginIdentifier,
      passwordHash: hash,
      accountStatus: r.accountStatus,
    })),
    skipDuplicates: true,
  });
  console.log(`  app_user: ${rows.length} rows (password hashed from SEED_PASSWORD)`);
}

async function seedDepartments() {
  const rows = await readCsv("department.csv");
  await prisma.department.createMany({
    data: rows.map((r) => ({
      departmentId: parseInt(r.departmentId, 10),
      name: r.name,
    })),
    skipDuplicates: true,
  });
  console.log(`  department: ${rows.length} rows`);
}

async function seedEmployees() {
  const rows = await readCsv("employee.csv");
  await prisma.employee.createMany({
    data: rows.map((r) => ({
      employeeId: parseInt(r.employeeId, 10),
      userId: intOrNull(r.userId),
      departmentId: parseInt(r.departmentId, 10),
      name: r.name,
    })),
    skipDuplicates: true,
  });
  console.log(`  employee: ${rows.length} rows`);
}

async function seedProcesses() {
  const rows = await readCsv("process.csv");
  await prisma.process.createMany({
    data: rows.map((r) => ({
      processId: parseInt(r.processId, 10),
      departmentId: parseInt(r.departmentId, 10),
      name: r.name,
      minQualifiedOperators: parseInt(r.minQualifiedOperators, 10),
      criticalityRating: parseInt(r.criticalityRating, 10),
    })),
    skipDuplicates: true,
  });
  console.log(`  process: ${rows.length} rows`);
}

async function seedWorkstations() {
  const rows = await readCsv("workstation.csv");
  await prisma.workstation.createMany({
    data: rows.map((r) => ({
      workstationId: parseInt(r.workstationId, 10),
      processId: parseInt(r.processId, 10),
      name: r.name,
    })),
    skipDuplicates: true,
  });
  console.log(`  workstation: ${rows.length} rows`);
}

async function seedCompetencies() {
  const rows = await readCsv("competency.csv");
  await prisma.competency.createMany({
    data: rows.map((r) => ({
      competencyId: parseInt(r.competencyId, 10),
      employeeId: parseInt(r.employeeId, 10),
      processId: parseInt(r.processId, 10),
      currentLevel: parseInt(r.currentLevel, 10),
      targetLevel: parseInt(r.targetLevel, 10),
    })),
    skipDuplicates: true,
  });
  console.log(`  competency: ${rows.length} rows`);
}

async function seedCompetencyAssessments() {
  const rows = await readCsv("competency_assessment.csv");
  await prisma.competencyAssessment.createMany({
    data: rows.map((r) => ({
      assessmentId: parseInt(r.assessmentId, 10),
      competencyId: parseInt(r.competencyId, 10),
      assessedByUserId: parseInt(r.assessedByUserId, 10),
      executionRecordId: intOrNull(r.executionRecordId),
      assessedLevel: parseInt(r.assessedLevel, 10),
      assessedDate: new Date(r.assessedDate),
    })),
    skipDuplicates: true,
  });
  console.log(`  competency_assessment: ${rows.length} rows`);
}

async function seedEligibilities() {
  const rows = await readCsv("employee_process_eligibility.csv");
  await prisma.employeeProcessEligibility.createMany({
    data: rows.map((r) => ({
      eligibilityId: parseInt(r.eligibilityId, 10),
      employeeId: parseInt(r.employeeId, 10),
      processId: parseInt(r.processId, 10),
      eligibilityType: r.eligibilityType,
      status: r.status,
    })),
    skipDuplicates: true,
  });
  console.log(`  employee_process_eligibility: ${rows.length} rows`);
}

async function seedAvailabilities() {
  const rows = await readCsv("employee_availability.csv");
  await prisma.employeeAvailability.createMany({
    data: rows.map((r) => ({
      availabilityId: parseInt(r.availabilityId, 10),
      employeeId: parseInt(r.employeeId, 10),
      planningPeriod: r.planningPeriod,
      shiftIdentifier: r.shiftIdentifier,
      availabilityStatus: r.availabilityStatus,
    })),
    skipDuplicates: true,
  });
  console.log(`  employee_availability: ${rows.length} rows`);
}

async function seedOperationalNeeds() {
  const rows = await readCsv("operational_need.csv");
  await prisma.operationalNeed.createMany({
    data: rows.map((r) => ({
      operationalNeedId: parseInt(r.operationalNeedId, 10),
      processId: parseInt(r.processId, 10),
      needLevel: parseInt(r.needLevel, 10),
      planningPeriod: r.planningPeriod,
    })),
    skipDuplicates: true,
  });
  console.log(`  operational_need: ${rows.length} rows`);
}

async function seedConstraintRules() {
  const rows = await readCsv("constraint_rule.csv");
  await prisma.constraintRule.createMany({
    data: rows.map((r) => ({
      constraintId: parseInt(r.constraintId, 10),
      constraintType: r.constraintType,
      description: r.description,
      parameterValue: r.parameterValue === "" ? null : r.parameterValue,
      isActive: r.isActive === "true",
    })),
    skipDuplicates: true,
  });
  console.log(`  constraint_rule: ${rows.length} rows`);
}

async function advanceSequences() {
  const sequences: Array<{ table: string; column: string; seqSuffix?: string }> = [
    { table: "role", column: "role_id" },
    { table: "app_user", column: "user_id" },
    { table: "department", column: "department_id" },
    { table: "employee", column: "employee_id" },
    { table: "process", column: "process_id" },
    { table: "workstation", column: "workstation_id" },
    { table: "competency", column: "competency_id" },
    { table: "competency_assessment", column: "assessment_id" },
    { table: "employee_process_eligibility", column: "eligibility_id" },
    { table: "employee_availability", column: "availability_id" },
    { table: "operational_need", column: "operational_need_id" },
    { table: "constraint_rule", column: "constraint_id" },
  ];

  for (const { table, column } of sequences) {
    await prisma.$executeRawUnsafe(
      `SELECT setval(pg_get_serial_sequence('${table}', '${column}'), COALESCE((SELECT MAX(${column}) FROM ${table}), 0))`,
    );
  }
  console.log("  sequences advanced past seeded max IDs");
}

async function main() {
  // The seed creates synthetic test accounts (test-administrator, test-supervisor, test-employee). Never create them in production.
  if (process.env.NODE_ENV === "production") throw new Error("The synthetic seed must not be run with NODE_ENV=production.");
  if (!existsSync(resolve(SEED_DIR, "role.csv"))) {
    throw new Error(
      "datasets/seed/ has no CSV files. They are not published in the repository " +
        "(dataset licence review pending, decision D-24). See the 'Database seeding' section of README.md.",
    );
  }
  console.log("Seeding database from datasets/seed/ CSVs...\n");

  await seedRoles();
  await seedAppUsers();
  await seedDepartments();
  await seedEmployees();
  await seedProcesses();
  await seedWorkstations();
  await seedCompetencies();
  await seedCompetencyAssessments();
  await seedEligibilities();
  await seedAvailabilities();
  await seedOperationalNeeds();
  await seedConstraintRules();

  await advanceSequences();

  console.log("\nSeed complete.");
}

main()
  .catch((e) => {
    console.error("Seed failed:", e);
    process.exit(1);
  })
  .finally(async () => {
    await prisma.$disconnect();
  });
