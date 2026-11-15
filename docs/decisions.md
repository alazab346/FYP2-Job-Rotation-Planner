# Decisions

Log of architectural decisions and assumptions. TECH_STACK.md expects the worked example (3 employees x 3 processes) to be recorded here; it has not been written yet.

HICOM-dependent values are **unconfirmed placeholders** wherever they appear (O-02).

## Decided

| ID | Decision | Why |
| --- | --- | --- |
| D-01 | `TECH_STACK.md` moved to `docs/TECH_STACK.md`. `fyp1-files/` keeps only the FYP1 PDF. | `fyp1-files/` is git-ignored, so teammates did not receive the stack file. |
| D-02 | Data folder is `datasets/` (not `data/`). Contents untouched. | Existing downloads must not be moved. |
| D-03 | Folder names: `apps/web`, `apps/api`, root `prisma/`. | TECH_STACK §7. |
| D-04 | Docs are three flat files (`requirements.md`, `architecture.md`, `decisions.md`) plus `TECH_STACK.md`; the API spec will be `docs/openapi.yaml`. | The earlier seven stub folders each held a single README. *Since then, the stub folders were re-added and pushed; see O-07.* |
| D-05 | Two sources merged: the local scaffold (rules, docs, datasets) and a working skeleton from a shared Drive folder (Express API, React dashboard, CI) from the private `iABUSAMI/job-rotation-planner` project, whose Git history was not accessible. | One project, no duplicates. Originals backed up in `fyp-backups/`. *That merge was of files only. No Git history from the other project is merged, and that repository is not used (D-19).* |
| D-06 | API port comes from `PORT` (default 4000); the web app reads `VITE_API_URL` (default `http://localhost:4000/api`) from the root `.env` (Vite `envDir`). | TECH_STACK §11; the Drive code hard-coded port 3000. |
| D-07 | Frontend split into `api/`, `components/`, `hooks/`, `pages/`; API split into `config`, `app`, `routes/`. | TECH_STACK §7. |
| D-08 | Kept the Drive dependency versions (React 19, Vite 8, TypeScript 6, Express 5, pnpm 12.18.0). | CI passed on them. |
| D-09 | Removed Vite template leftovers (`apps/web/README.md`, `apps/web/.gitignore`, unused logos and `icons.svg`) and the empty `prompts/` folder. | Duplicates of the root files or unused. *Since then, `prompts/` was re-added and pushed; see O-07.* |
| D-10 | Dataset approach approved provisionally (Step 2 review, 2026-11-10): primary ALWABP `wee-mag/57`, O\*NET for naming, `tonge/11` for testing, 1 department, 10 processes, 1 workstation per process, no ML training. The 75% feasible-task threshold (rule E1) is a **provisional development-candidate indicator, not proof of operational or safety eligibility**. | Review decision 1. `docs/dataset-mapping.md` §5.1. |
| D-11 | Process eligibility stays separate from competency. Restriction never caps or sets competency levels. | Review decision 2. Mapping §5 and rule C4. |
| D-12 | Level 0 keeps the FYP1 meaning "not required". Pairs outside development scope are 0/0. No current 0 with target > 0 is generated until the definition is formally clarified. | Review decision 3; FYP1 Table 3.1. Mapping §6.2. |
| D-13 | `data_origin = synthetic` is recorded only in dataset provenance documentation (provenance file, `datasets/README.md`, mapping doc). The FYP1 ERD and the database schema are not changed. | Review decision 4. Mapping §1.3 and §10.2. |
| D-14 | Coverage scenario: 3 processes below minimum, 2 exactly at minimum, 5 above. These are labelled as **deliberately constructed test scenarios**. | Review decision 5. Mapping rule C1; checked by V3. |
| D-15 | Process grouping, criticality, operational need and competency assignment are reproducible: deterministic rules, one recorded seed, fixed scenario tables, and rule ids in the provenance file. All are documented as synthetic assumptions. | Review decision 6. Mapping §10.3. |
| D-16 | The mapping must test all seven FYP1 hard constraints (safety/certification/restriction, prerequisite, availability, minimum coverage, shift compatibility, trainer/mentor availability, action-count limit) with designed cases H1-H7. Process grouping (method B, k = 10), O\*NET names and "Operator NN" names are provisionally approved. | Review decision 7. Mapping §9.3. |
| D-17 | The database uses integer surrogate keys assigned in a fixed order (`employeeId` = ALWABP worker index, `processId` = block number, `competencyId = (employeeId − 1) × 10 + processId`, …). The synthetic codes (`EMP-001`, `P01`, `WS-P01`) are external identifiers held only in the provenance file. No column is added to the ERD. | Consistency review, correction 1. The ERD has keys only and no code field. Mapping §1.2. |
| D-18 | AGENTS.md (rule 10, §6), `docs/TECH_STACK.md` §4 and `datasets/README.md` were reworded to match D-13: synthetic origin is recorded in provenance documentation, not as a database column. | Consistency review, correction 6. This closes the former U-07. |
| D-20 | Two coverage quantities are kept separate. **Baseline qualified coverage** (`CovBase`): level ≥ θ and the operational and certification requirements met. **Monthly available qualified coverage** (`CovMonth`): the subset of base-qualified employees who also meet the availability rule in that month and have not been released by an already-selected action. The approved 3/2/5 scenario is defined and validated on `CovBase` only; monthly availability is never applied to the baseline quotas. | Final design review, item 3. FYP1 does not define "Available" in its coverage-deficit formula (U-08). Mapping §6. |
| D-21 | 2027-01 is a clean fixture month (everyone available). Seeded partial or unavailable rows never fall on an employee referenced by a fixture case in that month, and shifts are fixed per employee. | Isolation of the hard-constraint tests. Mapping §8.2. |
| D-22 | Assigned staffing is not represented in the database. A minimal assignment fixture (`datasets/fixtures/assignment_fixture.csv`, test data only) tests the staffing reading of the minimum-staffing constraint; the database-backed planner does not claim to support it. | Final design review, item 2. The ERD has no assignment or headcount field. Mapping §9.4. |
| D-23 | Option B, approved synthetic fixture correction: the source process of test case CV-N1 (and of the assignment-fixture exception, ST-N1) changes from P04 to P03. It is one named value, `CV_RELEASE_SOURCE = 3` in `datasets/scripts/config.py`. The strict condition "qualified in no other at-or-below-minimum process" is kept, quotas of P03 and P04 are unchanged, and the employee is chosen by the deterministic rule (not hard-coded); it resolved to employee 12 (level 3 in P03, qualified elsewhere only in above-minimum P05, destination P01). | Resolves the former O-08: no P04 quota member met the documented conditions. Mapping §9.3, §9.4; report `docs/stage3-dataset-report.md`. |
| D-24 | **Generated datasets are not published.** `datasets/seed/` (including `provenance.csv`), `datasets/fixtures/`, `datasets/processed/` and `datasets/raw/` stay local and git-ignored; only `.gitkeep` placeholders are tracked. The Python pipeline and documentation are published. Reverses the earlier `.gitignore` rule that tracked `datasets/seed/**/*.csv`. Reconsider only after the ALWABP / O\*NET redistribution review (O-03) is complete. | Pre-publication review, option B approved 2026-11-11. The seed data derives from ALWABP rankings and `provenance.csv` holds ALWABP worker indexes and O\*NET codes. |
| D-25 | No password is stored in any tracked file. `.env.example` uses `<placeholder>` values; `docker-compose.yml` reads `POSTGRES_PASSWORD` from the environment and fails if unset. `FYP1_REQUIREMENTS_SUMMARY.md` (summary of the private FYP1 report) is kept locally and git-ignored. | Pre-publication review, 2026-11-11. AGENTS.md: `.env.example` holds placeholders only. |
| D-26 | The script `db:push` is renamed `db:deploy`. The command is unchanged (`prisma migrate deploy`). | Closes audit item A-09: the old name suggested `prisma db push`. Historical stage reports keep the old name. |
| D-27 | A root `tsconfig.json` now provides shared compiler options (`include` is empty) for `packages/*/tsconfig.json`, which already extended it. No dependency or application code changed. | Closes the TypeScript part of O-05. `apps/*` keep their own configs. |
| D-19 | The team repository is `https://github.com/alazab346/FYP2-Job-Rotation-Planner` (`origin`; `main` holds commits `cbd9c03`, `3b411ac`, `2d5dacc`). No other repository is used, and no histories are merged. | Consistency review, correction 7. Replaces former O-04 (verified with `git remote -v` and `git log`, 2026-11-10). |
| D-28 | Master data (department, employee, process, workstation) is **deactivated, never deleted**: migration `0003_add_is_active_master_data` adds `is_active` (default `true`) to those four tables. This is a deliberate addition to the FYP1 ERD. | FR-5 to FR-8 and NFR-4: records referenced by competencies, assessments or plans must stay. Approved 2026-11-16. `db:check` now accepts 2 or more migrations. |
| D-29 | The API adds `dataOrigin: "synthetic"` to department, employee and process responses without storing it, so the screens can label records. The database stays free of a data-origin column (D-13). | Approved 2026-11-16. |
| D-30 | Motion: GSAP (+ `@gsap/react`, ScrollTrigger) and Lenis smooth scrolling, "subtle + safe": all animation runs only under `prefers-reduced-motion: no-preference`; Lenis is off in dialogs, menus and the print report. | Approved 2026-11-14. Added to the web app's dependencies. |
| D-31 | Development extras live in `prisma/seed-dev.ts` (`pnpm db:seed:dev`): a `test-employee` login linked to employee 1 and a default scoring configuration (0.35 / 0.30 / 0.20 / 0.15, min-max, placeholder per O-02). The dataset CSVs are not changed; `db:check` accepts the one extra dev login. | Approved 2026-11-16. Run after `db:seed` / `db:reset`. |
| D-32 | Auth: bcrypt password check, HS256 JWT (8 h) in an httpOnly `SameSite=Lax` cookie (`Secure` in production), role and account status re-read from the database on every request, same message for unknown ID and wrong password, in-memory login rate limit (10 per 15 min per address), CORS limited to `WEB_ORIGIN`. The API refuses to start without a 32+ character `JWT_SECRET`. | TECH_STACK §3, AGENTS rule 13. Merged in PR #3. |
| D-33 | Built for large workforces: migration `0004_indexes_for_scale` adds indexes on `competency(process_id)`, `competency_assessment(competency_id, assessed_date)` and `employee(department_id)`. List routes accept filters (`departmentId`, `processId`, `employeeId`); the assessment history is paged (`limit` ≤ 2000, `offset`, total in `X-Total-Count`). Recording an assessment locks the competency row (`SELECT … FOR UPDATE`) so concurrent assessments cannot race. | Requested 2026-11-16 ("large numbers of employees in the future"). Screen-side paging/virtualised heatmap to follow when needed. |
| D-34 | **Role-based permissions, editable by the Administrator.** Migration `0005_role_permissions` adds `permission` and `role_permission` (ERD addition). The catalogue (18 keys, e.g. `users.manage`, `competency.assess`, `planning.decide`, `self.view`) and default grants live in `apps/api/src/lib/permissions.ts`; the API writes them on start-up (grants only if none exist). Every API route checks a permission (`requirePermission`), and the web app guards pages, menu items and buttons with the same keys. The Administrator role always keeps `users.view`, `users.manage` and `roles.manage`. Roles stay Administrator / Supervisor / Employee ("Advisor" in the new RBAC brief = Supervisor). | RBAC brief, approved 2026-11-16. Step 1 of 3 (next: account fields + password management, then email reset). |
| D-35 | **Account profile and password management.** Migration `0006_account_profile_and_passwords` adds to `app_user`: `full_name`, `email` (unique, stored lower-case), `phone`, `must_change_password`, `session_version`, `password_changed_at`, `created_at` (ERD addition). Accounts created by an Administrator, or whose password an Administrator resets, must choose a new password at the next sign-in (the API refuses everything else until then). Every user can edit their own name/email/phone and change their own password (current password required) on My account. A password change/reset or a deactivation raises `session_version`, which ends all older sessions. Deletion: see D-36. | RBAC brief, approved 2026-11-16. Step 2 of 3 (next: email "forgot password"). |
| D-36 | **Administrators can delete accounts permanently, but deactivation is offered first.** The confirmation dialog recommends deactivating, shows what deletion affects (`GET /api/users/:id/deletion-check`), and offers Deactivate (or Reactivate for an inactive account) as the first choice. `DELETE /api/users/:id` (users.manage) is refused for one's own account, for the last active Administrator, and for accounts that recorded assessments or plan decisions (their history must keep its author, NFR-4); those can only be deactivated. A linked employee record stays and is unlinked. Replaces the "never delete" part of D-35. | Requested 2026-11-16. |

## Proposed (need supervisor validation before or during Step 3)

| ID | Proposal | Reference |
| --- | --- | --- |
| P-01 | A **qualified backup** for process p is an employee with current level ≥ θ (θ = 3, configurable) **and** no active process restriction for p **and**, where p requires certification, certification status `certified`. Development candidacy (E1) is not part of the rule. | Mapping §5.4; FR-25 refinement |
| P-02 | E1 development candidacy is not stored in the database; it is kept only in the provenance file. EMPLOYEE_PROCESS_ELIGIBILITY holds only operational rows (`process_restriction`, `certification`). | Mapping §5 |
| P-03 | Consistency fix to rule C5: the home process never changes a level. The earlier rule (moving an employee so every process has a home employee) is dropped because it could break the coverage states. | Mapping §6.4 |
| P-04 | Consistency fix to rule T7: the generated gaps are 1-2 only. A gap of 3 would need 0→3 (forbidden by D-12) or 1→4 (no rule produces it), so the earlier gap-3 acceptance check is dropped. | Mapping §6.5 |
| P-05 | Coverage-release check (revised; replaces the earlier wording that read qualification as assignment). A rotation of employee e in month m is infeasible if, for any process p other than the destination where e is base-qualified, `CovMonth(p,m)` without e is below `minQualifiedOperators(p)`. This tests the **coverage** reading of "minimum staffing or process coverage" only. It is not a staffing check, and it does not assume e works in p. | Mapping §9.1, cases CV-N1 and CV-P1 |
| P-06 | Shift compatibility is checked between trainer and learner only; PROCESS has no shift field, so rotation shift compatibility is not represented. | Mapping §9.3 |
| P-07 | Configuration with no ERD field uses CONSTRAINT_RULE rows (`constraintType`, `parameterValue`): `qualified_threshold`, `safety_certification` (one row per process), `prerequisite_level`, `availability`, `action_count_limit`, `mentor_level`. | Mapping §9.4 |
| P-08 | Trainer counts in the below-minimum processes are fixed by the scenario table (B1 and B2 one level-4 employee each, B3 none) rather than seeded, so H5 and H6 hold. | Mapping §6.4 C2 |
| P-09 | The provenance file holds identifiers only (no ALWABP times, no O\*NET text, no FYP1 or HICOM content, no personal data, no passwords). | Mapping §10.2 |
| P-10 | Which action types each constraint applies to. Restriction and certification apply to training and rotation. The prerequisite applies to rotation only. `unavailable` blocks both; `partial` allows training and blocks rotation. The coverage release applies to rotation. Shift and mentor checks apply to training. The limit applies at selection. | Mapping §9.1; U-05, U-13, U-14 |
| P-11 | Fixed scenario table: criticality, minimums, process roles (B1 = P06, B2 = P02, B3 = P07, A1 = P03, A2 = P04), designed `CovBase` and level-4 counts. These are synthetic placeholders, not HICOM values. | Mapping §7.3; U-04 |
| P-12 | Hard-constraint fixture: 24 cases in `datasets/fixtures/constraint_cases.csv` with positive and negative controls, chosen by deterministic selection rules, one target constraint per case, all other constraints verified as PASS (V7). The resolved IDs are written by the generator. | Mapping §9.2, §9.3 |
| P-13 | Consistency fix: the restricted set R has exactly one level-3 pair (in P03), so V4 expects naive-count differences only in P03 and P09. The earlier R had two level-3 pairs. | Mapping §7.4; V4 |
| P-14 | Baseline assessments are recorded by test supervisor `app_user` 2, dated 2026-12-31. ROLE 1-3 and test users 1-2 are seeded first. No password is stored in any CSV; `seed.ts` will hash a development password from an environment variable in the seed phase. | Mapping §7.6, §10.4; U-06 |
| P-15 | The Step 3 outputs are the entity CSVs, `provenance.csv`, `constraint_cases.csv`, `assignment_fixture.csv` and `scenario_table.csv`. SCORING_CONFIGURATION is not generated (weights are open, O-02). | Mapping §10.1 |

## Open

- **O-01** Argon2 or bcrypt for password hashing.
- **O-02** HICOM-dependent values stay configurable, unconfirmed placeholders: level definitions, backup threshold (provisionally 3), scoring weights, normalisation, minimum operators, criticality, the hard-constraint set and its parameters.
- **O-03** Dataset licences.
  - Contents of all sources are recorded (`datasets/README.md`, `docs/dataset-audit.md`); `archive.zip` holds only `HRDataset_v14.csv`, which is excluded.
  - **O\*NET: VERIFIED (2026-11-15).** O\*NET 31.0 Database (August 2026), downloaded 2026-11-09 from `https://www.onetcenter.org/dl_files/database/db_31_0_csv/`. Licence: **CC BY 4.0** (`https://www.onetcenter.org/license_db.html`). Version confirmed by Zone.Identifier ADS metadata, SHA-256 comparison against official 31.0 CSVs, and Date-column evidence. Attribution statement in `docs/dataset-license-audit.md` section 6 (also added to `README.md` and `datasets/README.md`). Publishing the 10 O\*NET-SOC codes and 10 Task IDs used as identifiers is permitted under CC BY 4.0 with that attribution.
  - **ALWABP: PERMISSION REQUIRED.** No LICENSE file in `mrpritt/ALWABP`; default copyright applies. Contact Marcus Ritt (`mrpritt@inf.ufrgs.br`) before publishing any derived data. The seed files 10-13 (`competency`, `competency_assessment`, `employee_process_eligibility`, `provenance`) and all fixture CSVs derive from ALWABP rankings and must stay local until permission is received or Plan B (synthetic replacement) is approved. Enforced by `.gitignore` since D-24.
- ~~**O-05**~~ **Partially closed 2026-11-11.** Prisma 6.9.0 is installed with all 19 ERD models, migration `0001_init_erd_19_entities` is applied, CSV seeder and integrity checks pass. Docker Compose file exists but is untested (Docker not available on this system). Prettier and `CODEOWNERS` are still outstanding. `packages/*/tsconfig.json` extended a root `tsconfig.json` that did not exist; it was added 2026-11-11 (D-27).
- **O-06** Dataset mapping questions for the supervisor (`docs/dataset-mapping.md` §13):
  - **U-01** Formal definition of level 0: may a pair be "required, no current skill" (current 0, target > 0)? Not generated until answered (D-12).
  - **U-02** Validate P-01 (qualified backup = level ≥ 3 + no restriction + certified where required).
  - **U-03** Vocabularies:
    - `eligibilityType`: `process_restriction` / `certification`;
    - restriction `status`: `active`;
    - certification `status`: `certified` / `pending` / `not_certified`;
    - `availabilityStatus`: `available` / `partial` / `unavailable`;
    - `shiftIdentifier`: `A` / `B`.
  - **U-04** HICOM placeholders: the 1-5 criticality and need scales; the minimum-operator table (1-2 → 2, 3-4 → 3, 5 → 4); which processes require certification (proposed P05, P09).
  - **U-05** How `partial` availability is treated (proposed: training allowed, rotation blocked).
  - **U-06** Baseline assessments with a seeded test supervisor; `YYYY-MM` horizon 2027-01 to 2027-06; seed `20261110`.
  - **U-08** Should backup risk in the priority score use `CovBase` or `CovMonth` (D-20)? FYP1's "Available Qualified Operators" is undefined. Provisionally, `CovBase` drives backup risk and the scenario, and `CovMonth` is used only by the P-05 check and the V8 report.
  - **U-09** Validate P-05 (minimum-coverage interpretation) and P-06 (trainer–learner shift only).
  - **U-10** Validate P-07 (using CONSTRAINT_RULE for configuration the ERD has no field for). The alternative is a formally approved ERD extension.
  - **U-11** Prerequisites between processes ("process X requires process Y") cannot be represented without extra configuration; only a single global prerequisite level is designed.
  - **U-12** Where the qualified-backup threshold θ is stored: the ERD's SCORING_CONFIGURATION has no field for it (proposed: CONSTRAINT_RULE `qualified_threshold`).
  - **U-13** Whether a training action with `trainerEmployeeId = NULL` (no internal level-4 trainer) is allowed. Case MT-N2 expects FAIL provisionally.
  - **U-14** Does the certification requirement also block **training** into a certification-required process (proposed: yes, for both action types), or only rotation? Case X1-N1 depends on it.
  - **U-15** Source of actual assignment and required headcount for the staffing reading of the minimum-staffing constraint. The ERD has neither field, so it is fixture-only (D-22) until an approved data source or ERD extension exists.
- **O-07** Repository structure conflicts with D-04 and D-09. Commit `2d5dacc` re-added `docs/api/`, `docs/database/`, `docs/deployment/`, `docs/testing/` and `docs/user-guide/` (stub READMEs) and `prompts/`. They have not been removed; the team must decide whether to delete them again or revise D-04 and D-09.
- ~~**O-08**~~ **Closed 2026-11-10.** The CV-N1 blocker (no valid employee in P04's quota) was resolved by Option B, recorded as D-23. Closed because the actual generator completed and all executed checks passed (`docs/stage3-dataset-report.md`).

## Stage 3 implementation decisions (technical, not HICOM policy)

These fill gaps the mapping left open while writing the generator. They do not approve any supervisor-dependent item (U-01 to U-15) and they apply only to the synthetic pilot.

| ID | Decision |
| --- | --- |
| S3-01 | Randomness: named streams `random.Random("20261110/<stream>")` (streams: shift, level4, c3, scope, t2, availability, need, need-events), only `random()` is used, shuffles are Fisher-Yates. Ordering and tie-breaks use exact fractions. Draws are always consumed, so unrelated rule changes do not shift other streams. |
| S3-02 | Sources are read in place: instances from `raw/ALWABP-main.zip` (never extracted); O\*NET files are only checked for the 10 codes and Task IDs. `archive.zip` is not opened. |
| S3-03 | "Seeded 40% level-4": the count is `max(1, round(0.4 × Q))`; members are chosen by a seeded shuffle. "Exactly 1" processes (P02, P06) choose the member the same way. |
| S3-04 | C3: the next 2 or 3 (equal probability) free candidates by rank get level 2; the rest get level 1 (60%) or 0 (40%). Non-candidates get 0. |
| S3-05 | The C3 guard applies to non-restricted pairs, so every employee has a home process. It was not needed in the diagnostic run. |
| S3-06 | Home-process tie-break (C5): highest level, then higher speed index, then lower processId. |
| S3-07 | Scope (T1) order: below-minimum processes, then line neighbours, then all other eligible processes (needed to fill 2 or 3); each by speed index then processId. |
| S3-08 | T3 selects, by speed rank, in-scope non-home pairs at level 1-2; home pairs follow T2; a pair already at level 2 or more that is not selected keeps its level. |
| S3-09 | Slots are resolved in the §9.3 table order, then the remaining restricted pairs (P10 level 2, P01 level 2, P08 level 1, P10 level 1); destination order for CV-N1 and CV-P1 is P01, P08, P10. The one documented fallback (shift override) is logged in `processed/generation_log.json`. |
| S3-10 | CV-P1 requires at least one qualification (reading "qualified only in above-minimum processes" as non-vacuous). |
| S3-11 | The learner of AV-P2 and AV-N2 must be qualified nowhere, because AV-N2 is a rotation case in 2027-02, which is not a clean month. |
| S3-12 | The month-conflict rule is applied as documented: a slot learner is distinct from other slot learners in the same month; slots without a month never conflict, and the same employee may appear in groups with disjoint months. |
| S3-13 | Fixture files use integer database keys only; external codes (EMP-001, P01) stay in `provenance.csv`; fixture reasons use numeric ids. |
| S3-14 | Expected-result convention: coverage-count cases (X1-C, R-C) expect FAIL = "not counted as a qualified backup"; LM-N1 expects FAIL = "the limit binds", LM-P1 expects PASS. |
| S3-15 | `provenance.csv` also holds rows for fixture records (entities `constraint_case`, `scenario_table`, `assignment_*`, `fixture_tonge11_pair`) so every generated record has a unique entry. Key: (entity, db_key). |
| S3-16 | `tonge/11` is a structure-only fixture (k = 8, candidacy and task counts, no processing times). The mapping defines no competency scenario for it, so none is generated. |
| S3-17 | Monthly coverage counts `available` employees only; coverage including `partial` is reported next to it (V8) because U-05 and U-08 are open. |
| S3-18 | `passwordHash` is empty in `app_user.csv`; hashes will come from the seed phase. `ROLE` rows 1-3 and test users 1-2 (administrator, supervisor) are seeded; `SCORING_CONFIGURATION` is not generated (P-15). |
| S3-19 | The export is all-or-nothing: if a documented rule cannot be met, generation stops before any file is written. |

## Stage 5 implementation decisions (Prisma / PostgreSQL)

| ID | Decision |
| --- | --- |
| S5-01 | Prisma 6.9.0 (stable) is used, not Prisma 8 RC. The RC has a completely different CLI (`contract`/`db`/`migration` instead of `validate`/`migrate dev`/`db push`), and is not production-ready. |
| S5-02 | Schema uses `@map()` and `@@map()` for snake_case table/column names. Prisma model fields use camelCase. This matches Prisma conventions while producing the exact FYP1 ERD column names in PostgreSQL. |
| S5-03 | `prisma db push` was used for initial schema deployment (avoids shadow database permission requirement). A baseline migration file (`0001_init_erd_19_entities`) was generated via `prisma migrate diff` and marked as applied with `prisma migrate resolve`. |
| S5-04 | `onDelete` behaviour: `Cascade` for plan-item → plan and constraint-check → candidate-action (children cannot exist without parent). `SetNull` for employee → app_user and assessment → execution_record (optional FKs). `Restrict` for all other FKs (prevent orphaning). |
| S5-05 | Password hashing: bcrypt with 10 salt rounds, from `SEED_PASSWORD` environment variable. No plaintext password in any CSV, log, or committed file. |
| S5-06 | Seed is idempotent: `createMany({ skipDuplicates: true })` ensures re-running produces the same row counts. Verified by running seed twice and checking integrity both times. |
| S5-07 | PostgreSQL identity sequences are advanced past the maximum seeded ID for each table via `setval(pg_get_serial_sequence(...))`, so new application-created rows get IDs above the seed range. |
| S5-08 | The 7 engine-phase entities (ScoringConfiguration, CandidateAction, ActionConstraintCheck, MonthlyPlan, MonthlyPlanItem, SupervisorDecision, ExecutionRecord) are defined in the schema but not seeded. They will be populated by the planning engine in a later stage. |
| S5-09 | `tsx` is used as the TypeScript runner for seed and integrity scripts (ESM-native, no pre-compilation step needed). |
| S5-10 | The `planner` PostgreSQL role requires only `LOGIN` and database ownership — no `CREATEDB` or `SUPERUSER`. Shadow-database creation (needed by `migrate dev`) requires `CREATEDB`, but `db push` + `migrate resolve` avoids it. |

## Stage 5.1 implementation decisions (approved database improvements)

| ID | Decision |
| --- | --- |
| S5.1-01 | A-04 implemented: four nullable `Float` fields added to `CandidateAction` — `gapComponent`, `backupRiskComponent`, `criticalityComponent`, `needComponent` — mapped to `DOUBLE PRECISION` columns. Nullable because the planning engine has not been built yet; the engine must populate them when it creates candidate actions (NFR-2 traceability). |
| S5.1-02 | A-05 implemented: nullable `decidedByUserId` (`Int?`) added to `SupervisorDecision` with FK to `app_user.user_id` (`onDelete: Restrict`). Nullable because decisions may exist before a supervisor acts, and the instruction says "Do not automatically assign decisions to the synthetic supervisor without supporting evidence." |
| S5.1-03 | Reverse relation `supervisorDecisions SupervisorDecision[]` added to `AppUser` to enable `include: { decidedBy: true }` queries. |
| S5.1-04 | Incremental migration `0002_add_score_breakdown_and_decided_by` created via `prisma migrate diff`, applied via `prisma db execute`, tracked via `prisma migrate resolve`. The baseline migration `0001` was not modified. |
| S5.1-05 | Integrity checks updated from 51 to 53: migration consistency now expects 2 migrations and verifies both by name and completion status. |
| S5.1-06 | All 653 seeded records verified unchanged after migration: 53/53 integrity checks pass, 3356/3356 CSV-to-DB field comparisons pass. |
| S5.1-07 | FK transaction tests (all rolled back, zero permanent writes): valid `decidedByUserId` accepted, invalid rejected (P2003), null accepted; score breakdown fields accept both values and null. |
