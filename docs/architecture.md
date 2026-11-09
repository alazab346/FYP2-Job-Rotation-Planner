# Architecture

## Overview (FYP1 §3.3)

One shared web interface with role-specific views (not three applications). Layers:

1. **Role-based access layer**: Administrator, Supervisor and Employee all authenticate here; the server enforces roles and Employee own-record access.
2. **Application / business logic**: six modules in sequence: competency matrix, skill gap and backup coverage, priority scoring, constraint filtering, greedy recommendation selection, supervisor decision with execution and reassessment.
3. **Database layer** (PostgreSQL via Prisma), serving the whole application layer.
4. **Dashboard and reporting layer**: the five required outputs.

Method: weighted priority score, hard-constraint filtering, iterative greedy selection, supervisor review. No machine learning.

## Code boundaries

| Package | Responsibility | May import |
| --- | --- | --- |
| `packages/planner-engine` | Pure deterministic functions: gap, coverage, score, constraints, select | nothing from the database, Express or React |
| `packages/shared` | TypeScript types and Zod schemas used everywhere | nothing app-specific |
| `apps/api` | REST API: routes, role middleware, services, Prisma access | shared, planner-engine |
| `apps/web` | React UI | shared (types only) |

## Database (not implemented yet)

Entities from the FYP1 ERD (§3.5): Role, User (`app_user`), Employee (optional `userId`, 0..1 self-service account), Department, Process (`minQualifiedOperators`, `criticalityRating`, placeholders pending HICOM), Workstation, Competency (`currentLevel`, `targetLevel`), CompetencyAssessment, ScoringConfiguration, ConstraintRule, EmployeeAvailability, EmployeeProcessEligibility, CandidateAction, ActionConstraintCheck, MonthlyPlan, MonthlyPlanItem (`effectiveActionType`, `modificationNotes`), ExecutionRecord, plus operational need per process per planning period.

Rules: skill gap and coverage are calculated, not stored. There is no progress entity; dashboard progress derives from CompetencyAssessment, MonthlyPlan and ExecutionRecord. Table names are snake_case. Attributes and cardinalities must be read from the ERD figure in the PDF before modelling. Prisma lives in root `prisma/`.

## API (implemented: `GET /`, `GET /api/health`)

REST and JSON, documented in `docs/openapi.yaml` (not created yet). Every protected endpoint enforces authentication, role and own-record checks on the server.

## Testing strategy (no tests yet)

Vitest (engine, API logic, components), Supertest (API), React Testing Library, optional Playwright (1-2 flows). First test: the worked example (3 employees x 3 processes) against the engine. Engine tests must cover gap, coverage deficit, normalisation, scoring, tie-breaking, each hard constraint, greedy stop conditions and determinism.

## Deployment (nothing chosen)

Demo suggestion: static host for the web app, a web service for the API, managed PostgreSQL. Check free-tier limits first.
