# Stage 5 — PostgreSQL & Prisma Integration Report

**Date:** 2026-11-11
**Classification:** COMPLETE
**Prisma version:** 6.9.0 (stable)
**PostgreSQL version:** 18.3 (local)
**Database:** `planner` on `localhost:5432`

---

## 1. Prisma Schema — 19 FYP1 ERD Entities

All 19 entities from FYP1 ERD Figure 3.5 are modelled in `prisma/schema.prisma`:

| # | Model | Table | Seeded | Rows |
|---|-------|-------|--------|------|
| 1 | Role | role | yes | 3 |
| 2 | AppUser | app_user | yes | 2 |
| 3 | Department | department | yes | 1 |
| 4 | Employee | employee | yes | 19 |
| 5 | Process | process | yes | 10 |
| 6 | Workstation | workstation | yes | 10 |
| 7 | Competency | competency | yes | 190 |
| 8 | CompetencyAssessment | competency_assessment | yes | 190 |
| 9 | EmployeeProcessEligibility | employee_process_eligibility | yes | 44 |
| 10 | EmployeeAvailability | employee_availability | yes | 114 |
| 11 | OperationalNeed | operational_need | yes | 60 |
| 12 | ConstraintRule | constraint_rule | yes | 10 |
| 13 | ScoringConfiguration | scoring_configuration | no | — |
| 14 | CandidateAction | candidate_action | no | — |
| 15 | ActionConstraintCheck | action_constraint_check | no | — |
| 16 | MonthlyPlan | monthly_plan | no | — |
| 17 | MonthlyPlanItem | monthly_plan_item | no | — |
| 18 | SupervisorDecision | supervisor_decision | no | — |
| 19 | ExecutionRecord | execution_record | no | — |

**Total seeded rows:** 653

Entities 13–19 are the planning-engine entities. They are defined in the schema (tables exist in the database) but are not seeded — they will be populated by the planning engine in a later stage.

## 2. Migration

- **Method:** `prisma db push` (no shadow database required) + baseline migration file
- **Migration file:** `prisma/migrations/0001_init_erd_19_entities/migration.sql`
- **Status:** Applied and resolved via `prisma migrate resolve --applied`

The migration SQL contains 19 `CREATE TABLE` statements, 4 `CREATE UNIQUE INDEX` statements, and 29 `ADD FOREIGN KEY` constraints.

## 3. CSV Seeder (`prisma/seed.ts`)

Reads 12 validated CSVs from `datasets/seed/` in FK dependency order:

1. role → app_user → department → employee → process → workstation
2. competency → competency_assessment → employee_process_eligibility
3. employee_availability → operational_need → constraint_rule

**Key behaviours:**
- `createMany({ skipDuplicates: true })` for idempotency
- Passwords hashed from `SEED_PASSWORD` env var (bcrypt, 10 rounds)
- All PostgreSQL identity sequences advanced past max seeded IDs
- No original CSV is modified

**Run command:** `pnpm db:seed`

## 4. Integrity Check (`prisma/check-integrity.ts`)

26 automated checks across 8 categories:

| Category | Checks | Result |
|----------|--------|--------|
| Row counts (12 tables) | 12 | 12 PASS |
| Foreign key integrity | 2 | 2 PASS |
| Unique constraints | 1 | 1 PASS |
| Baseline assessments | 2 | 2 PASS |
| Idempotency (total rows) | 1 | 1 PASS |
| Sequence values (6 tables) | 6 | 6 PASS |
| Qualified coverage CovBase | 1 | 1 PASS |
| Coverage distribution 3/2/5 | 1 | 1 PASS |
| **TOTAL** | **26** | **26 PASS, 0 FAIL** |

**Run command:** `pnpm db:check`

## 5. Idempotency Verification

The seed was run twice in succession. After the second run:
- All row counts remained identical (653 total)
- No duplicate records were created
- All 26 integrity checks passed on both runs

## 6. Coverage Verification (matches Stage 4)

The database integrity check independently computes `CovBase` per process and confirms:

```
CovBase:  [3, 2, 3, 3, 5, 2, 1, 5, 5, 4]
MinQual:  [2, 3, 3, 3, 4, 3, 3, 3, 4, 2]
Below:    3   At: 2   Above: 5
```

This matches the Stage 3 design scenario (D-14) and the Stage 4 independent verification.

## 7. onDelete Behaviour

| Relationship | Behaviour | Rationale |
|---|---|---|
| AppUser → Role | Restrict | Cannot delete role with assigned users |
| Employee → AppUser | SetNull | Employee record survives user deletion |
| Employee → Department | Restrict | Cannot delete department with employees |
| Process → Department | Restrict | Cannot delete department with processes |
| Workstation → Process | Restrict | Cannot delete process with workstations |
| Competency → Employee, Process | Restrict | Cannot delete employee/process with competencies |
| CompetencyAssessment → Competency | Restrict | Cannot delete assessed competency |
| CompetencyAssessment → AppUser | Restrict | Cannot delete assessor |
| CompetencyAssessment → ExecutionRecord | SetNull | Optional FK |
| Eligibility → Employee, Process | Restrict | Cannot delete with active eligibilities |
| Availability → Employee | Restrict | Cannot delete employee with availability records |
| OperationalNeed → Process | Restrict | Cannot delete process with needs |
| CandidateAction → Employee, Process | Restrict | Cannot delete with candidate actions |
| CandidateAction → Employee (trainer) | SetNull | Optional trainer FK |
| ActionConstraintCheck → CandidateAction | Cascade | Checks deleted with their action |
| ActionConstraintCheck → ConstraintRule | Restrict | Cannot delete active rules |
| MonthlyPlan → ScoringConfiguration | Restrict | Cannot delete config used by plans |
| MonthlyPlanItem → MonthlyPlan | Cascade | Items deleted with their plan |
| MonthlyPlanItem → CandidateAction | Restrict | Cannot delete action in a plan |
| SupervisorDecision → CandidateAction | Restrict | One-to-one, cannot delete |
| ExecutionRecord → SupervisorDecision | Restrict | Cannot delete decided action |

## 8. Package Scripts

```json
"db:migrate": "pnpm prisma migrate dev",
"db:push":    "pnpm prisma migrate deploy",
"db:seed":    "tsx prisma/seed.ts",
"db:check":   "tsx prisma/check-integrity.ts",
"db:reset":   "pnpm prisma migrate reset"
```

## 9. Environment Variables

| Variable | Purpose | Location |
|----------|---------|----------|
| `DATABASE_URL` | PostgreSQL connection string | `.env` |
| `SEED_PASSWORD` | Hashed by seed.ts for test accounts | `.env` |

Both are documented in `.env.example`. Neither is committed to version control.

## 10. Decisions Recorded

Ten Stage 5 decisions (S5-01 through S5-10) are logged in `docs/decisions.md`. Key decisions:
- Prisma 6.9.0 stable over Prisma 8 RC (S5-01)
- `db push` + `migrate resolve` to avoid CREATEDB permission (S5-03, S5-10)
- Idempotent seeding via `skipDuplicates` (S5-06)
- Sequences advanced past seed max (S5-07)
- Engine entities defined but not seeded (S5-08)

## Deliverable Checklist

| # | Deliverable | Status |
|---|-------------|--------|
| 1 | Prisma schema — 19 ERD entities | COMPLETE |
| 2 | Migration SQL file | COMPLETE |
| 3 | Migration applied to database | COMPLETE |
| 4 | CSV seeder (12 tables, FK order) | COMPLETE |
| 5 | Seed executed (653 rows) | COMPLETE |
| 6 | Integrity check script (26 checks) | COMPLETE |
| 7 | All integrity checks pass | COMPLETE |
| 8 | Idempotency verified (double seed) | COMPLETE |
| 9 | Decisions logged (S5-01 to S5-10) | COMPLETE |
| 10 | Stage 5 report | COMPLETE |

## Classification: **COMPLETE**

All 10 deliverables are satisfied. The database contains the validated Stage 3 synthetic data, all integrity checks pass, and seeding is idempotent. No original datasets were modified, no code was pushed, and no planning-engine or frontend features were implemented.

### Non-blocking notes

- **Docker:** `docker-compose.yml` exists but is untested (Docker not available on this system). The local PostgreSQL 18.3 instance was used instead.
- **Shadow database:** `prisma migrate dev` requires `CREATEDB` permission. If future migrations are needed, either grant `CREATEDB` to the `planner` role or continue using `db push` + `migrate diff` + `migrate resolve`.
- **Engine entities:** Tables 13–19 exist but are empty. They will be populated by the planning engine (Stage 6+).
- **O-02 / O-03:** HICOM-dependent values and dataset licences remain open (inherited from earlier stages).
