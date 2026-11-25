# CI/CD

## `ci.yml` (every push to main/develop and every pull request)

Permissions: `contents: read`. No deployment credentials exist in any workflow.

| Job | What it proves |
|---|---|
| `build-and-check` | Prisma validate/generate; `pnpm audit --audit-level=high`; lint; web build; **web bundle check** (no source maps, no demo password, no server-only secret values, CSP present); **mock-mode production build refused**; API build; engine, web and API tests (API tests on a throwaway PostgreSQL `planner_test`, including RBAC, security headers, registration policy, config, auth hardening, health and bounded performance tests) |
| `secret-scan` | gitleaks over the full history (`.gitleaks.toml` allow-lists only synthetic test fixtures, CI-only values and placeholders) |
| `container` | Builds the `runtime` and `migrate` images (not pushed), checks non-root and no `.env` in the image, migrates the CI database, starts the API, checks liveness, readiness, HSTS and the registration 404, then `docker stop` and verifies the graceful-shutdown log line |

The JWT secret is generated per run and masked. The CI database password is a documented throwaway value for a
container that exists only during the job.

**Not yet observed on GitHub:** this workflow version has not run (GitHub access is not available from the
development machine). The first pull request run is its verification; the `secret-scan` allowlist and the `container`
job are the parts most likely to need adjustment.

## `release-candidate.yml` (manual, approval-gated)

`workflow_dispatch` with the staging API URL; runs in the `staging` GitHub environment, so it waits for the required
reviewers configured in Settings → Environments → staging. It builds and checks the web bundle, builds the API image,
and uploads the web build as an artifact. **It deploys nothing.** Phase 4B adds the deploy step for the host the owner
selects, still behind the same environment approval.

## Branch protection (recommended settings, owner action)

On `main`: require a pull request, require the `build-and-check`, `secret-scan` and `container` checks, require one
approving review, disallow force pushes and deletions.
