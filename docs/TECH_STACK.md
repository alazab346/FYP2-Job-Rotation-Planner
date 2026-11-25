# TECH_STACK.md: Job Rotation & Multi-Skill Development Planner

Reference for developers and coding agents (Claude Code, Codex). Follow this file when generating or editing code.

## 1. Project in brief

Web-based decision-support planner for one HICOM Engineering pilot area. It turns an **Employee x Process skill matrix** (levels 0-4, current and target) into **ranked, constraint-checked monthly training and job-rotation recommendations**. A supervisor approves, modifies or rejects each one. Roles: Administrator, Supervisor, Employee.

Pipeline: skill matrix -> skill gap + backup risk -> priority score -> hard-constraint filter -> greedy selection -> supervisor decision -> execution/reassessment -> updated matrix.

Data: synthetic, provisional pilot dataset (real HICOM data replaces it later without schema changes).

## 2. Languages

| Language | Used for |
| --- | --- |
| TypeScript (strict) | Front end, back end, planning engine, shared types |
| SQL (PostgreSQL) | Schema, migrations, reporting queries |
| Python 3 | Data preparation only: cleaning, processing, seed generation (not part of the running app) |

## 3. Stack

| Layer | Technology |
| --- | --- |
| Front end | React, Vite, React Router |
| UI | Tailwind CSS, shadcn/ui |
| Server state | TanStack Query |
| Forms / validation | React Hook Form, Zod |
| Charts | Recharts (heatmap = custom colour-scaled grid) |
| Back end | Node.js (current LTS), Express |
| API | REST + JSON, documented in OpenAPI (`docs/openapi.yaml`) |
| ORM / migrations | Prisma |
| Database | PostgreSQL |
| Auth | argon2 or bcrypt password hashing; JWT in httpOnly cookie |
| Authorisation | Role middleware (Administrator, Supervisor, Employee) + own-record check |
| Planning engine | Plain TypeScript package (no ML, no solver) |

## 4. Python data preparation (`datasets/`)

- Libraries: pandas, numpy, Faker (optional). Dependencies in `datasets/requirements.txt`; use a virtual environment (`datasets/.venv`).
- Inputs (raw files git-ignored in `datasets/raw/`): O*NET database (CSV), ALWABP benchmark instances.
- Steps: inspect -> clean (missing, duplicates, ranges) -> build employee x process matrix (levels 0-4) -> generate employees, targets, availability, eligibility, operational need -> write CSVs to `datasets/seed/`.
- Use a **fixed random seed** so every developer gets identical data.
- Python only writes CSV. `prisma/seed.ts` loads the CSVs into PostgreSQL in dependency order.
- Record every generated row as synthetic (`data_origin = synthetic`) in the provenance file in `datasets/seed/`, not as a database column (decision D-13 in `docs/decisions.md`).

## 5. Testing

| Scope | Tool |
| --- | --- |
| Unit (engine, API logic, components) | Vitest |
| API | Supertest |
| React components | React Testing Library |
| End-to-end (optional, 1-2 flows) | Playwright |
| Python data scripts | pytest (optional) |

First test to write: the worked example (to be added to `docs/decisions.md`) (3 employees x 3 processes) against the engine.

## 6. Tooling

Git + GitHub, GitHub Actions (lint, type check, test, build on every PR), pnpm workspaces, ESLint, Prettier, Docker Compose (local PostgreSQL), VS Code, DBeaver or pgAdmin, Bruno or Postman.

Hosting (demo): static host for web (Vercel / Netlify / Cloudflare Pages), web service for API (Render / Railway / Fly.io), managed PostgreSQL (Neon / Supabase). Check free-tier limits first.

## 7. Folder structure (current)

```text
job-rotation-planner/
├─ apps/
│  ├─ web/                React app: src/api, components, hooks, pages
│  └─ api/                Express app: src/config.ts, app.ts, index.ts, routes, middleware, services, tests
├─ packages/
│  ├─ shared/             TypeScript types + Zod schemas used by every package
│  └─ planner-engine/     gap.ts, coverage.ts, score.ts, constraints.ts, select.ts, tests
├─ prisma/                schema.prisma, migrations/, seed.ts
├─ datasets/              original downloads (untouched), raw/, processed/, seed/ and fixtures/ (all git-ignored, local only: D-24), scripts/ (Python, tracked)
├─ fyp1-files/            FYP1 report PDF (git-ignored reference)
├─ docs/                  TECH_STACK.md, requirements.md, architecture.md, decisions.md, openapi.yaml (to create)
├─ tests/e2e/             Playwright (optional)
├─ .github/               workflows/ci.yml (exists), CODEOWNERS (to create)
├─ docker-compose.yml     (to create)
├─ .env.example
└─ package.json, pnpm-workspace.yaml, pnpm-lock.yaml
```

Differences from the original plan: the data folder is `datasets/` (not `data/`; existing files must not move; see `docs/decisions.md` D-02), and `TECH_STACK.md` lives in `docs/`.

## 8. Core domain rules (do not break)

- Levels: 0 not required, 1 basic knowledge, 2 works with support, 3 works independently, 4 independent and can train others. Qualified-backup level = 3 (configurable).
- `SkillGap = max(0, Target - Current)`
- `CoverageDeficit = max(0, RequiredQualified - AvailableQualified)`
- `Priority = w1*Gap' + w2*BackupRisk' + w3*Criticality' + w4*Need'` (all factors normalised to 0-1; weights come from `scoring_configuration`, never hard-coded).
- Skill gap and coverage are **calculated, not stored**.
- Engine = pure, deterministic functions. No database or web imports inside `packages/planner-engine`. Tie-break: priority desc, gap desc, criticality desc, employee id asc.
- Every candidate stores a score breakdown and its constraint-check results (traceability).
- A supervisor modification never overwrites the original `candidate_action`; modified actions are re-checked against all hard constraints.
- Current level changes only through a supervisor assessment (insert `competency_assessment` + update `competency.current_level` in one transaction).
- Role checks run on the server; an Employee can read only their own records.
- Out of scope: ML, genetic algorithms, solver-based optimisation, HRM/payroll, MES/ERP, IoT, mobile apps.

## 9. Conventions

- Branches: `main` (demo-ready), `develop` (integration), `feature/<area>-<name>`. Squash-merge PRs into `develop`.
- Commits: Conventional Commits (`feat(engine): ...`, `fix(api): ...`, `test:`, `docs:`, `chore:`).
- Shared types and Zod schemas live in `packages/shared`; change them in small, separate PRs.
- Secrets only in `.env` (never committed); commit `.env.example`.
- Database table names are snake_case; `app_user` (not `user`, a reserved word).

## 10. Commands

```bash
# pnpm 12.18.0: run `corepack enable` once if pnpm is missing
pnpm install
docker compose up -d   # not available yet
pnpm prisma migrate dev  # not available yet
pnpm prisma db seed      # not available yet
pnpm dev                 # API http://localhost:4000 + web http://localhost:5173
pnpm lint                # frontend lint (as CI)
pnpm build               # web then api (as CI)
pnpm test                # no tests yet

# Python data prep
python -m venv datasets/.venv
datasets/.venv/bin/pip install -r datasets/requirements.txt      # Windows: datasets\.venv\Scripts\pip
```

## 11. Environment variables (`.env.example`)

```bash
DATABASE_URL=postgresql://planner:<db-password>@localhost:5432/planner
POSTGRES_PASSWORD=<db-password>        # docker-compose.yml only
JWT_SECRET=<long-random-secret>
PORT=4000
VITE_API_URL=http://localhost:4000/api
SEED_PASSWORD=<dev-seed-password>      # hashed by prisma/seed.ts for the test accounts
# APP_REFERENCE_DATE=2027-02-15       # optional, local demonstrations only; refused in production (decisions X-15)
```

## 12. Current implementation status (2026-11-09)

Sections 1-11 describe the target stack and rules. This section records what exists.

| Area | Installed today |
| --- | --- |
| Front end | React 19, Vite 8, TypeScript 6, ESLint 10. Not yet: React Router, Tailwind, shadcn/ui, TanStack Query, React Hook Form + Zod, Recharts |
| Back end | Node.js, Express 5, cors, dotenv, tsx (dev), TypeScript 6. Not yet: Prisma, Zod, argon2/bcrypt, JWT |
| Tooling | pnpm 12.18.0 workspaces (esbuild build approved), GitHub Actions CI on Node 22 (frontend lint, frontend build, backend build) |
| Not installed | PostgreSQL/Prisma, auth, Vitest, Supertest, React Testing Library, Playwright, Prettier, Docker Compose, Python scripts, OpenAPI file |

Implemented endpoints: `GET /` and `GET /api/health`. Default ports: API 4000, web 5173. `VITE_API_URL` is read from the root `.env` (Vite `envDir`). Root scripts: `pnpm dev`, `pnpm lint`, `pnpm build`, `pnpm test` (runs each package's `test` script if present; none yet).
