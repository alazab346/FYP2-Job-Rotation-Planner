# Decisions

**Purpose:** log of architectural decisions and assumptions. **Status:** started (open decisions only).
TECH_STACK.md refers to a `docs/decisions.md` containing the worked example (3 employees × 3 processes); it does not exist yet.

## Open decisions (need team approval)
- **D-01** TECH_STACK.md is in `fyp1-files/`, but the brief expects it at the repo root. Left in place; move or copy?
- **D-02** TECH_STACK.md names the data folder `data/`; the existing folder is `datasets/`. Kept `datasets/` (cannot rename existing files). Confirm.
- **D-03** Folder names: used `apps/web`, `apps/api`, root `prisma/` (TECH_STACK) instead of `apps/frontend`, `apps/backend`, `database/prisma` (brief). Confirm.
- **D-04** TECH_STACK uses `docs/decisions.md` and `docs/openapi.yaml`; brief uses `docs/decisions/` and `docs/api/`. Both folders exist; decide the final form.
- **D-05** Finer-grained feature/module subfolders from the brief (features/, modules/, planner-engine sub-folders) were not created because TECH_STACK lists flat structures. Add later if wanted.
- **D-06** `package.json`, `docker-compose.yml`, tsconfig, ESLint/Prettier configs not created: TECH_STACK gives no versions or settings. Decide versions in the scaffolding phase.
- **D-07** Argon2 vs bcrypt not chosen (TECH_STACK says "or").
- **D-08** HICOM-dependent values (level definitions, backup threshold, weights, normalisation, min operators, criticality, hard-constraint set) remain unconfirmed per FYP1.
- **D-09** `archive.zip` contents unknown (not extracted, per brief); provenance to be recorded.
