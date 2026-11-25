# Observability and monitoring

## Implemented (in the code, tested)

| Signal | Where | Notes |
|---|---|---|
| Structured logs | stdout/stderr, one JSON object per line | `time`, `level`, `msg`, `service`, `requestId`, fields; secrets redacted |
| Request correlation | `X-Request-Id` response header; in every log line | A safe incoming id (from a proxy) is kept, anything else replaced |
| Access log | `msg: "request"`: route pattern, status, duration, user id | 5xx at `error`, 4xx at `info`, 2xx/3xx at `debug` |
| Unhandled errors | `msg: "unhandled error"` with name, message, truncated stack, request id | Client sees a generic message + request id |
| Liveness | `GET /api/health/live` (and legacy `/api/health`) | No dependency checked |
| Readiness | `GET /api/health/ready` | `SELECT 1` within 2 s; 503 `{status:"unavailable"}` otherwise; failure logged at `warn` |
| In-process metrics | `GET /api/metrics` (Bearer `METRICS_TOKEN`; 404 if unset) | requests by status class, latency buckets, average latency, sign-in failures, 429s, readiness failures, uptime, memory |
| Start-up warnings | logged at `warn` | demonstration date, missing SMTP, self-registration enabled |

Metrics are per process and reset on restart; they are a minimal, dependency-free starting point, not a metrics
backend.

## Requires hosting infrastructure (not implemented)

- Log retention/search (the platform's log view, or a free-tier log drain).
- Uptime checks and alerts on `/api/health/ready` (most platforms and free uptime monitors can poll a URL).
- Restart counts and CPU/memory graphs (platform dashboards).
- Database metrics (managed database console: connections, storage, slow queries).

## Suggested alerts for the pilot

| Alert | Condition |
|---|---|
| API not ready | `/api/health/ready` non-200 for 3 consecutive minutes |
| Error spike | more than 5 `"level":"error"` lines in 5 minutes |
| Sign-in abuse | `authFailures` or `requests.rateLimited` rising sharply (from `/api/metrics`) |
| Slow API | `latencyMs.average` above 1 s for 10 minutes |
| Restarts | more than 3 restarts in an hour (platform) |
| Backups | no new dump file within 26 hours |

## Measured locally (bounded smoke test, synthetic data, `planner_test`)

15 sequential requests per endpoint (`routes/performance-smoke.test.ts`): p95 ≈ 215 ms for the dashboard overview,
15–31 ms for progress, execution, plans, preview, snapshot and assessments. The engine scale test plans 500
employees × 25 processes well under its 10 s bound. These are development-machine numbers, not capacity figures.
