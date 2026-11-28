# Job Rotation & Multi-Skill Development Planner

FYP2 project (CCC3013, Group 12). A web-based decision-support planner for one HICOM Engineering pilot area. It converts an Employee × Process competency matrix (levels 0–4, current and target) into ranked, constraint-checked monthly training and job-rotation recommendations that a supervisor approves, modifies or rejects.

> **Status: application skeleton and database layer.** The Express API (health route) and the React dashboard shell run locally. The PostgreSQL schema (19 tables), two migrations, a seeder and an integrity checker are implemented. Authentication, the planning engine and real dashboard data are **not implemented yet** (see [Implementation status](#implementation-status)).

## Objectives (FYP1 §1.3)

1. Centralise employee competency data using a five-level skill matrix.
2. Prioritise development needs using skill gaps, backup risk, process criticality and operational need.
3. Implement a web-based planner that generates monthly training and job-rotation recommendations.

Pipeline: skill matrix → skill gap + backup risk → priority score → hard-constraint filter → greedy selection → supervisor decision → execution/reassessment → updated matrix. Roles: Administrator, Supervisor, Employee. No machine learning. Scope exclusions are in [AGENTS.md](AGENTS.md) §1.

## Technology stack

Full detail and rules: [docs/TECH_STACK.md](docs/TECH_STACK.md).

| Layer | Technology |
| --- | --- |
| Front end | React 19, Vite 8, TypeScript 6, ESLint 10 (`apps/web`) |
| Back end | Node.js, Express 5, TypeScript 6 (`apps/api`) |
| Database | PostgreSQL, Prisma 6.9.0 (schema, migrations, client) |
| Database scripts | `tsx` (TypeScript runner), `bcrypt` (seed account hashing), `dotenv` |
| Dataset pipeline | Python 3 (`datasets/scripts/`); pinned packages in `datasets/requirements.txt` (numpy, pandas, ...) |
| Tooling | pnpm 12.18.0 workspaces, GitHub Actions CI on Node 22 |

## Project structure

```text
.
├─ apps/
│  ├─ web/                    React 19 + Vite + TypeScript front end
│  └─ api/                    Express 5 + TypeScript back end
├─ packages/
│  ├─ shared/                 shared types + Zod schemas            (empty)
│  └─ planner-engine/         pure TypeScript planning engine       (empty)
├─ prisma/
│  ├─ schema.prisma           19-entity data model (FYP1 ERD + two approved Stage 5.1 additions)
│  ├─ migrations/             0001_init_erd_19_entities, 0002_add_score_breakdown_and_decided_by
│  ├─ seed.ts                 CSV seeder (needs datasets/seed/, see below)
│  └─ check-integrity.ts      53 read-only database checks
├─ datasets/                   pipeline scripts (tracked); raw/, processed/, seed/, fixtures/ are local only
├─ docs/                       TECH_STACK, requirements, architecture, decisions, stage reports, erd/
├─ tests/e2e/                  end-to-end tests                      (empty)
├─ .github/workflows/ci.yml    CI: frontend lint, frontend build, backend build
├─ docker-compose.yml          optional local PostgreSQL (untested, see below)
├─ AGENTS.md  CLAUDE.md        rules for AI coding agents
├─ .env.example                environment variable names (placeholders only)
└─ package.json  pnpm-workspace.yaml  pnpm-lock.yaml  tsconfig.json
```

## Who owns what

| Member | Area |
| --- | --- |
| Abdalfatah | Repository and CI, datasets, planning engine (`packages/planner-engine`) |
| Mohammed | Backend API, Prisma schema and migrations, auth and role middleware (`apps/api`, `prisma/`) |
| Muhib | Frontend, dashboard, role-based screens, API/UI integration (`apps/web`) |

## Implementation status

| Area | Status |
| --- | --- |
| Repository, pnpm workspace, CI | Working (lint and both builds verified locally) |
| API server, `GET /api/health` | Working |
| Frontend shell and dashboard (placeholder data) | Working |
| Frontend-to-API connection | Working (status indicator in the top bar) |
| Prisma schema (19 entities) and migrations | Implemented; verified against a live PostgreSQL 18.3 (zero schema drift) |
| Seeder and integrity checks | Implemented; need the local-only seed CSVs |
| Synthetic dataset pipeline (Python) | Implemented and validated locally; its outputs are not published (see [Dataset licensing](#dataset-licensing-restrictions)) |
| Authentication and role middleware | Not implemented |
| Planning engine and `packages/shared` | Not implemented |
| Tests (Vitest, Supertest, RTL, Playwright) | None yet |
| Tailwind, shadcn/ui, TanStack Query, React Router, RHF + Zod, Recharts | Not installed yet |

## Setup for teammates

Requires Node.js (current LTS or newer), pnpm 12.18.0 (`corepack enable` once if missing), and PostgreSQL.

```bash
git clone https://github.com/alazab346/FYP2-Job-Rotation-Planner.git
cd FYP2-Job-Rotation-Planner
pnpm install --frozen-lockfile
cp .env.example .env               # then edit .env: replace every <placeholder> (see below)
pnpm dev                           # API http://localhost:4000, web http://localhost:5173
```

The API and web app do not need the database yet. Follow the database sections below only if you work on `prisma/` or on database-backed features. Checks that CI runs: `pnpm lint`, `pnpm build`.

### Database requirements

- PostgreSQL. Developed and tested on **PostgreSQL 18.3**; `docker-compose.yml` pins 17. Other versions are untested.
- A role and database both named `planner`. The role needs only `LOGIN` and ownership of the database (no `CREATEDB`, no superuser).
- All 19 application tables use `snake_case` names; Prisma maps them to camelCase fields. The ERD is in [docs/erd/](docs/erd/) (DBML for [dbdiagram.io](https://dbdiagram.io/)).

### PostgreSQL setup

Option A: an existing PostgreSQL installation. Connect as a superuser (for example `psql -U postgres`) and run, choosing your own password:

```sql
CREATE ROLE planner LOGIN PASSWORD '<db-password>';
CREATE DATABASE planner OWNER planner;
GRANT ALL PRIVILEGES ON DATABASE planner TO planner;
```

Option B: Docker (`docker-compose.yml`). **Not yet tested by the team** (Docker was unavailable on the machine that built the database). Put `POSTGRES_PASSWORD=<db-password>` in `.env`, then `docker compose up -d`.

### Environment configuration

`.env` is git-ignored and must never be committed. Copy `.env.example` and replace each `<placeholder>`:

| Variable | Purpose |
| --- | --- |
| `DATABASE_URL` | `postgresql://planner:<db-password>@localhost:5432/planner` |
| `POSTGRES_PASSWORD` | Same password; read by `docker-compose.yml` only |
| `SEED_PASSWORD` | Development password hashed (bcrypt) into the two seeded test accounts; never stored in plaintext |
| `JWT_SECRET` | Reserved for authentication (not used yet) |
| `PORT`, `VITE_API_URL` | API port and the URL the web app calls |

If the password contains characters such as `@`, `:` or `/`, URL-encode it inside `DATABASE_URL`.

### Prisma migrations

```bash
pnpm db:deploy          # applies the committed migrations (prisma migrate deploy)
pnpm prisma validate    # checks schema.prisma
```

`db:deploy` was previously named `db:push`; it never ran `prisma db push`. It applies the existing migration files and creates nothing new. Both migrations were also verified to build the full schema (19 tables, 25 foreign keys, the five Stage 5.1 columns) from an empty schema.

- `pnpm db:migrate` (`prisma migrate dev`) is for creating **new** migrations and needs the `CREATEDB` privilege for Prisma's shadow database. The `planner` role deliberately lacks it (decision S5-10).
- `pnpm db:reset` **drops all data**. Never run it against a database that holds work you want to keep.
- Do not edit a migration that has been applied or pushed. Add a new one.

### Database seeding

`pnpm db:seed` loads 12 synthetic CSV files from `datasets/seed/` (653 rows in total) in foreign-key order. It is idempotent (`skipDuplicates`) and needs `SEED_PASSWORD` in `.env`.

**The seed CSVs are not in the repository.** Their redistribution is blocked by an unfinished licensing review (see below), so `datasets/seed/` contains only a `.gitkeep`. Without those files `pnpm db:seed` stops with an explanatory message. Your options:

1. Develop against the migrated, empty database (schema, Prisma client and application code do not need data).
2. Get the seed folder directly from the dataset owner (Abdalfatah) and place it in `datasets/seed/`. Do not commit it.
3. Regenerate it with the Python pipeline in `datasets/scripts/`, which needs the original ALWABP and O\*NET downloads in `datasets/raw/` (also not published). See [datasets/README.md](datasets/README.md).

### Integrity verification

```bash
pnpm db:check           # 53 read-only checks; exit code 1 if any fail
```

The checks cover row counts, foreign keys, unique constraints, identity sequences, vocabulary values, the migration history (every migration in `prisma/migrations/` applied and finished, in order) and the designed coverage scenario. They assert the **exact seeded dataset**, so on an unseeded database the row-count and coverage checks fail by design; run them after `pnpm db:seed`.

## Dataset licensing restrictions

- All pilot data is **synthetic**. It is not HICOM Engineering data and not a record of real people.
- It was generated using the ALWABP benchmark (worker ranking only) and O\*NET 31.0 codes (process naming only).
  - **O\*NET 31.0 Database** (August 2026): licence verified as **CC BY 4.0**. Attribution required (see below).
  - **ALWABP** (`mrpritt/ALWABP`): no licence file; redistribution permission **pending** (decision O-03). Do not publish any derived data until resolved.
- The original downloads, generated seed and fixture CSVs, and `provenance.csv` are **excluded from Git** (decision D-24). Never add them to a commit, pull request, issue or public location. The `.gitignore` rules enforce this.
- The Python scripts and the documentation are published; they contain no source data.

**O\*NET attribution** (required by CC BY 4.0):

> This project uses O\*NET® occupation codes and Task IDs from the O\*NET 31.0 Database by the U.S. Department of Labor, Employment and Training Administration (USDOL/ETA), used under the [CC BY 4.0 license](https://creativecommons.org/licenses/by/4.0/). O\*NET® is a trademark of USDOL/ETA. The FYP2 Group 12 team has modified all or some of this information: only identifiers are used (10 O\*NET-SOC codes and 10 Task IDs, listed in `docs/dataset-mapping.md`), no O\*NET text is reproduced, and the process names are the team's own. USDOL/ETA has not approved, endorsed, or tested these modifications.

## Rules for working on the database

- `.env`, passwords and tokens never go into Git. `.env.example` holds placeholders only.
- Schema changes need approval and a new migration; the FYP1 ERD is the source of truth (see [docs/decisions.md](docs/decisions.md)).
- Do not add a `data_origin` column; synthetic origin is recorded in the dataset provenance only (D-13).
- Weights, thresholds and constraint parameters are configuration, never hard-coded.

## Documentation

- [docs/TECH_STACK.md](docs/TECH_STACK.md): technology stack, domain rules, commands, current status
- [docs/requirements.md](docs/requirements.md): actors, modules, FR/NFR summary
- [docs/architecture.md](docs/architecture.md): layers, code boundaries, database entities, testing, deployment
- [docs/decisions.md](docs/decisions.md): decisions and open questions
- [docs/erd/](docs/erd/): complete database ERD (DBML) after Stage 5.1
- [docs/stage5-prisma-integration.md](docs/stage5-prisma-integration.md), [docs/stage5-final-audit.md](docs/stage5-final-audit.md), [docs/stage5.1-database-improvements.md](docs/stage5.1-database-improvements.md): database stage reports
- [datasets/README.md](datasets/README.md): dataset sources, pipeline and policy

## Team workflow

Branches `main` / `develop` / `feature/<area>-<name>`; Conventional Commits; squash-merge PRs into `develop`. CI runs on pushes and pull requests to `main` and `develop`. AI agents follow [AGENTS.md](AGENTS.md) and [CLAUDE.md](CLAUDE.md).
