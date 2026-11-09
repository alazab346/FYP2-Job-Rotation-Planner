# Decisions

Log of architectural decisions and assumptions. TECH_STACK.md expects the worked example (3 employees x 3 processes) to be recorded here; it has not been written yet.

## Decided

| ID | Decision | Why |
| --- | --- | --- |
| D-01 | `TECH_STACK.md` moved to `docs/TECH_STACK.md`. `fyp1-files/` keeps only the FYP1 PDF. | `fyp1-files/` is git-ignored, so teammates did not receive the stack file. |
| D-02 | Data folder is `datasets/` (not `data/`). Contents untouched. | Existing downloads must not be moved. |
| D-03 | Folder names: `apps/web`, `apps/api`, root `prisma/`. | TECH_STACK §7. |
| D-04 | Docs are three flat files (`requirements.md`, `architecture.md`, `decisions.md`) plus `TECH_STACK.md`; the API spec will be `docs/openapi.yaml`. | The earlier seven stub folders each held a single README. |
| D-05 | Two sources merged: the local scaffold (rules, docs, datasets) and a working skeleton from a shared Drive folder (Express API, React dashboard, CI) from the private `iABUSAMI/job-rotation-planner` project, whose Git history was not accessible. | One project, no duplicates. Originals backed up in `fyp-backups/`. |
| D-06 | API port comes from `PORT` (default 4000); the web app reads `VITE_API_URL` (default `http://localhost:4000/api`) from the root `.env` (Vite `envDir`). | TECH_STACK §11; the Drive code hard-coded port 3000. |
| D-07 | Frontend split into `api/`, `components/`, `hooks/`, `pages/`; API split into `config`, `app`, `routes/`. | TECH_STACK §7. |
| D-08 | Kept the Drive dependency versions (React 19, Vite 8, TypeScript 6, Express 5, pnpm 12.18.0). | CI passed on them. |
| D-09 | Removed Vite template leftovers (`apps/web/README.md`, `apps/web/.gitignore`, unused logos and `icons.svg`) and the empty `prompts/` folder. | Duplicates of the root files or unused. |

## Open

- **O-01** Argon2 or bcrypt for password hashing.
- **O-02** HICOM-dependent values stay configurable placeholders: level definitions, backup threshold (provisionally 3), scoring weights, normalisation, minimum operators, criticality, hard-constraint set.
- **O-03** `datasets/archive.zip` contents and licences of every dataset still to be recorded in `datasets/README.md`.
- **O-04** Which GitHub repository is the team's source of truth (`alazab346/FYP2-Job-Rotation-Planner` or `iABUSAMI/job-rotation-planner`), and how branches and history are combined. Nothing has been committed or pushed.
- **O-05** Docker Compose, Prettier, `CODEOWNERS` and Prisma are not set up yet.
