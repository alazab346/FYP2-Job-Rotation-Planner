# Stage 3 report: synthetic dataset generation and validation

Date: 2026-11-10. Specification: [dataset-mapping.md](dataset-mapping.md) (primary), FYP1 report (authoritative for requirements and the ERD). Decisions: [decisions.md](decisions.md).

All data described here is synthetic. It is not HICOM Engineering data.

## 1. Status

**Stage 3 is complete.** The actual generator, run from the repository root with no patched copy, produced the dataset and every executed check passed.

```
datasets/.venv/Scripts/python.exe -I datasets/scripts/run_pipeline.py     (exit code 0)
OVERALL: all executed checks PASS
```

History: the first run stopped because the CV-N1 selection rule had no solution with source process P04 (employees 6, 10, 18 each failed a documented condition). Option B was approved (D-23): the source process is now P03. Nothing else in the design was changed.

Not done, on purpose: no commit or push; raw files untouched; no Prisma, backend, frontend or engine work. Generated data must not be published while the ALWABP and O\*NET licences are unverified (O-03).

## 2. The CV-N1 correction (Option B)

- **Change:** one named value, `CV_RELEASE_SOURCE = 3` in `datasets/scripts/config.py`, replaces the literal P04 in `fixtures.py` (selection and diagnostics), `cases.py` (reason, coverage before and after, minimum, `release_source_process` parameter), `generate.py` (assignment fixture and required headcount) and `scenario.py` (selection description). `validate.py` now reads the source process from the fixture data and checks that it is exactly at minimum; `constraint_eval.py` was already generic and needed no change.
- **Unchanged:** `wee-mag/57`, O\*NET references, 19 employees, 10 processes, grouping, seed 20261110, all competency rules, θ = 3, criticality and minimums, certification requirements, every other case, the 3 / 2 / 5 coverage distribution, and the strict condition "qualified in no other at-or-below-minimum process".
- **Resolved by the rule, not hard-coded:** employee **12**, source process **P03**, destination process **P01**.
  - Level 3 in P03 (P03 baseline coverage 3 = its minimum 3).
  - Holds a level-2 pair in P01 (target 3), below P01's quota.
  - Qualified elsewhere only in P05, which is above minimum (employee 12 is also P05's trainer; trainers may be reused as documented).
- **Evidence that the release fails only the coverage constraint** (validator V7, computed from the CSV files):
  - coverage of P03 in 2027-01 goes 3 to 2, below the minimum 3;
  - the only other process employee 12 is qualified in, P05, stays at 4, equal to its minimum 4, so it is not broken: the release breaks P03 and nothing else;
  - the other constraints evaluate PASS: no restriction, no certification requirement (P01), prerequisite met (level 2 ≥ 2), available in the clean month 2027-01. Only `coverage_release` fails.
- **Control CV-P1:** employee 5, destination P10, qualified only in above-minimum processes; passes.

## 3. Staffing fixture (test input only, D-22)

| Case | Employee | Process | Staff before | Required headcount | Staff after | Expected | Reason |
| --- | --- | --- | --- | --- | --- | --- | --- |
| ST-N1 | 12 | 3 | 2 | 2 | 1 | FAIL | releasing leaves 1 assigned, below the required 2 |
| ST-P1 | 5 | 9 | 3 | 2 | 2 | PASS | one slack remains |

Employee 12 is assigned to P03 by the documented exception (their home process is P05). Required headcounts are synthetic test parameters, not staffing policy, and no schema field exists for them.

## 4. Generated files and exact row counts

| File | Rows |
| --- | --- |
| `seed/role.csv` | 3 |
| `seed/app_user.csv` | 2 (no passwords) |
| `seed/department.csv` | 1 |
| `seed/employee.csv` | 19 |
| `seed/process.csv` | 10 |
| `seed/workstation.csv` | 10 |
| `seed/competency.csv` | **190** |
| `seed/competency_assessment.csv` | 190 |
| `seed/employee_process_eligibility.csv` | 44 (38 certification, 6 restriction) |
| `seed/employee_availability.csv` | **114** |
| `seed/operational_need.csv` | **60** |
| `seed/constraint_rule.csv` | 10 |
| `seed/provenance.csv` | 790 |
| `fixtures/constraint_cases.csv` | 24 |
| `fixtures/scenario_table.csv` | 10 |
| `fixtures/assignment_fixture.csv` | 19 |
| `fixtures/assignment_headcount.csv` | 2 |
| `fixtures/assignment_cases.csv` | 2 |
| `fixtures/tonge11_structure.csv` | 80 (structure only; no competency scenario is defined for tonge/11) |
| `processed/coverage_monthly.csv` | 60 (V8 report) |

Also written to `processed/` (git-ignored): `generation_log.json`, `validation_results.json`.

## 5. Validation results (real dataset)

| Check | Result | Notes |
| --- | --- | --- |
| V1 keys, ERD fields, exact counts | **PASS** | all primary and foreign keys valid; 190 / 114 / 60 rows; shift split is 9/10 because the documented shift override was used once (PR-N1 learner, employee 17, A to B) |
| V2 level invariants | **PASS** | 0 ≤ current ≤ target ≤ 4; current 0 implies target 0; every employee has a pair at level ≥ 1; largest gap is 1 |
| V3 baseline coverage | **PASS** | 3 below (P02, P06, P07) / 2 at (P03, P04) / 5 above (P01, P05, P08, P09, P10) |
| V4 exclusion of restricted and uncertified | **PASS** | level ≥ 3 count minus qualified coverage is 1 in P03 (restricted level 3) and P09 (pending level 3), 0 elsewhere |
| V5 separation | **PASS** | restriction does not cap levels; certification rows cover all 19 employees in P05 and P09; candidacy is not stored |
| V6 determinism | **PASS** | two fresh-process runs and the delivered files are byte-identical (20 files; SHA-256 digests in `processed/validation_results.json`) |
| V7 fixtures | **PASS** | 22 of 24 cases evaluated on the data; see section 6 |
| V8 coverage report | REPORT | 28 of 60 process-months have available-only coverage below minimum (3 processes at baseline); baseline and monthly coverage are not mixed (U-08 open) |
| V9 provenance and sensitive content | **PASS** | 790 unique provenance rows, all `synthetic`; no ALWABP processing times, O\*NET text or credentials in any output |
| V10 assignment fixture | **PASS** | one row per employee; employee 12 in P03; ST-N1 FAIL, ST-P1 PASS |
| R1 source replication | **PASS** | task ranges, workloads, candidate counts, P01 ranking and the tonge/11 figures reproduce the documented numbers |

**Baseline qualified coverage P01 to P10:** 3, 2, 3, 3, 5, 2, 1, 5, 5, 4 against minimums 2, 3, 3, 3, 4, 3, 3, 3, 4, 2.

## 6. Constraint fixtures

**Validated input cases (22, evaluated on the generated data by `constraint_eval.py`).** Each case fails only its target constraint, and each positive control passes:
- certification X1-N1, X1-N2 (FAIL) and X1-P1 (PASS); restriction R-N1 (FAIL) and R-P1 (PASS); prerequisite PR-N1 (FAIL), PR-P1 and PR-P2 (PASS);
- availability AV-N1 and AV-N2 (FAIL), AV-P1 and AV-P2 (PASS); coverage release CV-N1 (FAIL) and CV-P1 (PASS);
- shift SH-N1 (FAIL) and SH-P1 (PASS); mentor MT-N1 and MT-N2 (FAIL), MT-P1 and MT-P2 (PASS);
- coverage-count checks X1-C and R-C: not counted as qualified backups (the data checks behind V4).

**Pending planning-engine verification:** the two action-limit cases, **LM-N1** (limit 3) and **LM-P1** (limit 1000). V7 only validates their parameters. Nothing here runs or proves the TypeScript planning engine; the fixture checks show only that the test inputs are built correctly. Cases that depend on provisional policy (P-05, P-06, P-10, U-05, U-13, U-14) are labelled in the `policy_dependency` column.

## 7. Technical decisions

S3-01 to S3-19 and D-23 in `decisions.md`. A side effect of Option B: P04 is still an at-minimum process but no longer hosts a designed case (role A2 is unused by the fixtures).

## 8. Remaining items

- No generation or validation failure remains.
- Supervisor-dependent questions U-01 to U-15 stay open (notably U-08, U-05, U-13, U-14).
- ALWABP and O\*NET licences are unverified (O-03): keep generated files local.
- The generated CSVs in `datasets/seed/` and `datasets/fixtures/` are git-ignored and stay local (decision D-24; only `.gitkeep` is tracked). They are not published until the licence review is complete.
- TypeScript planning-engine tests, including LM-N1 and LM-P1, are pending (later stage).

## 9. Command to regenerate

```bash
datasets/.venv/Scripts/python.exe -I datasets/scripts/run_pipeline.py
```

Exit code 0 means every executed check passed; 1 means a validation failed; 2 means a documented rule could not be met and nothing was written.
