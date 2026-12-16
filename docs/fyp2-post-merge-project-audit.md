# FYP2 post-merge project audit

**Date:** 2026-11-15  
**Branch:** `main` at `dc8be4f`  
**Scope:** synchronisation with GitHub, full project inspection, integration review.  
**Author:** AI assistant (project audit only; no features implemented, no files modified beyond this report).

---

## A. Git synchronisation

| Item | Value |
| --- | --- |
| Local branch | `main` |
| Local HEAD | `dc8be4f` (Merge pull request #2 from alazab346/frontend-work) |
| Remote `origin/main` HEAD | `dc8be4f` — **identical** |
| Synchronisation method | `git pull --ff-only origin main` (fast-forward, no merge conflicts) |
| Tracked-file equality | `git diff origin/main` returns empty — **all tracked files match** |
| Uncommitted changes | None (`git status`: clean working tree) |
| Stash | Empty |

### Commits merged since the last local `main` (was `2d5dacc`)

| Commit | Author | Description |
| --- | --- | --- |
| `14164cd` | alazab346 | feat(db): add Prisma schema, migrations, seeder and integrity checks |
| `a26eda1` | alazab346 | feat(datasets): add synthetic dataset preparation and validation scripts |
| `f53c14e` | alazab346 | docs: add database ERD, dataset documentation, stage reports and README setup |
| `e7c9e6a` | alazab346 | docs: verify O\*NET 31.0 licensing and attribution |
| `8b4977d` | Mohammed Khaled Alazab | Merge pull request #1 from alazab346/feature/fyp2-dataset-database |
| `67e223e` | iABUSAMI | feat(web): frontend modules, motion and workspace config |
| `dc8be4f` | iABUSAMI | Merge pull request #2 from alazab346/frontend-work |

PR #1 was our dataset + database work (4 commits). PR #2 was the teammate's frontend work (1 commit + merge).

### Protected local-only files (confirmed present, not tracked by Git)

| Path | Status |
| --- | --- |
| `.env` | Exists, unchanged |
| `datasets/raw/` | 6 O\*NET CSVs + `ALWABP-main.zip` + `archive.zip` |
| `datasets/seed/` | 13 CSV files (12 entity + `provenance.csv`) |
| `datasets/fixtures/` | 6 CSV files |
| `datasets/processed/` | `coverage_monthly.csv`, `generation_log.json`, `validation_results.json`, `stage4_verification.json` |
| `fyp1-files/` | FYP1 report PDF |
| `FYP1_REQUIREMENTS_SUMMARY.md` | Present (git-ignored) |
| PostgreSQL database `planner` | Not touched (53/53 integrity checks pass) |

---

## B. Current project structure

```
.
├── apps/
│   ├── web/                      React 19 + Vite 8 + TypeScript 6 frontend (102 source files)
│   │   ├── src/api/              API client + mock server + mock planner + TanStack Query hooks
│   │   ├── src/app/              Router + routes config (17 page routes)
│   │   ├── src/auth/             AuthProvider, RequireAuth (mock session-based)
│   │   ├── src/components/       Reusable UI: layout, competency, CRUD kit, dashboard, motion, 19 shadcn/ui primitives
│   │   ├── src/features/         Feature modules: admin-settings, competency, execution, gaps, master-data, me, planning, reports
│   │   ├── src/lib/              Utilities: competency, format, motion, period, utils
│   │   └── src/pages/            Dashboard, Login, Register, NotFound, Placeholder
│   └── api/                      Express 5 backend (4 source files: config, app, index, health route)
├── packages/
│   ├── shared/                   194 lines of domain types (all 19 ERD entities + SessionUser + enums)
│   └── planner-engine/           Empty export (placeholder for the planning algorithm)
├── prisma/
│   ├── schema.prisma             19-entity model (FYP1 ERD + Stage 5.1)
│   ├── migrations/               0001_init_erd_19_entities + 0002_add_score_breakdown_and_decided_by
│   ├── seed.ts                   CSV seeder (653 rows, 12 tables)
│   └── check-integrity.ts        53 read-only checks
├── datasets/
│   ├── scripts/                  15 Python modules (synthetic dataset pipeline)
│   ├── raw/                      Original downloads (local only)
│   ├── seed/                     Generated seed CSVs (local only)
│   ├── fixtures/                 Test fixture CSVs (local only)
│   └── processed/                Generation logs (local only)
├── docs/                         TECH_STACK, requirements, architecture, decisions, ERD, stage reports, licence audit, dataset docs
├── .github/workflows/ci.yml     CI: shared build → lint → web build → api build
├── docker-compose.yml            Optional PostgreSQL (untested)
└── configuration files           package.json, pnpm-workspace.yaml, tsconfig.json, .env.example, .gitignore, AGENTS.md (now docs/ENGINEERING_RULES.md), CLAUDE.md (not distributed)
```

---

## C. Feature implementation status

| FYP1 requirement | Feature | Status | Evidence |
| --- | --- | --- | --- |
| FR-1, FR-2, FR-3 | User account management (CRUD, roles) | **PARTIAL** | `UsersPage.tsx`, `UserDialog.tsx` — UI complete against mock data; no real API or auth backend |
| FR-4 | Role-based access control | **PARTIAL** | `RequireAuth.tsx` guards routes client-side; no server-side enforcement |
| FR-5 to FR-10 | Master data (departments, employees, processes, workstations, min operators, criticality) | **PARTIAL** | `MasterDataPage.tsx` with 4 tabs — UI complete against mock data; no real API |
| FR-11, FR-12 | Employee self-service profile | **PARTIAL** | `MyProfilePage.tsx`, `MyOverviewPage.tsx` — UI against mock data |
| FR-13, FR-14 | Employee competency view | **PARTIAL** | `MyCompetenciesPage.tsx` — UI against mock data |
| FR-15 | Employee development actions | **PARTIAL** | `MyActionsPage.tsx` — UI against mock data |
| FR-16 | Employee progress history | **PARTIAL** | `MyProgressPage.tsx` — UI against mock data |
| FR-17 | Own-record restriction | **PARTIAL** | Client-side route guard only |
| FR-18, FR-19, FR-20, FR-41 | Competency matrix / skill heatmap | **PARTIAL** | `CompetencyMatrixPage.tsx`, `SkillHeatmap.tsx` — full UI with colour-scaled grid, tooltips, sorting; mock data only |
| FR-21, FR-22 | Competency assessments | **PARTIAL** | `AssessmentsPage.tsx`, `AssessmentDialog.tsx` — create/list UI; mock data |
| FR-23, FR-24, FR-25, FR-42, FR-43 | Skill gaps and backup risk | **PARTIAL** | `GapsPage.tsx` with `TrainingGapsTab` and `BackupRiskTab` — UI complete; mock data |
| FR-26 | Operational need | **PARTIAL** | `OperationalNeedPage.tsx` — CRUD UI; mock data |
| FR-27, FR-28 | Scoring configuration | **PARTIAL** | `ScoringPage.tsx` — weight sliders with live total, normalisation picker; mock data |
| FR-29, FR-31–FR-38, FR-44 | Monthly planning (generate, review, approve, modify, reject) | **PARTIAL** | `PlanningPage.tsx`, `RecommendationsTable.tsx`, `ItemDialogs.tsx`, `ExcludedCard.tsx` — full supervisor workflow UI with mock planner; no real engine |
| FR-30 | Constraint rules | **PARTIAL** | `ConstraintsPage.tsx` with 3 tabs (rules, availability, eligibility) — UI complete; mock data |
| FR-39, FR-40 | Execution and reassessment | **PARTIAL** | `ExecutionPage.tsx` — status updates and reassessment UI; mock data |
| FR-41–FR-45 | Reports (heatmap, gaps, progress, recommendations, printable) | **PARTIAL** | `ReportsPage.tsx`, `HeatmapReport`, `ProgressTab`, `RecommendationsReport`, `PrintReportPage` (A4 with pagination) — UI complete; mock data |
| — | Database schema (19 tables) | **COMPLETE** | `prisma/schema.prisma`, 2 migrations, 53 integrity checks all pass |
| — | Synthetic dataset pipeline | **COMPLETE** | 15 Python modules, V1–V10 validation, 653 seeded rows |
| — | O\*NET 31.0 licensing | **COMPLETE** | Verified CC BY 4.0; attribution in README, datasets/README, licence audit doc |
| — | Planning engine (`packages/planner-engine`) | **NOT STARTED** | Empty export; mock planner in frontend only |
| — | Backend REST API | **NOT STARTED** | Only `GET /api/health` exists |
| — | Server-side authentication | **NOT STARTED** | No JWT, no argon2/bcrypt middleware, no login endpoint |
| — | Tests (Vitest, Supertest, RTL, Playwright) | **NOT STARTED** | No test files exist |

---

## D. Frontend review (teammate's work — commit `67e223e`)

### Newly installed packages

| Package | Purpose |
| --- | --- |
| `react-router` 8.5.1 | Client-side routing |
| `@tanstack/react-query` 5.107.1 | Server-state management |
| `tailwindcss` 4.3.5 + `@tailwindcss/vite` | Utility-first CSS |
| `radix-ui` 1.8.1 + `shadcn` 4.23.0 | Accessible UI primitives |
| `react-hook-form` 7.91.0 + `@hookform/resolvers` + `zod` 4.6.7 | Form handling and validation |
| `recharts` 3.10.1 | Charting library |
| `gsap` 3.15.1 + `@gsap/react` | Animation (page transitions, staggered reveals) |
| `lenis` 1.3.27 | Smooth scrolling |
| `lucide-react` 1.71.0 | Icons |
| `sonner` 2.0.8 | Toast notifications |
| `next-themes` 0.4.6 | Theme provider (dark mode support) |
| `class-variance-authority`, `clsx`, `tailwind-merge` | Style composition utilities |

### Architecture

- **17 routed pages**, all with role guards via `RequireAuth`. Three roles: Administrator, Supervisor, Employee.
- **Mock backend** (`src/api/mock/server.ts`, 793 lines): full in-memory CRUD for all entities. Mirrors future REST endpoints so pages will only need the `src/api/` layer changed when the real API exists.
- **Mock planner** (`src/api/mock/planning.ts`, 734 lines): implements the FYP1 planning method (weighted priority score → hard-constraint filter → greedy selection) as a UI preview. Not the tested engine — that belongs in `packages/planner-engine`.
- **TanStack Query hooks** (`src/api/queries.ts`): all reads and mutations go through typed hooks that call the mock server. Switching to a real API means changing the `queryFn` implementations.
- **Shared types**: the web app imports `@job-planner/shared` for all entity types, enums and `SessionUser`. This ensures frontend types stay in sync with the Prisma schema.
- **Layout**: sidebar with role-filtered navigation, top bar with user menu and API status badge, responsive design with Tailwind 4.

### Implemented pages (all using mock data)

| Page | Path | Role | Key features |
| --- | --- | --- | --- |
| Dashboard | `/` | Admin/Supervisor | Metric cards, coverage table, workflow steps, gap table with sorting |
| User accounts | `/admin/users` | Administrator | User list with role badges, create/edit dialogs, deactivation |
| Master data | `/admin/master-data` | Administrator | 4 tabs (departments, employees, processes, workstations), CRUD dialogs with Zod validation |
| Operational need | `/admin/operational-need` | Administrator | Period-filtered need levels per process, editable |
| Scoring configuration | `/admin/scoring` | Administrator | Weight sliders (sum-to-1 validation), normalisation method, version history |
| Constraint rules | `/admin/constraints` | Administrator | 3 tabs (rules, availability, eligibility), CRUD |
| Competency matrix | `/competency` | Supervisor | Skill heatmap (current/target/gap modes), click-to-edit dialog |
| Assessments | `/assessments` | Supervisor | Assessment list, create dialog with employee/process/level pickers |
| Gaps & backup risk | `/gaps` | Supervisor | 2 tabs: training gaps per employee, backup-risk coverage per process |
| Monthly planning | `/planning` | Supervisor | Generate plan, recommendations table with approve/modify/reject, excluded-candidate cards, score breakdown, constraint check results |
| Execution | `/execution` | Supervisor | Period-filtered execution tracking, status updates, reassessment |
| Reports | `/reports` | Admin/Supervisor | Heatmap, recommendations, progress tabs; printable A4 report page at `/reports/print` |
| Employee overview | `/me` | Employee | Personal metric cards, assigned actions, competency summary |
| Profile | `/me/profile` | Employee | Contact info view/edit |
| My competencies | `/me/competencies` | Employee | Own levels per process, gap indicators |
| My actions | `/me/actions` | Employee | Assigned development actions |
| My progress | `/me/progress` | Employee | Assessment history chart (Recharts), timeline |

### What is real versus mock

| Real | Mock |
| --- | --- |
| UI rendering, routing, role guards, form validation | All data (entities, competencies, plans, assessments) |
| `GET /api/health` call and API status badge | Auth (login stores session in `sessionStorage`; no JWT) |
| Shared types from `@job-planner/shared` | Planning algorithm (runs in browser, not tested engine) |
| Tailwind styling, shadcn components, animations | CRUD operations (in-memory, reset on page reload) |

### Lint and build results

| Check | Result |
| --- | --- |
| ESLint | 0 errors, 4 warnings (React Hook Form `watch()` memoisation — cosmetic, non-blocking) |
| Vite production build | **PASS** (2,891 modules, 7.26s; 1 chunk warning at 1,480 KB — needs code-splitting later) |
| TypeScript | No errors |

---

## E. Backend review

### Current state

The Express 5 backend (`apps/api/`) has **4 source files**:

| File | Purpose |
| --- | --- |
| `src/config.ts` | Loads `PORT` from `.env` |
| `src/app.ts` | Express app with CORS and JSON middleware |
| `src/index.ts` | Server startup |
| `src/routes/health.ts` | `GET /api/health` → `{ status: "ok", message: "..." }` |

### What is missing (all NOT STARTED)

- REST endpoints for every entity (departments, employees, processes, workstations, competencies, assessments, availability, eligibility, operational need, scoring config, constraint rules, candidate actions, plans, decisions, execution records)
- Prisma client integration (the Express app does not import `@prisma/client`)
- Authentication: no login/register endpoint, no JWT generation, no bcrypt/argon2 password verification
- Authorization middleware: no role checks on routes
- Validation middleware (Zod)
- Error handling middleware
- Planning-engine integration

### Build result

| Check | Result |
| --- | --- |
| `tsc` | **PASS** (compiles with no errors) |

---

## F. Database review

### Prisma schema: 19 entities confirmed

Role, AppUser, Department, Employee, Process, Workstation, Competency, CompetencyAssessment, OperationalNeed, ScoringConfiguration, ConstraintRule, EmployeeAvailability, EmployeeProcessEligibility, CandidateAction, ActionConstraintCheck, MonthlyPlan, MonthlyPlanItem, SupervisorDecision, ExecutionRecord.

### Stage 5.1 additions confirmed

- `CandidateAction`: `gapComponent`, `backupRiskComponent`, `criticalityComponent`, `needComponent` (4 nullable `Float` columns)
- `SupervisorDecision`: `decidedByUserId` (nullable FK to `app_user`)

### Migrations

| Migration | Status |
| --- | --- |
| `0001_init_erd_19_entities` | Applied, finished |
| `0002_add_score_breakdown_and_decided_by` | Applied, finished |

### Integrity check

```
TOTAL: 53 checks, 53 PASS, 0 FAIL
All integrity checks passed.
```

Row counts: 3 roles, 2 users, 1 department, 19 employees, 10 processes, 10 workstations, 190 competencies, 190 assessments, 114 availability, 60 operational need, 44 eligibility, 10 constraint rules = **653 rows**.

Qualified coverage: `[3, 2, 3, 3, 5, 2, 1, 5, 5, 4]` — 3 below, 2 at, 5 above minimum.

### Schema validation

```
The schema at prisma/schema.prisma is valid 🚀
```

---

## G. Integration review

### What is connected

| Connection | Status | Notes |
| --- | --- | --- |
| `packages/shared` → `apps/web` | **Working** | Web app imports `@job-planner/shared` for all types; CI builds shared first |
| Frontend routing → feature pages | **Working** | 17 pages routed with role guards |
| Frontend → mock backend | **Working** | TanStack Query hooks call `src/api/mock/server.ts` |
| Frontend → real API | **Minimal** | Only `GET /api/health` is called (API status badge) |
| Real API → PostgreSQL | **Not connected** | Express app does not import Prisma client |
| Real API → `packages/shared` | **Not connected** | API does not import shared types |
| `packages/planner-engine` → anything | **Not connected** | Empty; mock planner lives in frontend |

### Mock data vs database data

The frontend mock data (`src/api/mock/data.ts`) uses a **smaller, different dataset** from the PostgreSQL seed:

| Item | Mock (frontend) | Database (Prisma seed) |
| --- | --- | --- |
| Employees | 8 (named, e.g. "Ahmad Faiz") | 19 ("Operator 01"–"Operator 19") |
| Processes | 4 (Welding, CNC, Quality, Assembly) | 10 (from O\*NET-mapped grouping) |
| Workstations | 5 | 10 |
| Competency rows | 32 (8×4) | 190 (19×10) |
| Coverage scenario | Illustrative (60%, 35%, 85%, 100%) | Designed 3/2/5 coverage states |

This is expected: the mock data was designed for UI development. When the backend API is built, the frontend will switch from mock to real endpoints and display the actual 19-employee, 10-process dataset.

### Integration blockers

1. **No backend API endpoints** — the frontend has 40+ mock API functions that need corresponding Express routes.
2. **No Prisma client in the API** — the Express app has no database connection.
3. **No server-side auth** — login works only in the browser mock; JWT and password hashing are not implemented.
4. **`isActive` and `dataOrigin` fields in shared types** — these exist in `@job-planner/shared` types (e.g. `Department.isActive`, `Employee.dataOrigin`) but **not** in the Prisma schema. The mock data uses them. These fields will need either a schema migration or removal from the shared types before integration.
5. **`employeeContacts`** — the mock has phone/email fields not in the ERD; needs a schema decision before FR-11 can be real.
6. **Scoring configuration** — mock uses the same structure as the Prisma schema; this should integrate cleanly.
7. **Planning engine** — the mock planner in the frontend implements the FYP1 algorithm but is not the tested, deterministic engine. `packages/planner-engine` is empty.

---

## H. Validation results

| Command | Result | Notes |
| --- | --- | --- |
| `pnpm install --frozen-lockfile` | **PASS** | 315 packages installed in 2m 23s |
| `pnpm --filter "./packages/*" build` | **PASS** | Both `shared` and `planner-engine` compile |
| `pnpm --filter web lint` | **PASS** (4 warnings) | React Hook Form `watch()` memoisation warnings — non-blocking |
| `pnpm --filter web build` | **PASS** | 2,891 modules, 84 KB CSS + 1,481 KB JS (code-split later) |
| `pnpm --filter api build` | **PASS** | Clean TypeScript compilation |
| `pnpm prisma validate` | **PASS** | "The schema at prisma/schema.prisma is valid" |
| `pnpm db:check` | **PASS** (53/53) | All row counts, FKs, vocabs, migrations, coverage verified |
| Tests (Vitest, etc.) | **NOT EXECUTED** | No test files exist in the project |
| `pnpm db:seed` | **NOT EXECUTED** | Not run (would modify database; not needed) |
| `pnpm db:migrate` | **NOT EXECUTED** | Not run (no new migrations; would need CREATEDB) |

---

## I. Local versus GitHub comparison

| Check | Result |
| --- | --- |
| Local `main` HEAD | `dc8be4f` |
| `origin/main` HEAD | `dc8be4f` |
| `git diff origin/main` | Empty — **all tracked files are identical** |
| Uncommitted changes | None |
| Untracked files (expected) | None in tracked directories |
| Local-only files | `.env`, `datasets/raw/*`, `datasets/seed/*`, `datasets/fixtures/*`, `datasets/processed/*`, `fyp1-files/*`, `FYP1_REQUIREMENTS_SUMMARY.md` — all expected and git-ignored |
| Missing remote commits | None |
| Duplicate files or implementations | Older components (`App.tsx`, `Coverage.tsx`, `Metric.tsx`, `Sidebar.tsx`, `hooks/useApiHealth.ts`) are superseded by the new layout/features but still present (dead code) |

**The tracked checkout matches GitHub `main` exactly.** The local-only files (datasets, `.env`, FYP1 PDF) are private/ignored by design and are not a synchronisation issue. This audit report (`docs/fyp2-post-merge-project-audit.md`) is the only new local file and is untracked.

---

## J. Next development priorities

Recommended order, considering ownership (Abdalfatah: datasets/engine, Mohammed: backend, Muhib: frontend):

| Priority | Task | Owner | Dependencies | Notes |
| --- | --- | --- | --- | --- |
| **1** | **Agree on backend approach** | Team | None | The frontend mock layer is designed for easy swap. Confirm Express 5 + Prisma, or evaluate alternatives. The existing Express skeleton and Prisma schema assume this stack. |
| **2** | **Build backend REST API** | Mohammed | Priority 1 | Implement CRUD endpoints for all 19 entities, matching the mock server's function signatures. Import `@prisma/client`, connect to PostgreSQL. Start with master-data reads (`/api/departments`, `/api/employees`, etc.) so the frontend can switch from mock. |
| **3** | **Implement server-side auth** | Mohammed | Priority 2 | JWT + bcrypt/argon2 login, role middleware, own-record check for Employee role. Replace the frontend's mock auth. |
| **4** | **Resolve shared-type discrepancies** | Mohammed + Muhib | Priority 2 | Add `isActive` and `dataOrigin` to the Prisma schema (requires a new migration and decision log entry), or remove them from `@job-planner/shared` and the mock data. Also decide on `employeeContacts` (FR-11). |
| **5** | **Build the planning engine** | Abdalfatah | Priority 2 | Implement `packages/planner-engine` with the FYP1 algorithm: gap, coverage, score, constraints, selection. Write Vitest tests against the designed fixture cases (24 constraint cases, assignment fixture). |
| **6** | **Connect frontend to real API** | Muhib | Priorities 2, 3 | Change `src/api/queries.ts` to call real endpoints instead of mock functions. The hooks stay; only the `queryFn` implementations change. |
| **7** | **ALWABP licensing** | Abdalfatah | None (parallel) | Send the drafted email to Prof. Marcus Ritt. Set a deadline. If no response, approve Plan B (synthetic replacement). |
| **8** | **Clean up dead code** | Muhib | None (parallel) | Remove `App.tsx`, `Coverage.tsx`, `Metric.tsx`, `Sidebar.tsx`, `hooks/useApiHealth.ts` (superseded by the new layout). |
| **9** | **Code-splitting** | Muhib | Priority 6 | The 1.5 MB JS bundle needs `React.lazy()` / dynamic imports for route-level code splitting. |
| **10** | **Testing** | Team | Priorities 2, 5 | Vitest for engine and API unit tests; React Testing Library for components; Supertest for integration; optionally Playwright for E2E. |

### Restrictions to preserve

- Do not modify the FYP1 ERD without approval and a new migration.
- Do not implement ML, genetic algorithms or solver-based optimisation (out of scope).
- Do not commit datasets, `.env` or FYP1 files.
- Keep all pilot data labelled as synthetic.
- Maintain the O\*NET CC BY 4.0 attribution.
- Do not publish ALWABP-derived data until permission is received.

---

*End of audit. No features were implemented, no files were modified (beyond this report), no database changes were made, and nothing was committed or pushed.*
