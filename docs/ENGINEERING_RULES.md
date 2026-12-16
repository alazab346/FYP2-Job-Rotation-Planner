# Engineering Rules

The project rules that every contributor follows. They were originally written as the instruction file for the AI coding assistants used during development (see the AI-assistance disclosure in the root README) and apply equally to human contributors. Rule and section numbers are unchanged, because code comments and documents cite them (for example "ENGINEERING_RULES.md rule 5").

## 0. Read before you implement anything

Before implementing **any** feature, read, in this order:

1. `docs/ENGINEERING_RULES.md` (this file)
2. `docs/TECH_STACK.md` — authoritative technical specification
3. The relevant sections of the FYP1 report (`CCC3013_Group12_Project_Report_pdf.pdf`, a university submission that is not distributed with this repository) — authoritative for requirements, scope, methodology and ERD

If something is missing or unclear, **document it as an open question** (`docs/decisions.md`) and ask. Do not invent a decision.

> `TECH_STACK.md` lives in `docs/` (decision D-01 in `docs/decisions.md`).

## 1. Project

**Job Rotation & Multi-Skill Development Planner** — a web-based decision-support planner for one HICOM Engineering pilot area (FYP1 report, Ch. 1). It turns an Employee × Process competency matrix (levels 0–4, current and target) into ranked, constraint-checked monthly training and job-rotation recommendations. A supervisor approves, modifies or rejects each one.

Objectives (FYP1 §1.3):
1. Centralise employee competency data using a five-level skill matrix.
2. Prioritise development needs using skill gaps, backup risk, process criticality and operational need.
3. Implement a web-based planner that generates monthly training and job-rotation recommendations.

Roles: Administrator, Supervisor, Employee (Administrator/Supervisor are provisional logical roles pending HICOM confirmation).

Pipeline: skill matrix → skill gap + backup risk → priority score → hard-constraint filter → greedy selection → supervisor decision → execution/reassessment → updated matrix.

**Out of scope (FYP1 §1.4):** full HRM (payroll, recruitment, promotion, benefits); ERP/MES; full production scheduling/line balancing; machine maintenance; machine learning, genetic algorithms or solver-heavy optimisation as the core method; ergonomic assessment / skill-decay modelling; IoT / digital twins / real-time shop-floor data; deployment outside the pilot area; native mobile/desktop apps.

## 2. Technology stack

Defined in `docs/TECH_STACK.md`. Do not replace, add or swap technologies without explicit approval. Summary only (the file wins on any difference): TypeScript (strict), React + Vite + React Router, Tailwind + shadcn/ui, TanStack Query, React Hook Form + Zod, Recharts, Node.js LTS + Express, REST/JSON documented in OpenAPI, Prisma + PostgreSQL, argon2/bcrypt + JWT in httpOnly cookie, plain-TypeScript planning engine, Python 3 (pandas, numpy, Faker optional) for data preparation only, Vitest / Supertest / React Testing Library / Playwright (optional) / pytest (optional), pnpm workspaces, ESLint, Prettier, Docker Compose, GitHub Actions.

## 3. Repository layout

```
apps/web/              React + Vite app (src/api, components, hooks, pages)
apps/api/              Express app (src/config.ts, app.ts, routes, middleware, services, tests)
packages/shared/       TypeScript types + Zod schemas used by every package
packages/planner-engine/  pure TypeScript planning engine
prisma/                schema.prisma, migrations/, seed.ts (later phases)
datasets/              original downloads (untouched) + raw/ processed/ seed/ scripts/ fixtures/
fyp1-files/            FYP1 report PDF (local reference copy only; git-ignored, not distributed)
docs/                  TECH_STACK.md, requirements.md, architecture.md, decisions.md (later: openapi.yaml)
tests/e2e/             end-to-end tests (optional Playwright)
.github/workflows/     ci.yml (frontend lint, frontend build, backend build)
```

The layout follows TECH_STACK.md §7 where it differs from earlier proposals (`apps/web`, `apps/api`, root `prisma/`). Only folders justified by TECH_STACK.md or the FYP1 report exist; add finer structure only when needed and record why. `datasets/` keeps its existing name because the existing files must not be moved (decision D-02).

## 4. Domain rules (do not break)

1. Never change FYP1 requirements without approval.
2. Always follow `TECH_STACK.md`.
3. Use a single, consistent project architecture.
4. Keep frontend and backend responsibilities separate.
5. Keep the planning engine independent of the UI and of database access: pure, deterministic functions; no DB or web imports in `packages/planner-engine`. Tie-break: priority desc, gap desc, criticality desc, employee id asc.
6. Maintain relational integrity in the database (foreign keys, constraints, transactions).
7. Competency scale is 0–4: 0 not required, 1 basic knowledge, 2 works with support, 3 works independently, 4 independent and can train others.
8. Preserve separate **current** and **target** levels for every Employee × Process pair.
9. The qualified-backup threshold (provisionally 3) is **configurable**, never hard-coded. Scoring weights and normalisation come from `scoring_configuration`, never hard-coded.
10. Label all provisional or generated pilot data as synthetic (`data_origin = synthetic`) in dataset provenance documentation (`datasets/README.md` and the provenance file in `datasets/seed/`). Do not add a `data_origin` column to the FYP1 ERD or database schema without approval (decision D-13).
11. Never present generated data as actual HICOM Engineering information.
12. Keep datasets traceable to their original sources.
13. Enforce authentication and authorisation on the backend; the client is never the enforcement point. An Employee can read only their own records.
14. Keep the original system-generated candidate action separate from supervisor modifications; modified actions are re-checked against all active hard constraints.
15. Current competency level changes only through a supervisor assessment (insert `competency_assessment` + update `competency.current_level` in one transaction).
16. Write tests for algorithms and important business rules. The first test is the worked example (3 employees × 3 processes) from the decisions doc against the engine.
17. No machine-learning training. The method is rule-based: weighted priority scoring + constraint filtering + iterative greedy selection.
18. Do not modify unrelated files.
19. Never fabricate results or report tests that were not run as passing.
20. Document architectural decisions and assumptions (see §9).

Also: skill gap (`max(0, Target − Current)`) and coverage deficit (`max(0, RequiredQualified − AvailableQualified)`) are **calculated, not stored**. Every candidate stores its score breakdown and constraint-check results (NFR-2 traceability).

## 5. Requirements traceability

- FYP1 defines FR-1…FR-45 and NFR-1…NFR-7 (report §3.2). Reference IDs in commits, PRs, tests and docs (e.g. `FR-31`).
- Each feature PR states which FR/NFR it addresses; each business-rule test names the rule it covers.
- Values FYP1 marks as unconfirmed (level definitions, backup threshold, weights, normalisation, min operators, criticality) stay configurable placeholders pending HICOM validation.

## 6. Data and dataset policy

- Files in `datasets/` (ALWABP, O*NET CSVs, `archive.zip`) are original downloads: never delete, rename, overwrite or edit them. Derived data goes to `datasets/processed/` or `datasets/seed/`.
- Provenance of every source (origin, licence, download date, version) is recorded in `datasets/README.md`.
- Python scripts only write CSV; `prisma/seed.ts` loads the CSVs. Use a fixed random seed so output is reproducible.
- Generated rows are synthetic; their origin is recorded in the provenance file (one row per seeded record, `data_origin = synthetic`), not in a database column (D-13). Real HICOM data may later replace them without schema changes.
- Do not commit raw/source archives or any sensitive company data.

## 7. Security

- Hash passwords with argon2 or bcrypt; JWT in an httpOnly cookie; role middleware plus own-record check on every protected route.
- Secrets only in `.env` (never committed); commit `.env.example` with placeholders only.
- Validate all input on the server (Zod). Use Prisma parameterised queries; no string-built SQL.
- Never log credentials or tokens.

## 8. Testing

Vitest (engine, API logic, components), Supertest (API), React Testing Library, optional Playwright (1–2 flows), optional pytest. Engine tests must cover: gap, coverage deficit, normalisation, scoring, tie-breaking, each hard constraint, greedy selection stop conditions, and determinism. Report only tests you actually ran, with real output.

## 9. Rules for change and decisions

- Conventions: branches `main` and `feature/<area>-<name>` (or `fix/...`); Conventional Commits; pull requests into `main` after CI passes; shared types/schemas changed in small separate PRs; DB tables snake_case, `app_user` not `user`.
- Commit and push only changes that have been reviewed and agreed.
- Record every important architectural decision or assumption in `docs/decisions.md` (context, options, choice, consequences, who approved). Unresolved items are logged as open, not silently decided.
- If TECH_STACK.md and the FYP1 report conflict, report the conflict before implementing anything it affects (FYP1 §3.6.2 lists the stack as "proposed implementation choice", so it does not conflict with TECH_STACK.md today).
- Do not add dependencies without agreeing it first. The project runs on pnpm 12.18.0 (`corepack enable`).
