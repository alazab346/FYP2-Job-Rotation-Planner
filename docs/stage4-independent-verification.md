# Stage 4: Independent Synthetic Dataset Verification

Date: 2026-11-11. Verifier: independent verification script (`stage4_verify.py`, read-only, no Stage 3 code reused). Specification: [dataset-mapping.md](dataset-mapping.md), FYP1 report, [stage3-dataset-report.md](stage3-dataset-report.md). Decisions: [decisions.md](decisions.md).

All data verified here is synthetic. It is not HICOM Engineering data.

## 1. Files inspected

**Seed CSVs** (`datasets/seed/`): role, app_user, department, employee, process, workstation, competency, competency_assessment, employee_process_eligibility, employee_availability, operational_need, constraint_rule, provenance — 13 files.

**Fixture CSVs** (`datasets/fixtures/`): constraint_cases, scenario_table, assignment_fixture, assignment_headcount, assignment_cases, tonge11_structure — 6 files.

**Processed** (`datasets/processed/`): generation_log.json, coverage_monthly.csv, validation_results.json — 3 files.

Total: 22 files read directly from disk. No Stage 3 generator or validator code was imported or called.

## 2. Independent record counts

| File | Expected | Actual | Status |
| --- | --- | --- | --- |
| `seed/role.csv` | 3 | 3 | PASS |
| `seed/app_user.csv` | 2 | 2 | PASS |
| `seed/department.csv` | 1 | 1 | PASS |
| `seed/employee.csv` | 19 | 19 | PASS |
| `seed/process.csv` | 10 | 10 | PASS |
| `seed/workstation.csv` | 10 | 10 | PASS |
| `seed/competency.csv` | 190 | 190 | PASS |
| `seed/competency_assessment.csv` | 190 | 190 | PASS |
| `seed/employee_process_eligibility.csv` | 44 | 44 | PASS |
| `seed/employee_availability.csv` | 114 | 114 | PASS |
| `seed/operational_need.csv` | 60 | 60 | PASS |
| `seed/constraint_rule.csv` | 10 | 10 | PASS |
| `seed/provenance.csv` | 790 | 790 | PASS |
| `fixtures/constraint_cases.csv` | 24 | 24 | PASS |
| `fixtures/scenario_table.csv` | 10 | 10 | PASS |
| `fixtures/assignment_fixture.csv` | 19 | 19 | PASS |
| `fixtures/assignment_headcount.csv` | 2 | 2 | PASS |
| `fixtures/assignment_cases.csv` | 2 | 2 | PASS |
| `fixtures/tonge11_structure.csv` | 80 | 80 | PASS |

## 3. Integrity and competency checks

### 3.1 Structural integrity (S4-A1 to S4-A7)

| Check | Result |
| --- | --- |
| Primary key uniqueness (all 13 seed entities) | PASS |
| Foreign key integrity (all FK relationships) | PASS |
| Unique (employeeId, processId) in competency | PASS — 190 unique pairs |
| Valid planning periods (2027-01 to 2027-06) | PASS |
| Field value ranges (levels 0–4, criticality 1–5, need 1–5, shifts A/B, availability statuses) | PASS |
| Baseline assessments match competency current levels | PASS — all 190 assessments: `assessedLevel = currentLevel`, `assessedByUserId = 2`, `assessedDate = 2026-12-31`, `executionRecordId` empty |

### 3.2 Competency matrix (S4-B1 to S4-B4)

| Check | Result |
| --- | --- |
| 19 employees × 10 processes = 190 pairs, none missing or extra | PASS |
| `0 ≤ current ≤ target ≤ 4` for all 190 pairs | PASS |
| `current = 0 ⇒ target = 0` (D-12) | PASS |
| Every employee has at least one pair with level ≥ 1 | PASS |
| Skill gap distribution: {0: 136, 1: 54}, max gap = 1 | PASS — within expected 1–2 range (P-04) |

## 4. Coverage results by process

### 4.1 Baseline qualified coverage (S4-C1 to S4-C5)

Independently calculated using: `currentLevel ≥ 3` AND no active `process_restriction` AND (process not certification-required OR `certification = certified`).

| Process | CovBase | Minimum | State | Naive (level ≥ 3) | Difference |
| --- | --- | --- | --- | --- | --- |
| P01 | **3** | 2 | above | 3 | 0 |
| P02 | **2** | 3 | below | 2 | 0 |
| P03 | **3** | 3 | at | 4 | **1** (restriction) |
| P04 | **3** | 3 | at | 3 | 0 |
| P05 | **5** | 4 | above | 5 | 0 |
| P06 | **2** | 3 | below | 2 | 0 |
| P07 | **1** | 3 | below | 1 | 0 |
| P08 | **5** | 3 | above | 5 | 0 |
| P09 | **5** | 4 | above | 6 | **1** (certification) |
| P10 | **4** | 2 | above | 4 | 0 |

**Distribution:** 3 below (P02, P06, P07), 2 at (P03, P04), 5 above (P01, P05, P08, P09, P10) — **matches the designed 3/2/5 scenario (D-14)**.

**Restriction exclusion (P03):** employee 3 has level 3 in P03 but an active `process_restriction`, so they are excluded from the qualified count. Naive count 4, CovBase 3.

**Certification exclusion (P09):** employee 9 has level 3 in P09 but certification status `pending`, so they are excluded. Naive count 6, CovBase 5.

**Eligibility breakdown:** 38 certification rows (19 employees × 2 cert-required processes) + 6 restriction rows = 44 total.

### 4.2 Certification row coverage

- P05: 19 certification rows (all employees) — PASS
- P09: 19 certification rows (all employees) — PASS

## 5. Monthly availability and operational-need checks

### 5.1 Clean month (S4-D1)

2027-01: all 19 employees have `availabilityStatus = available` — **PASS** (D-21).

### 5.2 Shifts (S4-D2)

Shifts are fixed per employee across all six months. Split: A = 9, B = 10.

### 5.3 Availability distribution (S4-D5)

| Status | All months | Months 2–6 only |
| --- | --- | --- |
| available | 98 | 79 |
| partial | 9 | 9 |
| unavailable | 7 | 7 |
| **Total** | **114** | **95** |

All non-available rows are in months 2–6 only, as expected.

### 5.4 Operational need (S4-D3)

- 60 rows (10 processes × 6 months)
- January base level: all processes at 3
- All need levels in range 1–5

### 5.5 Monthly available qualified coverage (S4-D4)

Independently computed: **28 of 60** process-months have available-only coverage below minimum. This matches Stage 3's V8 report of 28/60. Which coverage measure drives backup risk is open (U-08).

## 6. Constraint-fixture results

### 6.1 CV-N1 and CV-P1

**CV-N1:** employee 12, source P03, destination P01, rotation.
- Employee 12 level in P03: **3** (at the qualified threshold)
- P03 CovBase: **3** = minimum **3** (exactly at minimum)
- After release: CovBase drops to 2, below minimum → **FAIL** (coverage_release)
- Employee 12 qualified elsewhere only in **P05** (CovBase 5, min 4 — above minimum, not broken)
- All other constraints PASS for this case

**CV-P1:** employee 5, destination P10, rotation.
- Qualified in P01 (CovBase 3, min 2 — above) and P09 (CovBase 5, min 4 — above)
- Every affected process keeps ≥ minimum → **PASS**

### 6.2 ST-N1 and ST-P1

From the assignment fixture (test input only, D-22):

| Case | Employee | Process | Staff before | Required | Staff after | Result |
| --- | --- | --- | --- | --- | --- | --- |
| ST-N1 | 12 | P03 | 2 | 2 | 1 | **FAIL** |
| ST-P1 | 5 | P09 | 3 | 2 | 2 | **PASS** |

### 6.3 All 24 cases

| Case | Target constraint | Expected | Verified |
| --- | --- | --- | --- |
| X1-P1 | Certification (control) | PASS | PASS |
| X1-N1 | Certification | FAIL | FAIL |
| X1-N2 | Certification | FAIL | FAIL |
| X1-C | Coverage count (data) | not counted | not counted |
| R-N1 | Restriction | FAIL | FAIL |
| R-P1 | Restriction (control) | PASS | PASS |
| R-C | Coverage count (data) | not counted | not counted |
| PR-N1 | Prerequisite | FAIL | FAIL |
| PR-P1 | Prerequisite (control) | PASS | PASS |
| PR-P2 | Prerequisite (scope) | PASS | PASS |
| AV-N1 | Availability | FAIL | FAIL |
| AV-P1 | Availability (control) | PASS | PASS |
| AV-P2 | Availability (partial) | PASS | PASS |
| AV-N2 | Availability (partial rotation) | FAIL | FAIL |
| CV-N1 | Coverage release | FAIL | FAIL |
| CV-P1 | Coverage release (control) | PASS | PASS |
| SH-N1 | Shift | FAIL | FAIL |
| SH-P1 | Shift (control) | PASS | PASS |
| MT-N1 | Mentor availability | FAIL | FAIL |
| MT-P1 | Mentor availability (control) | PASS | PASS |
| MT-N2 | Mentor existence | FAIL | FAIL |
| MT-P2 | Mentor existence (control) | PASS | PASS |
| LM-N1 | Action limit | FAIL | **PENDING** |
| LM-P1 | Action limit (control) | PASS | **PENDING** |

**22 of 24 cases** independently verified on the CSV data. All match their expected results and no case unintentionally violates a non-target constraint.

**LM-N1 and LM-P1** require the TypeScript planning engine and remain pending. Only their parameters were checked.

## 7. Provenance verification

| Check | Result |
| --- | --- |
| (entity, db_key) uniqueness | PASS — 790 unique rows |
| Coverage of all seed entities | PASS — entity counts match: role 3, app_user 2, department 1, employee 19, process 10, workstation 10, competency 190, competency_assessment 190, employee_process_eligibility 44, employee_availability 114, operational_need 60, constraint_rule 10 |
| Fixture entity coverage | PASS — constraint_case 24, scenario_table 10, assignment_fixture 19, assignment_headcount 2, assignment_case 2, fixture_tonge11_pair 80 |
| All rows `data_origin = synthetic` | PASS |
| No passwords, tokens or credentials | PASS — `app_user.passwordHash` is empty; no sensitive keywords in any output file |

**Licensing:** ALWABP and O\*NET licences remain unverified (O-03). No new authoritative evidence was found. The generated files must not be committed, published or redistributed until licences are resolved.

## 8. SHA-256 comparison results

20 files compared against the digests recorded in `processed/validation_results.json` (from the Stage 3 V6 determinism check).

| File | Match |
| --- | --- |
| All 13 seed CSVs | MATCH |
| All 6 fixture CSVs | MATCH |
| `processed/generation_log.json` | MATCH |

**Result: 20/20 files match** — the files on disk are byte-identical to what the Stage 3 validator recorded. No file has been modified since generation.

## 9. FYP1 data-readiness assessment

### 9.1 Data available for FYP1 features

| FYP1 Feature | Data present | Notes |
| --- | --- | --- |
| Employee × Process skill heatmap | Yes | 190 competency rows with currentLevel and targetLevel |
| Individual training-gap analysis | Yes | Skill gap = `max(0, target − current)`; 54 pairs with gap > 0 |
| Process backup-risk analysis | Yes | CovBase and minQualifiedOperators for all 10 processes; 3 below minimum |
| Monthly training/rotation recommendations | Partial | Competency, availability, need and constraints are present; the planning engine (not yet built) computes the recommendations |
| Supervisor review | Partial | Constraint cases and fixture data are ready; CANDIDATE_ACTION, MONTHLY_PLAN and SUPERVISOR_DECISION are workflow entities created by the application |
| Progress reporting (post-execution) | Partial | Baseline assessments exist; EXECUTION_RECORD and follow-up assessments are created by the workflow |

### 9.2 Classification of missing data

| Category | Items |
| --- | --- |
| **1. Incorrect generation** | None found |
| **2. Intentionally created by application workflow** | CANDIDATE_ACTION, ACTION_CONSTRAINT_CHECK, MONTHLY_PLAN, MONTHLY_PLAN_ITEM, SUPERVISOR_DECISION, EXECUTION_RECORD, follow-up COMPETENCY_ASSESSMENT rows |
| **3. Awaiting supervisor validation** | U-01 to U-15 (level 0 definition, qualified-backup rule, partial availability, coverage measure for backup risk, etc.) |
| **4. ERD cannot represent directly** | Assignment / headcount (D-22, fixture only), process shift, certification requirement per process, prerequisite links, θ (all handled by CONSTRAINT_RULE or fixtures, per P-05 to P-07) |

### 9.3 Additional configuration not generated

- **SCORING_CONFIGURATION:** weights and normalisation are HICOM placeholders (O-02); not generated per P-15.
- **Workflow records:** these are not seed data; they are created by the running application.

## 10. Discrepancies and unresolved issues

### 10.1 Discrepancies with Stage 3 report

**None.** All independently verified values match the Stage 3 claims:
- CovBase P01–P10: [3, 2, 3, 3, 5, 2, 1, 5, 5, 4] — matches
- Monthly below-minimum count: 28 of 60 — matches
- Row counts: all match
- SHA-256 digests: 20/20 match
- Constraint fixture results: 22/22 match

### 10.2 Unresolved issues (all pre-existing, not new)

| Item | Status | Impact on integration |
| --- | --- | --- |
| O-03: ALWABP and O\*NET licences | Unverified | **Blocks commit/push** of seed and fixture files |
| O-02: SCORING_CONFIGURATION weights | HICOM placeholder | Nonblocking: config table not needed for schema migration |
| U-01 to U-15 | Open, supervisor-dependent | Nonblocking: dataset is valid under the provisional rules |
| LM-N1, LM-P1 | Pending planning engine | Nonblocking: parameters verified, engine tests are a later stage |
| O-07: Extra doc stubs in repo | Undecided | Nonblocking: no impact on dataset |

### 10.3 Observations (informational, no action required)

- Shift split is 9 A / 10 B (the Stage 3 report documents one shift override).
- Employee 12 is P05's trainer and the CV-N1 release subject; trainer reuse is allowed per the documented rules.
- P04 (role A2) has no designed fixture case after the Option B correction (D-23). This is documented in Stage 3.
- Gap sizes are all 0 or 1; no gap of 2 was generated (within the P-04 allowed range of 1–2).

---

## Final classification

### **CONDITIONAL PASS**

The synthetic dataset is **ready for PostgreSQL/Prisma integration** with the following explicitly documented nonblocking conditions:

1. **O-03:** ALWABP and O\*NET licences remain unverified. Do not commit, push or redistribute the generated files until resolved.
2. **U-01 to U-15:** Supervisor-dependent questions remain open. The dataset is valid under the provisional rules; if any answer changes a rule, the dataset can be regenerated with `datasets/.venv/Scripts/python.exe -I datasets/scripts/run_pipeline.py`.
3. **LM-N1, LM-P1:** The two action-limit cases require the TypeScript planning engine (not yet built). Their parameters are verified.
4. **O-02:** SCORING_CONFIGURATION is not generated; weights are an open HICOM placeholder.

No dataset corrections are required. No discrepancies were found between the generated data and the Stage 3 report. All 30 checks pass and 2 are informational reports.

---

*Verification script: `stage4_verify.py` (read-only, separate from Stage 3 code). Results: `datasets/processed/stage4_verification.json`.*
