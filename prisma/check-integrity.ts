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
  // prisma/seed-dev.ts may add one development login (test-employee, user id 3); it is counted separately so the
  // dataset checks stay exact. Found by its fixed id, not its name, so an Administrator renaming the Login ID
  // (Edit user) does not break this check.
  const devEmployeeLogin = (await prisma.appUser.count({ where: { userId: 3 } })) > 0 ? 1 : 0;
  if (devEmployeeLogin) console.log("  (dev seed detected: the development employee login, user 3, is included in app_user)");
  const SEEDED_ASSESSMENTS = 190;
  const counts: Record<string, { actual: number; expected: number }> = {
    role: { actual: await prisma.role.count(), expected: 3 },
    app_user: { actual: await prisma.appUser.count(), expected: 2 + devEmployeeLogin },
    department: { actual: await prisma.department.count(), expected: 1 },
    employee: { actual: await prisma.employee.count(), expected: 19 },
    process: { actual: await prisma.process.count(), expected: 10 },
    workstation: { actual: await prisma.workstation.count(), expected: 10 },
    competency: { actual: await prisma.competency.count(), expected: 190 },
    competency_assessment: {
      // Seeded rows only (ids 1-190 from the seed CSV); assessments recorded later get higher ids (Phase 3).
      actual: await prisma.competencyAssessment.count({ where: { assessmentId: { lte: SEEDED_ASSESSMENTS } } }),
      expected: SEEDED_ASSESSMENTS,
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
  // ENGINEERING_RULES.md rule 15: the newest assessment (by date, then id) decides the current level.
  const assessmentMismatch: Array<{ cnt: bigint }> = await prisma.$queryRaw`
    SELECT COUNT(*) as cnt FROM competency c
    JOIN LATERAL (
      SELECT ca.assessed_level FROM competency_assessment ca
      WHERE ca.competency_id = c.competency_id
      ORDER BY ca.assessed_date DESC, ca.assessment_id DESC LIMIT 1
    ) newest ON true
    WHERE newest.assessed_level != c.current_level`;
  check(
    "competency.current_level = newest assessment level",
    assessmentMismatch[0].cnt === 0n,
    `${assessmentMismatch[0].cnt} mismatches`,
  );

  const allAssessedBy2: Array<{ cnt: bigint }> = await prisma.$queryRaw`
    SELECT COUNT(*) as cnt FROM competency_assessment
    WHERE assessed_by_user_id != 2 AND assessment_id <= ${SEEDED_ASSESSMENTS}`;
  check(
    "all seeded assessments by test supervisor (user 2)",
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
  // current <= target is a property of the seeded baseline; a later reassessment may exceed the target, so the
  // ordering is checked only for competencies whose newest assessment is still a seeded one.
  const levelViolations: Array<{ cnt: bigint }> = await prisma.$queryRaw`
    SELECT COUNT(*) as cnt FROM competency c
    WHERE c.current_level < 0 OR c.current_level > 4 OR c.target_level < 0 OR c.target_level > 4
       OR (c.current_level > c.target_level AND NOT EXISTS (
            SELECT 1 FROM competency_assessment ca WHERE ca.competency_id = c.competency_id AND ca.assessment_id > ${SEEDED_ASSESSMENTS}))`;
  check(
    "levels 0-4; current <= target where not reassessed",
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
    WHERE assessed_date != '2026-12-31'::date AND assessment_id <= ${SEEDED_ASSESSMENTS}`;
  check(
    "all seeded assessments dated 2026-12-31 (baseline)",
    wrongDate[0].cnt === 0n,
    `${wrongDate[0].cnt} exceptions`,
  );

  const nullExecRecords: Array<{ cnt: bigint }> = await prisma.$queryRaw`
    SELECT COUNT(*) as cnt FROM competency_assessment
    WHERE execution_record_id IS NOT NULL AND assessment_id <= ${SEEDED_ASSESSMENTS}`;
  check(
    "all baseline assessments have executionRecordId=NULL",
    nullExecRecords[0].cnt === 0n,
    `${nullExecRecords[0].cnt} non-null`,
  );

  // Phase 3 (X-01, X-07): execution records and linked reassessments are consistent with their plan items.
  console.log("\n--- Execution and reassessment ---");
  const phase3 = await prisma.$queryRaw<{ present: boolean }[]>`SELECT to_regclass('public.execution_event') IS NOT NULL AS present`;
  if (!phase3[0].present) {
    console.log("  [SKIP] execution checks: migration 0011 is not applied to this database yet");
  } else {
  const badExecutions: Array<{ cnt: bigint }> = await prisma.$queryRaw`
    SELECT COUNT(*) as cnt FROM execution_record er
    JOIN monthly_plan_item i ON i.plan_item_id = er.monthly_plan_item_id
    JOIN monthly_plan p ON p.monthly_plan_id = i.monthly_plan_id
    WHERE p.status <> 'finalized' OR i.status NOT IN ('approved', 'modified')
       OR er.execution_status NOT IN ('scheduled', 'in_progress', 'completed', 'not_completed')`;
  check("execution records belong to accepted items of finalised plans", badExecutions[0].cnt === 0n, `${badExecutions[0].cnt} exceptions`);
  const badLinks: Array<{ cnt: bigint }> = await prisma.$queryRaw`
    SELECT COUNT(*) as cnt FROM competency_assessment ca
    JOIN execution_record er ON er.execution_record_id = ca.execution_record_id
    JOIN monthly_plan_item i ON i.plan_item_id = er.monthly_plan_item_id
    JOIN candidate_action a ON a.candidate_action_id = i.candidate_action_id
    JOIN competency c ON c.competency_id = ca.competency_id
    WHERE er.execution_status <> 'completed' OR c.employee_id <> a.employee_id OR c.process_id <> a.process_id`;
  check("reassessments link to completed executions of the same employee and process", badLinks[0].cnt === 0n, `${badLinks[0].cnt} exceptions`);
  const noCreatedEvent: Array<{ cnt: bigint }> = await prisma.$queryRaw`
    SELECT COUNT(*) as cnt FROM execution_record er
    WHERE NOT EXISTS (SELECT 1 FROM execution_event ev WHERE ev.execution_record_id = er.execution_record_id AND ev.event_type = 'created')`;
  check("every execution record has its creation event", noCreatedEvent[0].cnt === 0n, `${noCreatedEvent[0].cnt} missing`);
  }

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

  const expectedCovBase = [3, 2, 3, 3, 5, 2, 1, 5, 5, 4];
  const expectedMin = [2, 3, 3, 3, 4, 3, 3, 3, 4, 2];

  /** Qualified operators per process for a given level of each competency (same rules as the planning engine). */
  const coverageFor = (levelOf: (competencyId: number, current: number) => number): number[] =>
    processes.map((proc) => {
      let count = 0;
      for (const comp of competencies) {
        if (comp.processId !== proc.processId) continue;
        if (levelOf(comp.competencyId, comp.currentLevel) < THETA) continue;
        const key = `${comp.employeeId}-${comp.processId}`;
        if (restrictions.has(key)) continue;
        if (certProcesses.has(proc.processId)) {
          const cert = certifications.get(key) ?? "not_certified";
          if (cert !== "certified") continue;
        }
        count++;
      }
      return count;
    });
  const sameAs = (a: number[], b: number[]) => a.length === b.length && a.every((v, i) => v === b[i]);

  // The official seed baseline is the set of seeded assessments (all dated 2026-12-31). It is checked strictly, whether
  // or not authorised reassessments were recorded later, so the baseline cannot be weakened by a database that evolved.
  const baselineRows: Array<{ competency_id: number; assessed_level: number }> = await prisma.$queryRaw`
    SELECT competency_id, assessed_level FROM competency_assessment WHERE assessment_id <= ${SEEDED_ASSESSMENTS}`;
  const baselineLevel = new Map(baselineRows.map((r) => [r.competency_id, r.assessed_level]));
  const covBaseline = coverageFor((id) => baselineLevel.get(id) ?? 0);
  check("CovBase P01-P10 (seed baseline assessments)", sameAs(covBaseline, expectedCovBase), `[${covBaseline.join(", ")}] (expected [${expectedCovBase.join(", ")}])`);

  const distribution = (cov: number[]) => ({
    below: cov.filter((v, i) => v < expectedMin[i]).length,
    at: cov.filter((v, i) => v === expectedMin[i]).length,
    above: cov.filter((v, i) => v > expectedMin[i]).length,
  });
  const d = distribution(covBaseline);
  check("coverage distribution 3/2/5 (seed baseline)", d.below === 3 && d.at === 2 && d.above === 5, `below=${d.below} at=${d.at} above=${d.above}`);

  // Current levels must always be the newest recorded assessment (assessment history is the only way a level changes).
  const newest: Array<{ competency_id: number; assessed_level: number }> = await prisma.$queryRaw`
    SELECT DISTINCT ON (competency_id) competency_id, assessed_level FROM competency_assessment
    ORDER BY competency_id, assessed_date DESC, assessment_id DESC`;
  const newestLevel = new Map(newest.map((r) => [r.competency_id, r.assessed_level]));
  const staleLevels = competencies.filter((c) => (newestLevel.get(c.competencyId) ?? c.currentLevel) !== c.currentLevel).length;
  check("every current level equals its newest assessment", staleLevels === 0, `${staleLevels} mismatches`);

  const later: Array<{ cnt: bigint }> = await prisma.$queryRaw`SELECT COUNT(*) as cnt FROM competency_assessment WHERE assessment_id > ${SEEDED_ASSESSMENTS}`;
  const laterCount = Number(later[0].cnt);
  const covCurrent = coverageFor((_id, current) => current);
  if (laterCount === 0) {
    check("current coverage equals the seed baseline (no later assessments)", sameAs(covCurrent, expectedCovBase), `[${covCurrent.join(", ")}]`);
  } else {
    // An evolved database: coverage may differ from the baseline only for processes that have later assessments.
    const touched: Array<{ process_id: number }> = await prisma.$queryRaw`
      SELECT DISTINCT c.process_id FROM competency_assessment ca JOIN competency c ON c.competency_id = ca.competency_id
      WHERE ca.assessment_id > ${SEEDED_ASSESSMENTS}`;
    const touchedProcesses = new Set(touched.map((t) => t.process_id));
    const unexplained = processes.filter((p, i) => covCurrent[i] !== covBaseline[i] && !touchedProcesses.has(p.processId));
    console.log(`  [INFO] ${laterCount} assessment(s) recorded after the seed baseline; current coverage [${covCurrent.join(", ")}]`);
    check("current coverage differs from the baseline only where later assessments exist", unexplained.length === 0, `${unexplained.length} unexplained process(es)`);
  }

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
