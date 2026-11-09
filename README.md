# Job Rotation & Multi-Skill Development Planner

FYP2 project (CCC3013, Group 12). A web-based decision-support planner for one HICOM Engineering pilot area. It converts an Employee × Process competency matrix (levels 0–4, current and target) into ranked, constraint-checked monthly training and job-rotation recommendations that a supervisor approves, modifies or rejects.

> **Status: Phase 1 complete (structure and documentation only).** No application, database, algorithm or dataset processing has been implemented. Nothing is running yet.

## FYP1 objectives

1. Centralise employee competency data using a five-level skill matrix.
2. Prioritise development needs using skill gaps, backup risk, process criticality and operational need.
3. Implement a web-based planner that generates monthly training and job-rotation recommendations.

Scope exclusions (full HRM, ERP/MES, ML/GA/solver optimisation, IoT, mobile apps, etc.) are listed in [AGENTS.md](AGENTS.md) §1.

## Technology stack

Defined in [fyp1-files/TECH_STACK.md](fyp1-files/TECH_STACK.md): TypeScript, React/Vite, Tailwind/shadcn, Express, Prisma, PostgreSQL, a plain-TypeScript planning engine, and Python for data preparation only.

## Architecture overview

Layered web architecture (FYP1 §3.3): role-based access layer → application/business logic (six modules implementing the methodology) → database → dashboard/reporting. Method: weighted priority scoring → hard-constraint filtering → iterative greedy selection → supervisor review. The planning engine is a pure TypeScript package independent of the UI and database.

## Repository structure

```
apps/web/               React front end
apps/api/               Express back end
packages/shared/        shared TypeScript types + Zod schemas
packages/planner-engine/  planning engine
prisma/                 schema, migrations, seed (later)
datasets/               downloaded datasets + raw/ processed/ seed/ scripts/ fixtures/
fyp1-files/             FYP1 report + TECH_STACK.md
docs/                   requirements, architecture, database, api, decisions, testing, deployment, user-guide
tests/e2e/              end-to-end tests
prompts/                saved agent prompts
.github/workflows/      CI (later)
```

## Datasets

ALWABP benchmark instances, O*NET CSV extracts and an additional archive are stored untouched in `datasets/`. They are inputs for later data preparation. All pilot data generated from them will be **synthetic** and never presented as real HICOM data. See [datasets/README.md](datasets/README.md).

## Team workflow

Branches `main` / `develop` / `feature/<area>-<name>`; Conventional Commits; squash-merge PRs into `develop`; CI on every PR (planned). AI agents must follow [AGENTS.md](AGENTS.md) and [CLAUDE.md](CLAUDE.md). Open decisions are tracked in [docs/decisions/README.md](docs/decisions/README.md).

## Setup (planned, not yet available)

Per TECH_STACK.md §10, once the project is scaffolded: `pnpm install`, `docker compose up -d`, `pnpm prisma migrate dev`, `pnpm prisma db seed`, `pnpm dev`, `pnpm test`. These will not work until later phases add `package.json`, `docker-compose.yml` and the Prisma schema.
