# Stage 5.1 — Approved Database Improvements

**Date:** 2026-11-11
**Classification:** COMPLETE

---

## 1. Changes Implemented

### A-04: Score Breakdown Fields on CandidateAction (NFR-2 Traceability)

**Requirement:** ENGINEERING_RULES.md §4 and NFR-2 require "every candidate stores its score breakdown". The Stage 5 audit found that only the composite `priorityScore` was stored. The four weighted components were missing.

**Implementation:** Four nullable `Float` fields added to `CandidateAction`:

| Prisma Field | DB Column | Type | Nullable |
|---|---|---|---|
| `gapComponent` | `gap_component` | `DOUBLE PRECISION` | Yes |
| `backupRiskComponent` | `backup_risk_component` | `DOUBLE PRECISION` | Yes |
| `criticalityComponent` | `criticality_component` | `DOUBLE PRECISION` | Yes |
| `needComponent` | `need_component` | `DOUBLE PRECISION` | Yes |

**Why nullable:** The planning engine has not been built yet. These fields will be populated when the engine creates candidate actions. The instruction states: "Do not silently assume that missing scores equal zero."

**Why `Float` (DOUBLE PRECISION):** The scoring formula multiplies a weight (Float, from `ScoringConfiguration`) by a normalized factor. The component is a continuous value in [0, 1] × weight range; `DOUBLE PRECISION` matches `priorityScore` and avoids precision loss from rounding.

### A-05: decidedByUserId on SupervisorDecision (Audit Trail)

**Requirement:** The Stage 5 audit found that `SupervisorDecision` had no FK recording which supervisor made the decision. While the application session tracks the current user, the database had no permanent audit trail.

**Implementation:**

| Prisma Field | DB Column | Type | FK Target | On Delete |
|---|---|---|---|---|
| `decidedByUserId` | `decided_by_user_id` | `INTEGER` | `app_user.user_id` | `Restrict` |

**Why nullable:** Decisions may exist before a supervisor acts. The instruction states: "Do not automatically assign decisions to the synthetic supervisor without supporting evidence."

**Why `Restrict`:** A user who has made decisions should not be deleted from the system. This matches the `Restrict` convention used by all non-optional FKs in the schema (S5-04).

**Reverse relation:** `supervisorDecisions SupervisorDecision[]` added to `AppUser` to support eager loading (`include: { decidedBy: true }`).

---

## 2. Migration

**File:** `prisma/migrations/0002_add_score_breakdown_and_decided_by/migration.sql`

```sql
-- A-04: Add four scoring-breakdown fields to candidate_action (NFR-2 traceability)
ALTER TABLE "candidate_action" ADD COLUMN     "gap_component" DOUBLE PRECISION,
ADD COLUMN     "backup_risk_component" DOUBLE PRECISION,
ADD COLUMN     "criticality_component" DOUBLE PRECISION,
ADD COLUMN     "need_component" DOUBLE PRECISION;

-- A-05: Add decided_by_user_id to supervisor_decision (audit trail)
ALTER TABLE "supervisor_decision" ADD COLUMN     "decided_by_user_id" INTEGER;

-- AddForeignKey
ALTER TABLE "supervisor_decision" ADD CONSTRAINT "supervisor_decision_decided_by_user_id_fkey"
  FOREIGN KEY ("decided_by_user_id") REFERENCES "app_user"("user_id")
  ON DELETE RESTRICT ON UPDATE CASCADE;
```

**Application method:** Same workflow as S5-03:
1. Generated SQL via `prisma migrate diff --from-migrations --to-schema-datamodel`
2. Applied via `prisma db execute --file`
3. Tracked via `prisma migrate resolve --applied 0002_add_score_breakdown_and_decided_by`

The baseline migration `0001_init_erd_19_entities` was not modified.

---

## 3. Validation Results

### 3.1 Schema drift check

```
prisma migrate diff --from-schema-datamodel prisma/schema.prisma \
  --to-url "postgresql://planner:***@localhost:5432/planner" --script
```

Result: `-- This is an empty migration.` (zero drift)

### 3.2 Database column verification

Confirmed via `psql \d candidate_action`:
- `gap_component` — double precision, nullable
- `backup_risk_component` — double precision, nullable
- `criticality_component` — double precision, nullable
- `need_component` — double precision, nullable

Confirmed via `psql \d supervisor_decision`:
- `decided_by_user_id` — integer, nullable
- FK constraint `supervisor_decision_decided_by_user_id_fkey` → `app_user(user_id)`

### 3.3 Integrity checks

```
TOTAL: 53 checks, 53 PASS, 0 FAIL
All integrity checks passed.
```

Updated from 51 to 53 checks: migration consistency now expects 2 migrations and verifies both by name and completion status.

### 3.4 CSV-to-database comparison

```
TOTAL: 3356 checks, 3356 PASS, 0 FAIL
All CSV-to-database comparisons passed.
```

All 653 seeded records verified field-by-field against their CSV sources.

### 3.5 FK transaction tests (all rolled back)

| Test | Result |
|---|---|
| `decidedByUserId=2` (valid supervisor) accepted | PASS |
| Score breakdown fields (0.2, 0.3, 0.15, 0.2) accepted | PASS |
| `decidedBy` relation loads via `include` | PASS |
| `decidedByUserId=9999` (non-existent user) rejected (P2003) | PASS |
| `decidedByUserId=null` accepted (nullable FK) | PASS |
| Score breakdown fields all null accepted (pre-engine state) | PASS |
| Zero permanent writes after all tests | PASS |

### 3.6 Prisma client regeneration

`prisma generate` succeeded. The generated client includes:
- `gapComponent`, `backupRiskComponent`, `criticalityComponent`, `needComponent` on `CandidateAction`
- `decidedByUserId` and `decidedBy` relation on `SupervisorDecision`
- `supervisorDecisions` relation on `AppUser`

---

## 4. Files Modified

| File | Change |
|---|---|
| `prisma/schema.prisma` | Added 4 fields to `CandidateAction`, 1 field + relation to `SupervisorDecision`, reverse relation to `AppUser` |
| `prisma/migrations/0002_add_score_breakdown_and_decided_by/migration.sql` | New migration (3 ALTER TABLE statements) |
| `prisma/check-integrity.ts` | Migration consistency updated: expects 2 migrations, verifies both (51 → 53 checks) |
| `docs/decisions.md` | Added S5.1-01 through S5.1-07 |
| `docs/stage5.1-database-improvements.md` | This report |

No seed CSVs modified. No data deleted or overwritten.

---

## 5. Decisions Recorded

See `docs/decisions.md`, S5.1-01 through S5.1-07.

---

## 6. Remaining Items from Stage 5 Audit

These were not in scope for Stage 5.1 and remain unchanged:

| # | Issue | Status |
|---|---|---|
| A-06 | CSV parser is naive (no RFC 4180) | Low — fix when HICOM data arrives |
| A-07 | `skipDuplicates` is not a sync mechanism | Info — documented |
| A-08 | No unique on (employee, process, eligibilityType) | Low — requires approval |
| A-09 | `db:push` script label vs actual command | Info — cosmetic |
