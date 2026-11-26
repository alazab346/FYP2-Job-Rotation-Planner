# Decisions

Log of architectural decisions and assumptions. The worked example (3 employees x 3 processes) that TECH_STACK.md expects is recorded in [Worked example](#worked-example-fyp1-table-31) and is the first engine test (`packages/planner-engine/test/worked-example.test.ts`).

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
| D-37 | **"Forgot password" by email.** New dependency `nodemailer` (API) and a **Mailpit** container in `docker-compose.yml` that catches development emails (inbox http://localhost:8025, ports bound to 127.0.0.1). Migration `0007_password_reset_tokens`. `POST /api/auth/forgot-password` always answers the same, before any lookup, so it cannot reveal which emails exist; tokens are 32 random bytes, stored only as a SHA-256 hash, single-use, valid 5 minutes, and a new request cancels older links. The link carries the token in the URL fragment (`/reset-password#token=…`), which browsers never send to servers. A successful reset signs the account out everywhere. SMTP settings: `SMTP_HOST`, `SMTP_PORT`, `SMTP_USER`, `SMTP_PASSWORD`, `SMTP_SECURE`, `MAIL_FROM`. | RBAC brief, approved 2026-11-16 ("Also email forgot password"). Step 3 of 3. |
| D-38 | **UI colour scheme: DRB-HICOM FYP palette v2.0** (Primary `#1E293B`, Interactive `#0EA5E9`, Success `#10B981`, Warning `#F59E0B`, Critical `#C8102E`, Background `#F8FAFC`). The exact colours are used for fills, highlights, focus rings, icons and the navigation; where text sits on a colour or is coloured, a deeper shade of the same hue keeps WCAG AA 4.5:1 (buttons `#0369A1`, success text `#047857`, warning text `#B45309`; every pair checked). Critical (red) and success (green) stay separate roles. Heatmap levels use a blue ramp derived from the interactive colour; chart series use 600-shades (≥ 3:1). All colours are variables in `apps/web/src/index.css`. | Team palette, 2026-11-17. Trial on `feature/palette-v2`; revert by not merging. |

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
- **O-09** Mentor capacity. Provisional default of **2** learners per trainer per planning month (academic assumption, pending HICOM confirmation), configurable through the `mentor_capacity` constraint rule (S-02, S-05). The `planner` database does not contain the row yet: inserting it awaits approval (S-04). Monthly capacity is not simultaneous-session capacity; overlapping session times are not validated.
- **O-10** Per-employee monthly action limit. Not in FYP1 or the database (`action_count_limit` is the plan-level H7 cap). Only the conflict rules of E-07 apply per employee. The mock planner's former per-employee limit was removed in the Phase 1 review (R-03).
- **O-11** Action-type policy: whether rotation should be preferred over training when both are feasible (E-06), and whether one employee may receive several training actions in one month. Both are provisional engine choices pending HICOM ("action-generation rules remain configurable", FYP1 §3.1).
- **O-12** ~~Admin settings labels use the mock vocabulary.~~ Resolved in the Phase 1 review (R-01 to R-03).
- **O-14** ~~Safety-critical rules missing or switched off.~~ Resolved: the preview fails closed (S-01).
- **O-13** ~~Pages still on mock data in API mode.~~ Resolved in Phase 3: the dashboard, execution, progress, reports, print report and employee self-service pages read the real API (X-11, X-12). Mock mode keeps its demonstration data.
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

## Worked example (FYP1 Table 3.1)

The first engine test. Levels are FYP1 Table 3.1 (synthetic, illustrative). Process parameters, operational need and weights are synthetic test values chosen for this example (weights = the D-31 development placeholder), not HICOM data. Everyone is `available` on shift A in 2027-01; no restriction or certification applies; θ = 3, prerequisite 2, mentor level 4, monthly limit 3.

| Employee | A (min 2, crit 3, need 3) | B (min 2, crit 5, need 4) | C (min 1, crit 2, need 2) |
| --- | --- | --- | --- |
| E1 | 3/4 (gap 1) | 2/3 (gap 1) | 0/0 |
| E2 | 4/4 | 1/3 (gap 2) | 2/3 (gap 1) |
| E3 | 2/3 (gap 1) | 3/3 | 1/2 (gap 1) |

1. **Gaps.** 6 open gaps, 7 levels in total.
2. **Coverage (level ≥ 3).** CovBase A = 2 (E1, E2, at minimum), B = 1 (E3, below), C = 0 (below). Deficits 0 / 1 / 1.
3. **Min–max over the six gaps.** Gap 1 → 0 and gap 2 → 1. Deficit 0 → 0 and 1 → 1. Criticality 2 → 0, 3 → 1/3, 5 → 1. Need 2 → 0, 3 → 0.5, 4 → 1.
4. **Scores (0.35 / 0.30 / 0.20 / 0.15).**

   | Gap | Score |
   | --- | --- |
   | E2-B | 0.35 + 0.30 + 0.20 + 0.15 = **1.000** |
   | E1-B | 0.30 + 0.20 + 0.15 = **0.650** |
   | E2-C, E3-C | 0.30 each = **0.300** |
   | E1-A, E3-A | 0.0667 + 0.075 = **0.141667** each |

   Ties are broken by gap, then criticality, then employee id. The ranking is therefore E2-B, E1-B, E2-C, E3-C, E1-A, E3-A, with rotation before training within each pair.
5. **Feasibility.**
   - E2-B rotation fails H2 (1 < 2) and H4 (A would drop to 1 < 2).
   - Every training in B or C fails H6 (no level-4 trainer).
   - E1-B and E2-C rotations fail H4 (A would drop to 1).
   - E3-C rotation fails H2 and H4 (B would drop to 0).
   - E3-A rotation fails H4.
   - Feasible: E1-A rotation (only base-qualified in A, the destination), E1-A training with E2, and E3-A training with E2.
6. **Greedy selection.**
   1. E1-A rotation is selected.
   2. E1-A training is rejected: another action for the same gap is already selected.
   3. E3-A training with E2 is selected.

   Result: 2 selected; the limit of 3 is not reached. Summary: 12 candidates, 3 feasible, 9 rejected at feasibility, 1 rejected at selection.

The three highest-priority gaps are all infeasible. This shows that a high score never overrides a hard constraint.

## Phase 1 planning-engine decisions (provisional, 2026-11-22)

Technical choices made while implementing `packages/planner-engine`. They do not answer any supervisor-dependent item (U-01 to U-15). Business-dependent ones are marked provisional and listed again under Open (O-09 to O-13).

| ID | Decision |
| --- | --- |
| E-01 | **Independent engine.** `packages/planner-engine` has its own typed input and output and imports nothing from Prisma, Express, React, HTTP or the environment. The API (`apps/api/src/services`) reads PostgreSQL, interprets CONSTRAINT_RULE rows into a typed `RuleConfig` and calls the engine. The in-browser mock does the same from the mock tables (`apps/web/src/api/mock/engine.ts`). |
| E-02 | **Scoring factors.** The FYP1 factors are skill gap, backup risk, process criticality and operational need (§3.1, FR-28). There is no "readiness" factor. They map one-to-one to `weightGap`, `weightBackupRisk`, `weightCriticality` and `weightNeed`. |
| E-03 | **Backup risk.** The raw factor is `max(0, minQualifiedOperators − CovBase)` of the destination process (U-08 provisional), normalised like the other factors. FYP1 leaves this mapping configurable. |
| E-04 | **Normalisation (FR-28).** `min_max` runs over the period's plannable gaps; with zero variance the factor is 1 if the common value is above 0, else 0. `max_scale` divides by the scale maximum: gap 4, criticality 5, need 5 (U-04 placeholders), backup risk = the largest active minimum. A missing operational need is reported as raw `null`, normalises to 0 and raises a warning. |
| E-05 | **Ranking.** Scores are rounded to 6 decimals before ranking so that equal scores tie exactly. Tie-break: AGENTS.md rule 5 (priority desc, gap desc, criticality desc, employee id asc), then process id asc, then rotation before training. |
| E-06 | **Candidates (provisional, O-11).** Every plannable gap produces a training candidate and a job-rotation candidate with the same score. At most one action is selected per employee–process pair. Rotation is tried first ("job rotation is considered when the employee meets the necessary conditions for exposure", FYP1 §3.1); training is the fallback. |
| E-07 | **Conflicts (provisional, O-10).** A selected rotation releases the employee for the period (mapping §6 B), so they cannot also be a learner or trainer in another selected action. An employee already committed as learner or trainer is not released for rotation. Several training actions per employee are allowed, subject to H7. |
| E-08 | **Greedy selection (FR-33).** One pass in rank order re-checks the state-dependent rules at each step: H4 against CovMonth without already-released employees, and H6 with trainer re-assignment and optional capacity. The ranking is fixed and each selection only tightens the constraints, so this equals repeatedly choosing the highest-ranked action that is still feasible. H7 stops selection at `action_count_limit`. |
| E-09 | **Trainer assignment (H5, H6).** The pool is level ≥ `mentor_level`, unrestricted and certified where required. A usable trainer is `available` (not partial), not released and under capacity. The pick prefers the learner's shift, then the lowest employee id. "No qualifying trainer" fails H6 (U-13). |
| E-10 | **Conservative missing data.** No availability record fails H3 and does not count toward CovMonth. Several rows for one employee in a period use the most restrictive status, with the shift treated as unknown. An unknown status counts as not available. A missing certification record where certification is required counts as not certified. An unknown shift fails H5. |
| E-11 | **Level 0 and assessments.** Current 0 with target > 0 is reported and flagged but not planned while U-01 is open (`level0Policy = exclude`; `include` is supported). An in-scope level without an assessment is flagged `not_assessed`. A pair with no competency row is reported as missing, not as level 0. |
| E-12 | **Scoring version.** The version in force for a period is the newest `effectiveDate` on or before the period's first day, ties by highest `configId`. If none applies, the preview returns 422 with the earliest effective date. |
| E-13 | **Rule interpretation (P-07).** *Superseded in part by S-01 for essential rules.* A missing or inactive conditional rule (certification, monthly limit) is not enforced and raises a warning; `qualified_threshold` falls back to the provisional level 3. A malformed parameter returns 422 rather than a guessed value. An unrecognised `availability` parameter means partial availability blocks both action types. Duplicate single-valued rules use the lowest constraintId (with a warning), and unknown rule types raise a warning. `action_count_limit` is the plan-level H7 cap ("development capacity/action limit for the planning period", FYP1 §3.1). |
| E-14 | **Coverage output.** The at-risk flag (FR-25) uses CovBase (D-20). CovMonth is shown next to it, counting `available` only (S3-17), with partial, unavailable and missing counts. The per-shift breakdown is informational only, because processes have no shift (P-06). |
| E-15 | **Workspace wiring.** The engine's `exports` point to `dist/`; `apps/api` and `apps/web` depend on it (`workspace:*`, 2 lockfile link entries, no downloads). The root `build` and `dev` scripts build the packages first, as CI already does. |
| E-16 | **API (read-only).** `GET /api/analysis/skill-gaps` and `GET /api/analysis/coverage/:period` require `gaps.view`; `GET /api/planning/preview/:period` requires `planning.view`. The routes never write to the database. Engine or configuration errors return 422 with a safe message. |
| E-17 | **Frontend.** The gap and backup-risk tabs use the engine reports in both modes (mock mode runs the engine in the browser). In API mode the planning page is a read-only preview; mock mode keeps the earlier mock generate/decide workflow. |

**Mock planner versus the documented intent.** `apps/web/src/api/mock/planning.ts` was not used as a reference. It differs from the documents in five ways:
1. It ignores restrictions and certification in coverage (P-01).
2. It derives backup risk from monthly availability (D-20, U-08).
3. It blocks training for `partial` availability (U-05).
4. It requires certification on rotation into every process, not only the configured ones.
5. It used its own rule vocabulary, including a per-employee limit (O-10). Since R-03 it reads the documented rule types and has no per-employee limit.

It remains only for the mock-mode workflow demonstration.

**Validation on the seeded database (read-only, 2026-11-22).**
- CovBase = [3,2,3,3,5,2,1,5,5,4] and the naive count = [3,2,4,3,5,2,1,5,6,4] (V3, V4).
- CovMonth(2027-01) equals CovBase (D-21).
- All 24 cases in `datasets/fixtures/constraint_cases.csv` give the expected result with the isolation rule.
- The 2027-01 preview selects 3 of 108 candidates (limit 3) in under 10 ms. Workflow tables were unchanged.

## Phase 1 final review (2026-11-22)

| ID | Change |
|---|---|
| R-01 | `constraintMeta.ts` now labels every documented CONSTRAINT_RULE type (with its H1–H7 id). `action_count_limit` is described as the plan-level monthly cap, and the `safety_certification` parameter as a process id. |
| R-02 | Rules without a parameter (`process_restriction`, `minimum_coverage`, `shift_compatibility`) can be edited: the dialog no longer requires a parameter value for them, matching the API (empty parameter is stored as null). |
| R-03 | Mock data, the mock planner and the mock engine adapter use the documented rule types. The mock certification list comes from the `safety_certification` rows, and the mock-only per-employee limit was removed (O-10). |
| R-04 | The shared dialog is capped to the viewport height and scrolls; the planning preview detail dialog keeps its title and close button fixed and scrolls only its body. |

## Phase 1 safety-policy decisions (approved 2026-11-22, provisional for the academic pilot)

| ID | Decision |
|---|---|
| S-01 | **Fail closed.** `GET /api/planning/preview/:period` returns 422 with an actionable message, and no recommendations, when an essential hard constraint is missing, switched off or invalid. The engine also refuses to run if H1–H6 are not active (this protects mock mode and any other caller). Disabled rules are never silently enforced, and missing ones are never silently skipped. Errors name the rule and the fix and contain no database detail. Gap and coverage analysis (`gaps.view`) stay available; they only warn. |
| S-02 | **Mentor capacity.** Maximum learners per trainer per planning month. Default **2** (`PROVISIONAL_MENTOR_CAPACITY`, academic assumption pending HICOM; the first approved value of 1 was superseded on 2026-11-23). It counts all selected training actions in the monthly plan, is re-checked after every greedy selection, and a trainer already at capacity is skipped for the next-best trainer, or the candidate is rejected (H6, "constraint after selection"). Configurable through the `mentor_capacity` rule: whole number 1–1000, validated in the Constraint Rules form and by `PATCH /api/constraint-rules/:id` (400); an invalid or switched-off stored value makes the preview return 422; a missing rule uses 2 with a warning. This is a monthly count, **not** a limit on simultaneous training sessions; session times are not modelled or validated. The engine accepts any capacity, or `null` for unlimited. |
| S-03 | **Conflicts.** Unchanged from E-07: a trainer who has taken a learner is committed and cannot be released for rotation; a released employee cannot train others. |
| S-04 | **Real-database change, awaiting explicit approval (not executed).** No schema migration is needed (`constraint_type` is free text). One data row is needed so the capacity is editable in the Constraint Rules screen. Inspected 2026-11-23 (read-only): `constraint_rule` holds ids 1–10, no `mentor_capacity` row, sequence at 10 (the insert would receive id 11, no duplicate). A verified backup was taken first: `d:\All my projectsyp-backups\planner_pre-mentor-capacity_20261123_001900.dump` (custom format; contains 10 `constraint_rule` rows and 19 employees). Idempotent statement: `INSERT INTO constraint_rule (constraint_type, description, parameter_value, is_active) SELECT 'mentor_capacity', 'Maximum learners per trainer per planning month (provisional; pending HICOM confirmation)', '2', true WHERE NOT EXISTS (SELECT 1 FROM constraint_rule WHERE constraint_type = 'mentor_capacity');` Until it is applied, `pnpm db:check` reports 4 expected failures (rule count 11, total seed rows 655, constraint_rule sequence 11 and the `mentor_capacity` rule), all caused by the missing row, because the seed fixture and checker already expect the new row. |

**Which constraints are essential.**

| Constraint | Treatment |
|---|---|
| H1 process restriction | Essential |
| H2 prerequisite level | Essential (rotation) |
| H3 availability (parameter `partial:training_only` or `partial:blocked`) | Essential |
| H4 minimum coverage | Essential |
| H5 shift compatibility | Essential |
| H6 `mentor_level` | Essential |
| H1 certification (`safety_certification`, one row per process) | Conditional per process. No rows is allowed (warning). A switched-off row or an invalid process id returns 422. |
| H6 `mentor_capacity` | Optional (default 2, provisional); invalid or switched off returns 422 |
| H7 `action_count_limit` | Optional; absent or off means no monthly cap (warning) |
| `qualified_threshold` | Missing uses the provisional level 3 (warning); an invalid value returns 422 |

| ID | Change (2026-11-23, trainer capacity configurable) |
|---|---|
| S-05 | `mentor_capacity` added to the dataset generator (`datasets/scripts/config.py`), the seed CSV and provenance (CR-11), the dataset validator count (11), `prisma/check-integrity.ts` (count 11 plus a check that exactly one valid `mentor_capacity` rule exists) and `docs/dataset-mapping.md` §9.5. The seed CSVs are gitignored local data; the tracked generator config is the durable source. The mock-mode rule list has the same row with value 2. |

## Phase 2 monthly plan workflow (2026-11-23)

FYP1 basis: a monthly recommendation is a proposal; the Supervisor may approve, modify or reject each item; a modification is recorded separately from the original Candidate Action and re-checked against all applicable hard constraints, returning to Supervisor review if it fails (FR-34 to FR-38, §3.1, activity diagram §3.4.2). Items marked *provisional* are technical choices, not HICOM policy.

| ID | Decision |
|---|---|
| W-01 | **Reused entities.** `monthly_plan` (one saved plan version for a period), `candidate_action` (every engine candidate, never changed afterwards), `action_constraint_check` (pass/fail of each H-rule mapped to its CONSTRAINT_RULE row), `monthly_plan_item` (one recommended action and its effective version) and `supervisor_decision` (decision history). No new tables. Migration `0010_monthly_plan_workflow` adds columns and indexes only (W-12). |
| W-02 | **Plan states.** `draft` (saved, no decision) → `in_review` (set by the first decision) → `finalized` (decisions locked; ready for Phase 3 execution). A replaced draft becomes `superseded` and is kept. There is no plan-level rejection: rejecting every item and finalising records an empty month. A finalised plan cannot be reopened in Phase 2. |
| W-03 | **Item states.** `pending`, `approved`, `modified`, `rejected`, `needs_review`. `needs_review` means an approval or modification failed revalidation (FR-36). While the plan is not finalised, the Supervisor may change a decision; every change appends a new history row (W-06). |
| W-04 | **Generation (planning.generate).** `POST /api/monthly-plans` runs the engine on the current data (fail-closed rules as in S-01) and saves the plan, all candidates with their evidence (score breakdown, H1–H7 results, explanation, selection outcome, levels at generation) and the selected items, in one transaction. The scoring version is `monthly_plan.config_id`; the creator is `generated_by_user_id`. Nothing is approved automatically. |
| W-05 | **One active plan per period.** `active_period` equals the period while a plan is not superseded and is unique, so the database refuses a second active plan; an advisory lock serialises generation per period. A draft can be regenerated only with `replaceDraft: true` and only while it has no decisions; a plan under review or finalised is never regenerated (409). |
| W-06 | **Decision history.** The unique index on `supervisor_decision.candidate_action_id` is dropped so each decision is a new row (decision, actor, time, justification, requested action type and trainer, revalidation result). Values: `approved`, `modified`, `rejected`, `returned_for_review`. Rows are never updated or deleted. |
| W-07 | **Reasons.** Rejecting and modifying require a reason of at least 10 characters (provisional); approval may omit it. |
| W-08 | **Modifications.** Permitted planning details are the action type (training ↔ job rotation) and, for training, the trainer; the employee, process and period cannot change. The original candidate is never modified (FR-37); the effective action is on `monthly_plan_item` (`effective_action_type`, `effective_trainer_employee_id`, `modification_notes`). A "modification" identical to the original is refused (approve instead). Without a trainer, the engine chooses one as in selection. |
| W-09 | **Revalidation.** Approvals and modifications are re-checked with the engine's `revalidateActions` (same constraint modules as selection, fail-closed configuration) against the current availability, competencies, eligibility and rules, replaying the plan's other accepted items first in selection order, so trainer capacity, minimum coverage, rotation/trainer conflicts (E-07) and H7 count the whole plan. Earlier accepted items are treated as committed even if they no longer pass. A failure records `returned_for_review` and sets the item to `needs_review`; a configuration problem returns 422 and changes nothing. Rejections are not re-checked. |
| W-10 | **Concurrency.** Every decision and finalisation locks the plan row (`SELECT … FOR UPDATE`), so decisions on one plan are serialised and capacity checks see each other. Each item and plan carries a `version`; requests send `expectedVersion` and receive 409 when the data changed since it was loaded. |
| W-11 | **Finalisation (planning.decide).** Allowed only from `in_review` with no `pending` or `needs_review` item. The accepted items are revalidated together; if any fails, nothing changes and the 409 names the actions to review again. Records `finalized_at` and `finalized_by_user_id`. |
| W-12 | **Migration 0010** (additive): `monthly_plan` + `generated_by_user_id`, `active_period` (unique), `version`, `updated_at`, `finalized_at`, `finalized_by_user_id`, index on `planning_period`; `candidate_action` + `monthly_plan_id`, `priority_rank`, `current_level`, `target_level`, `evidence` (JSONB), index (`monthly_plan_id`, `priority_rank`); `monthly_plan_item` + `effective_trainer_employee_id`, `status` (default `pending`), `selection_order`, `version`, `updated_at`, unique (`monthly_plan_id`, `candidate_action_id`); `supervisor_decision` + `modified_trainer_employee_id`, `revalidation` (JSONB), index (`candidate_action_id`, `decided_at`), and the one-decision unique index dropped. New foreign keys use RESTRICT, so accounts that generated or finalised plans count as having plan history and can only be deactivated. |

**API contracts.** `packages/shared` holds the saved-plan response types used by the web app; `apps/api/src/services/monthly-plan-types.ts` mirrors them because the API does not depend on `@job-planner/shared` (adding that workspace dependency would need a `pnpm install`). The route tests assert the response shapes.

**Mock mode.** The in-browser demo workflow (`api/mock/planning.ts`) is unchanged; saved plans exist only in API mode.


**W-13 (browser-test finding, 2026-11-23).** In the `planner_smoke` browser test, Operator 15's approved job rotation showed "Needs review" with an H6 trainer message. Cause: the tester used Modify on row #1 (Operator 15, rotation) and chose Training. Mechanical assembly has no employee at level 4+, so the requested training correctly fails H6 (U-13), exactly as the engine already rejected that training candidate at generation (rank 14: H6 fail; the rotation candidate, rank 13, has H6 not applicable). Per FR-36 and the activity diagram, a failed modification returns the item to Supervisor review. Because the item had been approved, that status change withdrew its approval; the approval stays in the append-only history and the effective action stays job rotation. Nothing else changed: the failed change on Operator 01 (H2) and the rejection of Operator 16 touched only their own items (item versions confirm it). The row showed the failed *requested* action's reason next to the unchanged effective action, which read as if the rotation failed H6. The UI now says "The requested change to Training failed the re-check: … The recommended action is still Job rotation.", warns in the Modify dialog when the engine already rejected that alternative at generation, and notes in the message when an approval was withdrawn. No rule or workflow logic changed. **Open question for HICOM/supervisor:** should a failed modification of an *approved* item keep the existing approval instead of withdrawing it? Current behaviour follows FR-36 literally and is the more conservative choice.


**W-14 (final review, 2026-11-23).**
- **Administrator view access (amends the default grants of D-34).** Default grants are now: `planning.view` for Administrator and Supervisor; `planning.generate` and `planning.decide` for Supervisor only; Employee none of the three. The Administrator can see saved plans, the live preview and decision history (consistent with the Administrator's existing view access to master data, the dashboard and reports) but can never save a plan or record a decision. This was set by hand through Roles & permissions during the browser test and is now reproducible by a fresh setup. Grants are written only when `role_permission` is empty, so existing databases (including the real `planner`) are not changed; an Administrator who wants the same access there enables `planning.view` on Roles & permissions. Server-side RBAC is unchanged: every route still checks its own permission, and tests prove an Administrator with only `planning.view` gets 403 on generate, decide and finalise. The mock-mode grants and buttons follow the same rule.
- **Technical debt: duplicated response types.** The API cannot import `@job-planner/shared` without changing the shared package's exports (TypeScript sources outside the API's `rootDir`) or the API build layout. `apps/api/src/services/monthly-plan-types.ts` therefore mirrors the saved-plan types, and a test (`monthly-plan-types.sync.test.ts`) fails if the two copies differ. Removing the copy needs a shared package that ships compiled declarations, like the engine.
- **Pre-existing, unrelated drift.** `prisma migrate diff` between each live database and `schema.prisma` shows only a rename of one over-long index name on `employee_availability` (introduced by migration 0009; identical on `planner`, `planner_smoke` and `planner_test`). It is cosmetic and was left alone.
- **Finalised plans** are protected by the application under a row lock and by the unique `active_period` index (a new plan for the period cannot be created); there is no database trigger, so direct SQL edits are not blocked.
## Phase 3 execution, reassessment and analytics (2026-11-24)

FYP1 basis: the Supervisor records execution status and a competency reassessment after an approved or revalidated action (FR-39); gaps, coverage and backup risk are recalculated after a competency update (FR-40); competency levels change only after a supervisor-approved reassessment (§1); the employee sees their own assigned actions and status but cannot change anything (FR-20, FR-21); a progress dashboard tracks development over time (FR-45). Items marked *provisional* are technical choices pending HICOM confirmation.

| ID | Decision |
|---|---|
| X-01 | **What can be executed.** Only `approved` or `modified` items of a `finalized` plan. Pending, needs-review and rejected items, drafts, plans under review and superseded plans cannot be executed. A Supervisor (`execution.manage`) explicitly starts tracking an item; nothing is created or completed automatically. One execution record per plan item (unique `monthly_plan_item_id`); `decision_id` points to the item's latest accepting decision for traceability. Executions follow the effective action and trainer of the item. |
| X-02 | **Status vocabulary (provisional).** `scheduled` (tracked, not started), `in_progress`, `completed` (the action took place), `not_completed` (cancelled before starting, or started and not achieved). Cancellation is `not_completed` from `scheduled` (shown as "Cancel"). |
| X-03 | **Transitions (provisional).** scheduled → in_progress, completed or not_completed; in_progress → completed or not_completed; completed → in_progress (re-open, only before a reassessment); not_completed → scheduled (re-open). Same-status and other changes are refused (409). Completing a scheduled action directly sets the start date to the completion date. |
| X-04 | **Dates and reasons (provisional).** Start and completion dates are real dates, not in the future, completion on or after the start; the planned date may be any real date. Dates are not tied to the plan month (no scheduling rules were invented). Not completing and re-opening need a reason of at least 10 characters. Evidence is a text note (no file storage, X-12). |
| X-05 | **History and concurrency.** Every creation, status change, detail update and reassessment appends an `execution_event` row (who, when, from/to status, effective date, remarks); rows are never changed. Each change locks the execution record (`SELECT … FOR UPDATE`) and checks `expectedVersion` (409 when stale). |
| X-06 | **Reassessment is separate from completion.** Completing an action never changes a competency level. The level changes only through a recorded assessment by a user with `competency.assess` (and `execution.manage` for a linked reassessment). The assessed level is whatever was observed: it may rise, stay or fall (0–4). |
| X-07 | **Linked reassessment rules.** The execution must be `completed`, belong to the same employee and process as the assessment, and not be reassessed already. The date must be on or after the completion date, not in the future, and on or after the competency's newest assessment (a back-dated reassessment would not decide the current level, so it is refused). The general `POST /api/assessments` enforces the same rules whenever an `executionRecordId` is sent, and also requires `execution.manage`. Assessment, current level, execution version and the "reassessed" event are written in one transaction. |
| X-08 | **One reassessment per execution (provisional).** Unique index on `competency_assessment.execution_record_id`. Ordinary assessments (no link) are unaffected; further assessments of the same competency remain possible without a link. |
| X-09 | **Later planning.** Planning reads `competency.current_level`, so the next preview or draft uses the reassessed level. Saved plans keep their generation-time levels and evidence. The reassessment outcome compares the assessed level with the level at plan generation: improved, unchanged or lower. |
| X-10 | **Employee visibility (provisional).** `GET /api/me/actions` shows the employee's own accepted actions of finalised plans only, with execution status and reassessed level. Approved items of plans that are still under review are not shown, because the Supervisor can still change them. |
| X-11 | **Analytics.** `GET /api/analytics/overview` (`dashboard.view`): counts only, no employee names; gaps and coverage come from the engine (`analyseSkillGaps`, `analyseCoverage`), identical to the analysis endpoints. `GET /api/analytics/progress` (`reports.view`, at most 24 months): month-end levels are reconstructed from the assessment history and evaluated by the engine; months before the first assessment are omitted. Targets, restrictions, certifications, the threshold and process minimums are today's values (not stored historically), and coverage is baseline coverage; the response lists these limitations. |
| X-12 | **Self-service profile and evidence.** The employee profile shows the employee record and the account's own email and phone (D-35); no contact fields were added. `PATCH /api/me/profile` updates only the own account. Evidence is text only; file attachments need storage and scanning and are not implemented. |
| X-13 | **Security additions.** State-changing requests whose `Origin` differs from `WEB_ORIGIN`, or that a browser marks `Sec-Fetch-Site: cross-site`, are refused (CSRF defence in depth next to SameSite=Lax and the CORS allow-list). Accounts that recorded execution events count as having plan history for deletion (D-36). |
| X-14 | **Synthetic timeline (resolved by X-15).** The seeded baseline assessments are dated 2026-12-31 and the seeded horizon is 2027-01 to 2027-06. Assessment and execution dates may not be after the business date, and a linked reassessment must be the newest assessment (X-07), so before 2026-12-31 no seeded competency could be reassessed. Re-dating the baseline would break the official seed, its provenance and the integrity checks; relaxing the rules would weaken validation. X-15 fixes this without either. |

**Migration 0011** (`0011_execution_tracking_reassessment`, additive): `execution_record` + `monthly_plan_item_id` (unique), `scheduled_date`, `started_date`, `evidence_note`, `created_by_user_id`, `updated_by_user_id`, `version`, `created_at`, `updated_at`, index on `execution_status`; new append-only `execution_event`; `competency_assessment` + `remarks` and a unique index on `execution_record_id`. The new NOT NULL columns require an empty `execution_record` table, which the migration checks first (it stops with nothing changed otherwise).


**X-15 Demonstration reference date (2026-11-24).**
- **Why.** The synthetic data describes a timeline that starts in the future (baseline 2026-12-31, plans for 2027-01 to 2027-06). With the real date (2026-11-24) the "not in the future" and "newest assessment" rules, which must stay, make the January 2027 execution and reassessment impossible to exercise. A configurable business date lets the whole seeded horizon be run in order, reproducibly, without changing the official seed, the baseline dates, the scoring configuration, availability, operational needs or any validation rule.
- **How it works.** The server variable `APP_REFERENCE_DATE=YYYY-MM-DD` (optional) sets the *business date*. `apps/api/src/lib/business-date.ts` validates it (strict format, real calendar date) and `lib/dates.ts todayIso()` returns it, otherwise the real local date. The API checks it at start-up (`config.ts`): an invalid value, or any value when `NODE_ENV=production`, stops the API; a valid one logs a "DEMONSTRATION MODE" warning. It is read only from the server environment, never from a request (tests send it as a header, query and body field and it is ignored).
- **What uses the business date** (and only this): the "not after the business date" check of assessment, reassessment, start and completion dates; the default start or completion date of an execution change; the default end month of the progress report; and, in the browser, the default planning month, the month selector (`upcomingPeriods`), date-input limits and defaults, and the report's "Generated" date. `GET /api/planning-settings` returns `businessDate` and `demonstrationMode`, which the app reads before the first page renders (`BusinessDateGate`); the browser never chooses the date. While it is active a "Demonstration mode" notice shows on every page.
- **What keeps the real clock.** JWT issue and expiry and the session cookie; password-reset tokens and their expiry; rate limiting; `passwordChangedAt`; every audit or creation timestamp (`generated_at`, `finalized_at`, `decided_at`, execution `created_at`/`updated_at`, `execution_event.recorded_at`); database defaults; logs. The planning engine does not read the clock at all, so previews, scores, H1–H7 and saved plans are identical with and without the option (tested for January and February 2027).
- **Business date vs audit time.** An execution completed "on 2027-01-29" in demonstration mode is stored with that effective date, while the row's `created_at` and its event's `recorded_at` are the real time of entry (2026). Reports that show effective dates show the demonstration timeline.
- **Enable (local demonstration only).** Add `APP_REFERENCE_DATE=2027-02-15` to the environment of the API process, not to a shared or production environment. The isolated smoke launcher (`fyp-smoke/smoke.mjs`, outside the repository) sets it for its own processes only, defaulting to `2027-02-15` (override with `SMOKE_REFERENCE_DATE`, or `off`). The repository `.env` does not contain it and the normal development server runs on the real date.
- **Disable.** Remove the variable (or, in the smoke launcher, `SMOKE_REFERENCE_DATE=off`) and restart the API.
- **Why production rejects it.** A fixed business date would let users record future-dated assessments and executions, and would hide the real calendar from every date check; it is only meaningful for synthetic academic data. Refusing to start is safer than ignoring the value silently.
- **Reproducible January 2027.** With `2027-02-15`: start and complete the January actions on dates in January (on or after the plan month), reassess on or after the completion date and the 2026-12-31 baseline (for example 2027-02-01), then plan February 2027 (partial and unavailable staff) on the reassessed levels. Advancing the date month by month (restart the API with a later date) walks the rest of the seeded horizon. Dates before the baseline are still refused.

## Pre-PR cleanup: RBAC policy, CI, repository hygiene (2026-11-25)

- **Approved role policy (defaults unchanged, now tested).** Administrator: users, role assignments, authorised settings and master data, and read-only planning, dashboard and reports; no execution, no assessments or reassessments, no plan generation or decisions. Supervisor: planning, decisions, execution, assessments and reassessments, gaps, dashboard and reports; no user accounts or role assignments. Employee: `self.view` only. The catalogue in `apps/api/src/lib/permissions.ts` already matched this. `rbac-defaults.test.ts` now states the policy independently and checks both the default grants and real endpoint enforcement under them. A user has exactly one role (no per-user grants), so a role-level difference is the only way to deviate from the policy.
- **Existing databases keep their grants.** Default grants are written only when `role_permission` is empty (D-34, W-14), so a database whose grants were edited, or that predates a new permission key such as `execution.manage`, is not changed by an upgrade. Aligning an existing database is a deliberate, reviewed change through Roles & permissions (or a narrowly scoped SQL change). The audit found `planner` missing `planning.view` for the Administrator and giving the Supervisor `settings.manage`. A possible later improvement: additively grant a *new* key to its default roles on the first start that sees it.
- **CI now runs the tests.** The workflow starts a throwaway PostgreSQL 17 container named `planner_test`, passes it as `TEST_DATABASE_URL` (used by `apps/api/vitest.config.ts` only when set; `test-setup.ts` still refuses any database not called `planner_test`), applies the migrations, and runs the engine, web and API tests besides the existing lint and builds. The session secret is generated per run and masked; no `.env` and no real data are involved. It could not be executed locally: the first pull-request run is its real test.
- **Seeds refuse production.** `prisma/seed.ts` and `prisma/seed-dev.ts` create synthetic `test-*` accounts and now stop when `NODE_ENV=production`. The web app's mock sign-in accounts exist only when the app is built with `VITE_AUTH_MODE=mock` (the default is the real API).
- **Repository hygiene.** `.vscode/` and `.claude/settings.local.json` are ignored entirely (the previous rule kept `.vscode/settings.json` trackable). `.gitattributes` normalises text files to LF in the repository and marks binaries; the index was already all LF, so nothing is renormalised.

## Phase 4A production readiness (2026-11-25)

- **Public self-registration is off by default** (owner policy). `POST /api/auth/register` answers 404 unless `ALLOW_SELF_REGISTRATION=true`; the web app asks `GET /api/auth/options` and fails closed. This turns FR-4's public registration into an opt-in.
- **Configuration fails fast** (`loadConfig`): production requires an https `WEB_ORIGIN`, `DATABASE_URL` and a strong `JWT_SECRET`; `TRUST_PROXY` is a hop count only; `APP_REFERENCE_DATE` stays refused.
- **Security headers implemented in-house** (about 20 lines) instead of adding `helmet`, to avoid a new dependency; the web app's headers and CSP are generated at build time into `dist/_headers`.
- **Mock sign-in cannot reach a production bundle**: the build refuses `VITE_AUTH_MODE=mock` (unless `ALLOW_MOCK_BUILD=true` for an offline demo), the demo password is injected only into mock builds, and `scripts/check-web-bundle.mjs` verifies the output.
- **Health split**: liveness (`/api/health`, `/api/health/live`) never touches the database; readiness (`/api/health/ready`) does, with a 2 s limit. Metrics only with a bearer token.
- **Oversized request bodies return 413** (they returned 500).
- **No new migrations, no schema change, no new runtime dependency.** Details: [docs/operations/](operations/README.md).

## Final security review before online staging (2026-11-26)

- **First Administrator:** `bootstrapAdministrator` (`apps/api/src/lib/bootstrap-admin.ts`, CLI `scripts/bootstrap-admin.ts`) creates the three roles and default grants on an empty database and one Administrator who must change the password; it refuses when an active Administrator exists and runs in one advisory-locked transaction. No default credentials; registration stays off; seeds stay refused in production. `ensurePermissions` can now run inside a caller's transaction (behaviour unchanged otherwise).
- **Per-user API limit:** 600 requests/minute per signed-in user (per IP without a session), in memory, bounded, health endpoints excluded (`API_RATE_LIMIT_PER_MINUTE`, minimum 60 in production, off by default only under `NODE_ENV=test`).
- **Offline mock builds isolated:** written to `dist-offline-demo/`, refused into any `dist` folder, no API origin in their CSP, visible banner.
- **Printable report fix:** a refused data source (e.g. the Administrator role without competency/gap permissions) is reported instead of crashing the page.
- **Logout revocation (R-03) not implemented:** true per-session revocation needs a persistent session store (new table, migration). Owner decision requested; alternatives in the final review report.

- **Persistent sessions (R-03, option A approved by the owner):** per-device `user_session` rows keyed by SHA-256 of a random secret carried in the JWT (`sid`); logout revokes one device; password change/reset and deactivation revoke all. Migration `0012_user_session` (in `prisma/migrations/`) was applied to `planner_test` only on 2026-11-27 after owner approval; `planner` and `planner_smoke` still need their own approval. Without the table the API runs in legacy mode outside production and refuses to start in production. Details: [docs/operations/SESSIONS.md](operations/SESSIONS.md).
