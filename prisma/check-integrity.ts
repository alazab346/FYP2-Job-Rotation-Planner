import { PrismaClient } from "@prisma/client";
import dotenv from "dotenv";
import { resolve } from "path";

dotenv.config({ path: resolve(import.meta.dirname, "..", ".env") });

const prisma = new PrismaClient();

let passed = 0;
let failed = 0;

function check(name: string, ok: boolean, detail?: string) {
  if (ok) {
    console.log(`  [PASS] ${name}${detail ? ` — ${detail}` : ""}`);
    passed++;
  } else {
    console.log(`  [FAIL] ${name}${detail ? ` — ${detail}` : ""}`);
    failed++;
  }
}

async function main() {
  console.log("=== Database Integrity Check ===\n");

  // 1. Row counts
  console.log("--- Row counts ---");
  // prisma/seed-dev.ts may add one development login (test-employee); it is
  // counted separately so the dataset checks stay exact.
  const devEmployeeLogin = (await prisma.appUser.count({ where: { loginIdentifier: "test-employee" } })) > 0 ? 1 : 0;
  if (devEmployeeLogin) console.log("  (dev seed detected: test-employee login is included in app_user)");
  const counts: Record<string, { actual: number; expected: number }> = {
    role: { actual: await prisma.role.count(), expected: 3 },
    app_user: { actual: await prisma.appUser.count(), expected: 2 + devEmployeeLogin },
    department: { actual: await prisma.department.count(), expected: 1 },
    employee: { actual: await prisma.employee.count(), expected: 19 },
    process: { actual: await prisma.process.count(), expected: 10 },
    workstation: { actual: await prisma.workstation.count(), expected: 10 },
    competency: { actual: await prisma.competency.count(), expected: 190 },
    competency_assessment: {
      actual: await prisma.competencyAssessment.count(),
      expected: 190,
    },
    employee_process_eligibility: {
      actual: await prisma.employeeProcessEligibility.count(),
      expected: 44,
    },
    employee_availability: {
      actual: await prisma.employeeAvailability.count(),
      expected: 114,
    },
    operational_need: {
      actual: await prisma.operationalNeed.count(),
      expected: 60,
    },
    constraint_rule: {
      actual: await prisma.constraintRule.count(),
      expected: 11,
    },
  };

  for (const [table, { actual, expected }] of Object.entries(counts)) {
    check(`${table} count`, actual === expected, `${actual} (expected ${expected})`);
  }

  // 2. Foreign key integrity (DB-enforced — verify no orphans via raw SQL)
  console.log("\n--- Foreign key integrity ---");

  const orphanEmp: Array<{ cnt: bigint }> = await prisma.$queryRaw`
    SELECT COUNT(*) as cnt FROM employee e
    LEFT JOIN department d ON e.department_id = d.department_id
    WHERE d.department_id IS NULL`;
  check(
    "employee -> department FK",
    orphanEmp[0].cnt === 0n,
    `${orphanEmp[0].cnt} orphans`,
  );

  const orphanComp: Array<{ cnt: bigint }> = await prisma.$queryRaw`
    SELECT COUNT(*) as cnt FROM competency c
    LEFT JOIN employee e ON c.employee_id = e.employee_id
    LEFT JOIN process p ON c.process_id = p.process_id
    WHERE e.employee_id IS NULL OR p.process_id IS NULL`;
  check(
    "competency -> employee, process FK",
    orphanComp[0].cnt === 0n,
    `${orphanComp[0].cnt} orphans`,
  );

  // 3. Unique employee-process competencies
  console.log("\n--- Unique constraints ---");
  const epPairs: Array<{ cnt: bigint }> = await prisma.$queryRaw`
    SELECT COUNT(*) as cnt FROM (
      SELECT employee_id, process_id FROM competency
      GROUP BY employee_id, process_id HAVING COUNT(*) > 1
    ) dups`;
  check(
    "unique (employee_id, process_id) in competency",
    epPairs[0].cnt === 0n,
    `${epPairs[0].cnt} duplicate pairs`,
  );

  // 4. Baseline assessment references
  console.log("\n--- Baseline assessments ---");
  const assessmentMismatch: Array<{ cnt: bigint }> = await prisma.$queryRaw`
    SELECT COUNT(*) as cnt FROM competency_assessment ca
    JOIN competency c ON ca.competency_id = c.competency_id
    WHERE ca.assessed_level != c.current_level`;
  check(
    "assessment.assessed_level = competency.current_level",
    assessmentMismatch[0].cnt === 0n,
    `${assessmentMismatch[0].cnt} mismatches`,
  );

  const allAssessedBy2: Array<{ cnt: bigint }> = await prisma.$queryRaw`
    SELECT COUNT(*) as cnt FROM competency_assessment
    WHERE assessed_by_user_id != 2`;
  check(
    "all assessments by test supervisor (user 2)",
    allAssessedBy2[0].cnt === 0n,
    `${allAssessedBy2[0].cnt} exceptions`,
  );

  // 5. No duplicate seed records (idempotency check — count should be exact)
  console.log("\n--- Idempotency ---");
  const totalRows = Object.values(counts).reduce((s, c) => s + c.actual, 0);
  const expectedTotal = Object.values(counts).reduce(
    (s, c) => s + c.expected,
    0,
  );
  check(
    "total seed rows (no duplicates)",
    totalRows === expectedTotal,
    `${totalRows} (expected ${expectedTotal})`,
  );

  // 6. Sequence behavior
  console.log("\n--- Sequence values ---");
  const seqChecks: Array<{ table: string; col: string; expected: number }> = [
    { table: "role", col: "role_id", expected: 3 },
    { table: "app_user", col: "user_id", expected: 2 },
    { table: "department", col: "department_id", expected: 1 },
    { table: "employee", col: "employee_id", expected: 19 },
    { table: "process", col: "process_id", expected: 10 },
    { table: "workstation", col: "workstation_id", expected: 10 },
    { table: "competency", col: "competency_id", expected: 190 },
    { table: "competency_assessment", col: "assessment_id", expected: 190 },
    { table: "employee_process_eligibility", col: "eligibility_id", expected: 44 },
    { table: "employee_availability", col: "availability_id", expected: 114 },
    { table: "operational_need", col: "operational_need_id", expected: 60 },
    { table: "constraint_rule", col: "constraint_id", expected: 11 },
  ];

  for (const { table, col, expected } of seqChecks) {
    const seqName: Array<{ pg_get_serial_sequence: string }> =
      await prisma.$queryRawUnsafe(
        `SELECT pg_get_serial_sequence('${table}', '${col}')`,
      );
    if (seqName.length > 0 && seqName[0].pg_get_serial_sequence) {
      const result: Array<{ last_value: bigint }> =
        await prisma.$queryRawUnsafe(
          `SELECT last_value FROM ${seqName[0].pg_get_serial_sequence}`,
        );
      const seqVal = Number(result[0].last_value);
      check(
        `${table} sequence`,
        seqVal >= expected,
        `last_value=${seqVal} (max seeded=${expected})`,
      );
    }
  }

  // 7. Competency level invariant: 0 <= current <= target <= 4
  console.log("\n--- Competency level invariant ---");
  const levelViolations: Array<{ cnt: bigint }> = await prisma.$queryRaw`
    SELECT COUNT(*) as cnt FROM competency
    WHERE current_level < 0 OR target_level > 4 OR current_level > target_level`;
  check(
    "0 <= current <= target <= 4",
    levelViolations[0].cnt === 0n,
    `${levelViolations[0].cnt} violations`,
  );

  const zeroCurrentNonZeroTarget: Array<{ cnt: bigint }> = await prisma.$queryRaw`
    SELECT COUNT(*) as cnt FROM competency WHERE current_level = 0 AND target_level > 0`;
  check(
    "current=0 implies target=0 (D-12)",
    zeroCurrentNonZeroTarget[0].cnt === 0n,
    `${zeroCurrentNonZeroTarget[0].cnt} violations`,
  );

  // 8. Assessment dates all 2026-12-31
  console.log("\n--- Assessment consistency ---");
  const wrongDate: Array<{ cnt: bigint }> = await prisma.$queryRaw`
    SELECT COUNT(*) as cnt FROM competency_assessment
    WHERE assessed_date != '2026-12-31'::date`;
  check(
    "all assessments dated 2026-12-31 (baseline)",
    wrongDate[0].cnt === 0n,
    `${wrongDate[0].cnt} exceptions`,
  );

  const nullExecRecords: Array<{ cnt: bigint }> = await prisma.$queryRaw`
    SELECT COUNT(*) as cnt FROM competency_assessment
    WHERE execution_record_id IS NOT NULL`;
  check(
    "all baseline assessments have executionRecordId=NULL",
    nullExecRecords[0].cnt === 0n,
    `${nullExecRecords[0].cnt} non-null`,
  );

  // 9. Eligibility status values in allowed set
  console.log("\n--- Eligibility/availability vocabulary ---");
  const badEligType: Array<{ cnt: bigint }> = await prisma.$queryRaw`
    SELECT COUNT(*) as cnt FROM employee_process_eligibility
    WHERE eligibility_type NOT IN ('process_restriction', 'certification')`;
  check(
    "eligibilityType in {process_restriction, certification}",
    badEligType[0].cnt === 0n,
    `${badEligType[0].cnt} unexpected`,
  );

  const badCertStatus: Array<{ cnt: bigint }> = await prisma.$queryRaw`
    SELECT COUNT(*) as cnt FROM employee_process_eligibility
    WHERE eligibility_type = 'certification'
    AND status NOT IN ('certified', 'pending', 'not_certified')`;
  check(
    "certification status in {certified, pending, not_certified}",
    badCertStatus[0].cnt === 0n,
    `${badCertStatus[0].cnt} unexpected`,
  );

  const badAvailStatus: Array<{ cnt: bigint }> = await prisma.$queryRaw`
    SELECT COUNT(*) as cnt FROM employee_availability
    WHERE availability_status NOT IN ('available', 'partial', 'unavailable')`;
  check(
    "availabilityStatus in {available, partial, unavailable}",
    badAvailStatus[0].cnt === 0n,
    `${badAvailStatus[0].cnt} unexpected`,
  );

  const badShift: Array<{ cnt: bigint }> = await prisma.$queryRaw`
    SELECT COUNT(*) as cnt FROM employee_availability
    WHERE shift_identifier NOT IN ('A', 'B')`;
  check(
    "shiftIdentifier in {A, B}",
    badShift[0].cnt === 0n,
    `${badShift[0].cnt} unexpected`,
  );

  // Trainer capacity (mentor_capacity): exactly one record, positive whole number from 1 to 1000
  console.log("\n--- Trainer capacity rule ---");
  const capacityRules = await prisma.constraintRule.findMany({ where: { constraintType: "mentor_capacity" } });
  const capacityValue = Number(capacityRules[0]?.parameterValue);
  check(
    "mentor_capacity rule exists once with a whole number 1-1000",
    capacityRules.length === 1 && Number.isInteger(capacityValue) && capacityValue >= 1 && capacityValue <= 1000,
    `${capacityRules.length} record(s)`,
  );

  // 10. Additional FK checks
  console.log("\n--- Additional FK integrity ---");
  const orphanAppUser: Array<{ cnt: bigint }> = await prisma.$queryRaw`
    SELECT COUNT(*) as cnt FROM app_user a
    LEFT JOIN role r ON a.role_id = r.role_id
    WHERE r.role_id IS NULL`;
  check("app_user -> role FK", orphanAppUser[0].cnt === 0n, `${orphanAppUser[0].cnt} orphans`);

  const orphanAssessComp: Array<{ cnt: bigint }> = await prisma.$queryRaw`
    SELECT COUNT(*) as cnt FROM competency_assessment ca
    LEFT JOIN competency c ON ca.competency_id = c.competency_id
    WHERE c.competency_id IS NULL`;
  check("assessment -> competency FK", orphanAssessComp[0].cnt === 0n, `${orphanAssessComp[0].cnt} orphans`);

  const orphanAssessUser: Array<{ cnt: bigint }> = await prisma.$queryRaw`
    SELECT COUNT(*) as cnt FROM competency_assessment ca
    LEFT JOIN app_user a ON ca.assessed_by_user_id = a.user_id
    WHERE a.user_id IS NULL`;
  check("assessment -> app_user FK", orphanAssessUser[0].cnt === 0n, `${orphanAssessUser[0].cnt} orphans`);

  const orphanEligEmp: Array<{ cnt: bigint }> = await prisma.$queryRaw`
    SELECT COUNT(*) as cnt FROM employee_process_eligibility ep
    LEFT JOIN employee e ON ep.employee_id = e.employee_id
    WHERE e.employee_id IS NULL`;
  check("eligibility -> employee FK", orphanEligEmp[0].cnt === 0n, `${orphanEligEmp[0].cnt} orphans`);

  const orphanEligProc: Array<{ cnt: bigint }> = await prisma.$queryRaw`
    SELECT COUNT(*) as cnt FROM employee_process_eligibility ep
    LEFT JOIN process p ON ep.process_id = p.process_id
    WHERE p.process_id IS NULL`;
  check("eligibility -> process FK", orphanEligProc[0].cnt === 0n, `${orphanEligProc[0].cnt} orphans`);

  const orphanAvailEmp: Array<{ cnt: bigint }> = await prisma.$queryRaw`
    SELECT COUNT(*) as cnt FROM employee_availability ea
    LEFT JOIN employee e ON ea.employee_id = e.employee_id
    WHERE e.employee_id IS NULL`;
  check("availability -> employee FK", orphanAvailEmp[0].cnt === 0n, `${orphanAvailEmp[0].cnt} orphans`);

  const orphanNeedProc: Array<{ cnt: bigint }> = await prisma.$queryRaw`
    SELECT COUNT(*) as cnt FROM operational_need o
    LEFT JOIN process p ON o.process_id = p.process_id
    WHERE p.process_id IS NULL`;
  check("operational_need -> process FK", orphanNeedProc[0].cnt === 0n, `${orphanNeedProc[0].cnt} orphans`);

  const orphanWsProc: Array<{ cnt: bigint }> = await prisma.$queryRaw`
    SELECT COUNT(*) as cnt FROM workstation w
    LEFT JOIN process p ON w.process_id = p.process_id
    WHERE p.process_id IS NULL`;
  check("workstation -> process FK", orphanWsProc[0].cnt === 0n, `${orphanWsProc[0].cnt} orphans`);

  // 11. Migration consistency
  console.log("\n--- Migration consistency ---");
  const migrationRows: Array<{ migration_name: string; finished_at: Date | null }> =
    await prisma.$queryRaw`SELECT migration_name, finished_at FROM _prisma_migrations ORDER BY started_at`;
  check(
    "at least 2 applied migrations (0003+ are later schema changes)",
    migrationRows.length >= 2,
    `${migrationRows.length} migrations`,
  );
  if (migrationRows.length >= 1) {
    check(
      "migration 1 is 0001_init_erd_19_entities",
      migrationRows[0].migration_name === "0001_init_erd_19_entities",
      migrationRows[0].migration_name,
    );
    check(
      "migration 1 finished successfully",
      migrationRows[0].finished_at !== null,
    );
  }
  if (migrationRows.length >= 2) {
    check(
      "migration 2 is 0002_add_score_breakdown_and_decided_by",
      migrationRows[1].migration_name === "0002_add_score_breakdown_and_decided_by",
      migrationRows[1].migration_name,
    );
    check(
      "migration 2 finished successfully",
      migrationRows[1].finished_at !== null,
    );
  }

  // 12. Qualified coverage per process
  console.log("\n--- Qualified coverage ---");
  const THETA = 3;
  const certProcesses = new Set([5, 9]);

  const processes = await prisma.process.findMany({
    orderBy: { processId: "asc" },
  });

  const competencies = await prisma.competency.findMany();
  const eligibilities = await prisma.employeeProcessEligibility.findMany();

  const restrictions = new Set<string>();
  const certifications = new Map<string, string>();

  for (const el of eligibilities) {
    const key = `${el.employeeId}-${el.processId}`;
    if (el.eligibilityType === "process_restriction" && el.status === "active") {
      restrictions.add(key);
    } else if (el.eligibilityType === "certification") {
      certifications.set(key, el.status);
    }
  }

  const covBase: number[] = [];
  const expectedCovBase = [3, 2, 3, 3, 5, 2, 1, 5, 5, 4];
  const expectedMin = [2, 3, 3, 3, 4, 3, 3, 3, 4, 2];

  for (const proc of processes) {
    let count = 0;
    for (const comp of competencies) {
      if (comp.processId !== proc.processId) continue;
      if (comp.currentLevel < THETA) continue;
      const key = `${comp.employeeId}-${comp.processId}`;
      if (restrictions.has(key)) continue;
      if (certProcesses.has(proc.processId)) {
        const cert = certifications.get(key) ?? "not_certified";
        if (cert !== "certified") continue;
      }
      count++;
    }
    covBase.push(count);
  }

  const covMatch =
    covBase.length === expectedCovBase.length &&
    covBase.every((v, i) => v === expectedCovBase[i]);
  check(
    "CovBase P01-P10",
    covMatch,
    `[${covBase.join(", ")}] (expected [${expectedCovBase.join(", ")}])`,
  );

  // 8. Coverage distribution: 3 below / 2 at / 5 above
  let below = 0,
    at = 0,
    above = 0;
  for (let i = 0; i < processes.length; i++) {
    if (covBase[i] < expectedMin[i]) below++;
    else if (covBase[i] === expectedMin[i]) at++;
    else above++;
  }
  check(
    "coverage distribution 3/2/5",
    below === 3 && at === 2 && above === 5,
    `below=${below} at=${at} above=${above}`,
  );

  // Summary
  console.log(`\n${"=".repeat(50)}`);
  console.log(`TOTAL: ${passed + failed} checks, ${passed} PASS, ${failed} FAIL`);
  if (failed === 0) {
    console.log("All integrity checks passed.");
  } else {
    console.log(`${failed} check(s) failed.`);
    process.exit(1);
  }
}

main()
  .catch((e) => {
    console.error("Integrity check failed:", e);
    process.exit(1);
  })
  .finally(async () => {
    await prisma.$disconnect();
  });
