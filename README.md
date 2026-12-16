# Job Rotation & Multi-Skill Development Planner

A web-based decision-support planner for one pilot area at HICOM Engineering. It converts an Employee x Process competency matrix (levels 0-4, current and target) into ranked, constraint-checked monthly training and job-rotation recommendations. A supervisor approves, modifies or rejects each recommendation, records what happened, and reassesses the employee.

This is the final-year project of Group 12 (CCC3013, FYP1 and FYP2).

> **Academic pilot.** The application was developed for a university project. All workforce data in it is **synthetic**; it is not HICOM Engineering data and does not describe real people. The Privacy, Terms and Cookie pages are drafts, not the finalised policy of any organisation, and five organisational details on them are still shown as `[bracketed]` placeholders. The system has not been deployed to production. See [Limitations](#limitations).

## Completed features

- **Competency matrix.** Current and target level (0-4) per employee and process, with skill-gap and backup-risk views.
- **Planning engine.** A pure, deterministic, rule-based TypeScript engine (no machine learning): weighted priority scoring, hard-constraint filtering and iterative greedy selection. Every candidate stores its score breakdown and its constraint-check results.
- **Monthly plan workflow.** Generate a draft plan, review the ranked candidates, approve, modify or reject each one (modified actions are re-checked against the hard constraints), and finalise the month.
- **Execution and reassessment.** Record training and rotation outcomes. A competency level changes only through a supervisor assessment.
- **Analytics and reports.** Dashboards, gap and backup-risk tabs, a competency heatmap, progress and recommendation reports, and print layouts.
- **Administration.** Users and roles, configurable role permissions, scoring weights, constraint rules, master data, availability, eligibility and operational needs.
- **Account security.** HttpOnly session cookies with per-session revocation, per-account login lockout with a countdown, and emailed six-digit recovery codes.
- **Privacy.** Employees can raise access, export and deletion requests; administrators with the `privacy.manage` permission handle them. Draft Privacy, Terms and Cookie pages.

Roles are Administrator, Supervisor and Employee. All authorisation is enforced by the API; an Employee can read only their own records.

## Technology and architecture

| Layer | Technology |
| --- | --- |
| Web (`apps/web`) | React 19, Vite 8, TypeScript, React Router, TanStack Query, React Hook Form + Zod, Tailwind CSS 4, shadcn/ui (Radix), Recharts |
| API (`apps/api`) | Node.js 22, Express 5, TypeScript, Zod, JWT in an HttpOnly cookie, bcrypt, Nodemailer |
| Database | PostgreSQL, Prisma 6.9 schema and 13 migrations (`prisma/`) |
| Planning engine (`packages/planner-engine`) | Plain TypeScript with no database or UI imports |
| Shared types (`packages/shared`) | Types and Zod schemas used by every package |
| Data preparation (`datasets/scripts`) | Python 3 scripts that generate the synthetic dataset |
| Tooling | pnpm workspaces, Vitest, Supertest, ESLint, Docker, GitHub Actions (build, tests, dependency audit, secret scan, bundle check) |

```text
apps/web/                 React front end
apps/api/                 Express API: routes, services, middleware, tests
packages/shared/          shared types and Zod schemas
packages/planner-engine/  planning engine and its tests
prisma/                   schema, migrations, seed and integrity-check scripts
datasets/scripts/         synthetic-data pipeline (contains no source data)
e2e/                      read-only browser smoke suite (Chrome over the DevTools protocol)
deploy/  scripts/         staging templates, backup and restore scripts, guards
docs/                     requirements, architecture, decisions, ERD, operations, audits
.github/workflows/        CI and an approval-gated release-candidate build
```

The ERD is in [docs/erd/](docs/erd/) and the engineering rules in [docs/ENGINEERING_RULES.md](docs/ENGINEERING_RULES.md).

## Installation

Requires Node.js 22, pnpm 12.18.0 (`corepack enable`) and PostgreSQL (developed on 18.3; Docker Compose pins 17).

```bash
git clone <repository-url>
cd <repository-folder>
pnpm install --frozen-lockfile
cp .env.example .env        # then replace every <placeholder> (never commit .env)
```

### Database and first account

Create a role and database both named `planner`. The role needs only `LOGIN` and ownership of the database (no `CREATEDB`, no superuser), for example, as a PostgreSQL superuser:

```sql
CREATE ROLE planner LOGIN PASSWORD '<your-password>';
CREATE DATABASE planner OWNER planner;
```

Put the same password in `DATABASE_URL` (URL-encode special characters) and in `POSTGRES_PASSWORD` if you use `docker compose up -d`. Then:

```bash
pnpm db:deploy              # applies the 13 committed migrations
BOOTSTRAP_ADMIN_LOGIN=<login> pnpm --filter api exec tsx src/scripts/bootstrap-admin.ts
pnpm dev                    # API http://localhost:4000, web http://localhost:5173
```

The bootstrap script asks for a password on standard input, creates the three roles and the first Administrator, and refuses to run if an active Administrator already exists. Public self-registration is off by default. Sign in, then create users and master data in the app. Environment variables are documented in [.env.example](.env.example) and [docs/operations/CONFIGURATION.md](docs/operations/CONFIGURATION.md).

**A fresh database is empty.** The synthetic dataset used during the project is not part of this repository (see [Dataset licensing](#dataset-licensing)), so a public clone cannot reproduce the full demonstration database. `pnpm db:seed` expects those withheld files and stops with an explanatory message without them.

To look at the interface without a database, set `VITE_AUTH_MODE=mock` for the web app (development only; production builds refuse it). It uses small built-in sample data and the accounts `admin`, `supervisor` and `employee` with the demo password defined in `apps/web/src/api/mock/data.ts`.

Other database commands: `pnpm db:check` runs 53 read-only integrity checks; `pnpm db:migrate` creates new migrations; `pnpm db:reset` **drops all data**, so never run it on a database you want to keep. Do not edit an applied migration; add a new one.

## Tests and verification

```bash
pnpm lint
pnpm build
pnpm test                   # planner engine, API and web suites
node e2e/public-pages.mjs http://localhost:5173    # read-only browser checks; needs Chrome and a running web app
```

At the final commit of the private development repository: web 272 tests, planner engine 126, API 688 passed with 2 skipped; type-checking, lint and the production build pass. The API tests write to a database and therefore run only against a separate database named `planner_test`, which you must create first; they refuse to run against any other database name. In CI that database is a throwaway container. CI also runs a dependency audit, a gitleaks secret scan over the history, a production-bundle check and a container build.

## Demonstration mode

The project's synthetic timeline is dated 2027. To exercise those dates before they arrive without changing the system clock, start the API with `APP_REFERENCE_DATE=2027-02-15` (a fixed business date for planning, execution and assessment validation). It is for local demonstrations only: the API refuses to start with it when `NODE_ENV=production`, it is never read from a request, and sessions, tokens and audit timestamps keep the real clock. The web app then shows a "Demonstration mode" banner. Instructions and cautions (use a disposable database) are in [docs/DEMONSTRATION_MODE.md](docs/DEMONSTRATION_MODE.md).

## Dataset licensing

- All pilot data is synthetic and generated with a fixed random seed. It never represents real people or HICOM Engineering records.
- The generator uses the ALWABP benchmark (to rank workers within a process) and O\*NET 31.0 identifiers (for process naming).
- **O\*NET** is used under CC BY 4.0 (attribution below).
- **ALWABP** is published without a licence, so redistribution needs the owners' permission, which has not been obtained. Four generated files derive from it. The original downloads and all generated CSVs are therefore **withheld** and git-ignored. Details: [docs/dataset-license-audit.md](docs/dataset-license-audit.md) and [datasets/README.md](datasets/README.md).
- The Python pipeline and the documentation are published; they contain no source data.

> This project uses O\*NET® occupation codes and Task IDs from the O\*NET 31.0 Database by the U.S. Department of Labor, Employment and Training Administration (USDOL/ETA), used under the [CC BY 4.0 license](https://creativecommons.org/licenses/by/4.0/). O\*NET® is a trademark of USDOL/ETA. The FYP2 Group 12 team has modified all or some of this information: only identifiers are used (10 O\*NET-SOC codes and 10 Task IDs, listed in `docs/dataset-mapping.md`), no O\*NET text is reproduced, and the process names are the team's own. USDOL/ETA has not approved, endorsed, or tested these modifications.

## Limitations

- **Pilot scope.** One pilot area. Administrator and Supervisor are provisional logical roles pending HICOM confirmation. Scoring weights, the qualified-backup threshold, minimum operators and similar values are unconfirmed, configurable placeholders awaiting HICOM validation.
- **Legal and organisational.** The legal pages are drafts. The responsible organisation, its address, a data-protection contact, the hosting provider and the email provider are not yet confirmed. The privacy contact is a personal project address.
- **Not production-deployed.** No hosting credentials exist in the repository. Staging and release-candidate material is provided as templates and an approval-gated workflow, and has not been exercised against a real host. Backups follow [docs/operations/BACKUP_RESTORE.md](docs/operations/BACKUP_RESTORE.md).
- **Testing gaps.** Not tested with screen readers, real mobile devices or browsers other than Chrome; administrator create/edit forms and the successful "modified plan" outcome were not covered by the browser suite.
- **Out of scope** (FYP1 section 1.4): machine learning, payroll and HR management, ERP/MES, production scheduling, shop-floor integration, native apps.
- **Licence.** No software licence has been chosen yet, so all rights are reserved by default until the team decides.

## Contributors

Group 12, CCC3013. The git history and pull-request record show who authored each change. The ownership split recorded during the project (repository and CI, datasets and planning engine: Abdalfatah; backend, Prisma schema and authentication: Mohammed; frontend and API integration: Muhib) describes the original plan. **[Team to confirm the final contribution of each member and their full names before publication.]**

## AI-assistance disclosure

**[For team review. Complete and correct this section in line with your university's requirements and your supervisor's guidance.]**

AI coding assistants (Anthropic's Claude Code) were used during development. The commit history records this: commits made with that assistance carry a `Co-Authored-By: Claude ... <noreply@anthropic.com>` line (36 of the 75 commits in the private development repository). The project rules in [docs/ENGINEERING_RULES.md](docs/ENGINEERING_RULES.md) began as the instruction file for those assistants. Several documents under `docs/` were drafted with an assistant and say so, for example the dataset licence audit and the post-merge project audit. The application itself contains no AI or machine-learning features.

**[Team to state: which parts of the code, documentation and tests were AI-assisted; how that output was reviewed and verified by the team; and any disclosure statement required by the university.]**

## Documentation

[Requirements](docs/requirements.md), [architecture](docs/architecture.md), [decisions](docs/decisions.md), [technology stack](docs/TECH_STACK.md), [ERD](docs/erd/), [operations](docs/operations/README.md), [security](docs/operations/SECURITY.md), [demonstration mode](docs/DEMONSTRATION_MODE.md), [testing](docs/testing/README.md).
