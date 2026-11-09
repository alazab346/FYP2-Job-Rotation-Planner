# Job Rotation & Multi-Skill Development Planner

FYP2 project (CCC3013, Group 12). A web-based decision-support planner for one HICOM Engineering pilot area. It converts an Employee × Process competency matrix (levels 0–4, current and target) into ranked, constraint-checked monthly training and job-rotation recommendations that a supervisor approves, modifies or rejects.

> **Status: application skeleton running.** The Express API (health route) and the React dashboard shell run locally; frontend lint and the frontend and backend builds pass. Dashboard figures are hard-coded placeholders. Database, authentication, planning engine and dataset processing are **not implemented yet** (see [Implementation status](#implementation-status)).

## Objectives (FYP1 §1.3)

1. Centralise employee competency data using a five-level skill matrix.
2. Prioritise development needs using skill gaps, backup risk, process criticality and operational need.
3. Implement a web-based planner that generates monthly training and job-rotation recommendations.

Pipeline: skill matrix → skill gap + backup risk → priority score → hard-constraint filter → greedy selection → supervisor decision → execution/reassessment → updated matrix. Roles: Administrator, Supervisor, Employee. No machine learning. Scope exclusions are in [AGENTS.md](AGENTS.md) §1.

## Project structure

```text
.
├─ apps/
│  ├─ web/                    React 19 + Vite + TypeScript front end
│  │  └─ src/  api/ components/ hooks/ pages/
│  └─ api/                    Express 5 + TypeScript back end
│     └─ src/  config.ts  app.ts  index.ts  routes/health.ts
│              middleware/  services/  tests/        (empty, awaiting implementation)
├─ packages/
│  ├─ shared/                 shared types + Zod schemas            (empty)
│  └─ planner-engine/         pure TypeScript planning engine       (empty)
├─ prisma/                    schema, migrations, seed              (empty)
├─ datasets/                  original downloads (untouched) + raw/ processed/ seed/ scripts/ fixtures/
├─ fyp1-files/                FYP1 report PDF (git-ignored reference)
├─ docs/                      TECH_STACK.md  requirements.md  architecture.md  decisions.md
├─ tests/e2e/                 end-to-end tests                      (empty)
├─ .github/workflows/ci.yml   CI: frontend lint, frontend build, backend build
├─ AGENTS.md  CLAUDE.md       rules for AI coding agents
├─ .env.example               environment variable names and local defaults
└─ package.json  pnpm-workspace.yaml  pnpm-lock.yaml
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
| Prisma schema, migrations, seed | Not implemented |
| Authentication and role middleware | Not implemented |
| Planning engine and `packages/shared` | Not implemented |
| Dataset processing | Not started (datasets untouched) |
| Tests (Vitest, Supertest, RTL, Playwright) | None yet |
| Tailwind, shadcn/ui, TanStack Query, React Router, RHF + Zod, Recharts | Not installed yet |

## Run locally

Requires Node.js (current LTS or newer) and pnpm 12.18.0. If pnpm is missing, run `corepack enable` once.

```bash
pnpm install
cp .env.example .env          # optional for now: the defaults below already apply
pnpm dev                      # API http://localhost:4000, web http://localhost:5173
```

Run separately with `pnpm --filter api dev` and `pnpm --filter web dev`. Checks (same as CI): `pnpm lint`, `pnpm build`. API check: <http://localhost:4000/api/health>.

Not available yet: `docker compose up -d`, `pnpm prisma migrate dev`, `pnpm prisma db seed`, and a meaningful `pnpm test`.

## Documentation

- [docs/TECH_STACK.md](docs/TECH_STACK.md): technology stack, domain rules, commands, current status
- [docs/requirements.md](docs/requirements.md): actors, modules, FR/NFR summary
- [docs/architecture.md](docs/architecture.md): layers, code boundaries, database entities, testing, deployment
- [docs/decisions.md](docs/decisions.md): decisions and open questions
- [datasets/README.md](datasets/README.md): dataset sources and policy (data derived from them is synthetic, never presented as HICOM data)

## Team workflow

Branches `main` / `develop` / `feature/<area>-<name>`; Conventional Commits; squash-merge PRs into `develop`. CI runs on pushes and pull requests to `main` and `develop`. AI agents follow [AGENTS.md](AGENTS.md) and [CLAUDE.md](CLAUDE.md).
