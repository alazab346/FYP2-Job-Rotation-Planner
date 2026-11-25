# API container

`Dockerfile` (repository root) builds the Express API. **Status: written and validated statically; Docker is not
installed on the development machine, so the image has not been built or run locally.** The CI job `container`
builds it, runs the migration job against the CI database, checks liveness/readiness/headers and a graceful stop. The
runtime layout it produces (`pnpm deploy` output + Prisma client generated into it) *was* run locally: production
mode, against `planner_test`, liveness/readiness 200, HSTS/CSP present, registration 404.

## Targets

| Target | Purpose | Command |
|---|---|---|
| `runtime` (default) | The API server | `docker build -t jrp-api .` |
| `migrate` | One-off `prisma migrate deploy`, then exit | `docker build --target migrate -t jrp-api-migrate .` |

## Design

- Multi-stage on `node:22-bookworm-slim`; pnpm 12.18.0 via corepack; `pnpm install --frozen-lockfile`.
- `pnpm --filter api deploy --prod` produces a self-contained copy (API production dependencies + the built planning
  engine); the Prisma client is generated into it with the same Debian base as the runtime (matching engine binary).
- Runtime: non-root `node` user, `tini` as PID 1 (forwards SIGTERM), `NODE_ENV=production`, only `dist`,
  `node_modules`, `package.json` and the Prisma schema copied in.
- No secret in any layer: `.dockerignore` excludes `.env*`, keys, dumps, datasets, documents; configuration comes only
  from the runtime environment ([CONFIGURATION.md](CONFIGURATION.md)).
- `HEALTHCHECK` calls `/api/health/live` (no database), so a database outage does not restart a healthy container.
- Graceful shutdown (`src/index.ts`): on SIGTERM/SIGINT stop accepting connections, finish in-flight requests (10 s
  deadline), close the database pool, exit 0.

## Run (example, staging-like)

```sh
docker run --rm --env-file /secure/path/api.staging.env jrp-api-migrate      # after a verified backup
docker run -d --name jrp-api -p 4000:4000 --env-file /secure/path/api.staging.env jrp-api
curl -fsS http://localhost:4000/api/health/ready
```

The env file lives outside the repository with restricted permissions; prefer the platform's secret store.
