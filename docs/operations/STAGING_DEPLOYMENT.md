# Staging deployment guide (academic pilot)

**Nothing described here has been provisioned.** Hosting choice, domain and budget are owner decisions (Phase 4B).

## Target architecture

```
Browser ──https──> app.<staging-domain>   static web app (dist/ + _headers + _redirects)
        ──https──> api.<staging-domain>   API container (Dockerfile runtime) ──TLS──> managed PostgreSQL (staging only)
```

Separate staging database, synthetic data only, access limited to named testers (platform access controls or the
app's own accounts; self-registration stays off).

## Host compatibility (no vendor selected)

| Option | Web app | API container | Database | Notes |
|---|---|---|---|---|
| Cloudflare Pages + container host | Native (`_headers`, `_redirects`) | — | — | Pair with Render/Railway/Fly for the API |
| Netlify + container host | Native (`_headers`, `_redirects`) | — | — | Same |
| Render | Static site (copy headers into its settings) | Docker web service; health check path supported | Managed PostgreSQL | One vendor for all three; free tiers sleep/expire |
| Railway | Static via a small server or another host | Dockerfile service | PostgreSQL plugin | Usage-based billing |
| Fly.io | — | Docker; health checks | Managed/unmanaged Postgres | More operator work |
| Single small VPS | Caddy/nginx serving `dist/` with the same headers | Docker Compose | Self-managed PostgreSQL + backups | Most control, most responsibility |

Whatever the choice: both hosts must share a registrable domain for the session cookie
([CONFIGURATION.md](CONFIGURATION.md#origins-domains-and-the-session-cookie)), HTTPS everywhere, `TRUST_PROXY` set to
the platform's proxy hop count, and the health check path set to `/api/health/live` (liveness) with readiness on
`/api/health/ready` where the platform distinguishes them.

## Procedure

1. **Prerequisites:** chosen hosts; a domain with DNS access; an empty managed PostgreSQL database and a dedicated app
   role; a backup location (see [BACKUP_RESTORE.md](BACKUP_RESTORE.md)).
2. **Secrets:** fill [`deploy/env/api.staging.env.example`](../../deploy/env/api.staging.env.example) into the
   platform's secret store: new `JWT_SECRET`, `DATABASE_URL` with TLS, `WEB_ORIGIN=https://app.<domain>`,
   `TRUST_PROXY=1`, SMTP values. Optional `METRICS_TOKEN`.
3. **Web build:** `VITE_API_URL=https://api.<domain>/api pnpm --filter "./packages/*" build && pnpm --filter web build && node scripts/check-web-bundle.mjs`
   (or run the `release-candidate` workflow). Publish `apps/web/dist` including `_headers` and `_redirects`.
4. **API image:** `docker build -t jrp-api .` (or the platform builds the Dockerfile from the repository).
5. **Database:** `docker build --target migrate -t jrp-api-migrate . && docker run --rm --env-file … jrp-api-migrate`
   — applies the 11 migrations to the empty staging database.
6. **Initial accounts, safely:** do **not** run `pnpm db:seed` (refused in production) and do not enable
   self-registration. Run the bootstrap once, typing (or piping) the password on standard input:
   `docker run --rm -i --env-file … -e BOOTSTRAP_ADMIN_LOGIN=<login> jrp-api node dist/scripts/bootstrap-admin.js`
   (locally: `BOOTSTRAP_ADMIN_LOGIN=<login> pnpm --filter api exec tsx src/scripts/bootstrap-admin.ts`). It creates the
   three roles and the default permission grants on an empty database, then one Administrator who must change the
   password at first sign-in; it refuses to run when any active Administrator exists, and never prints the password.
   Create the other testers through **Users** in the app. Load synthetic workforce data with a reviewed import, never real HICOM
   data without the owner's approval and a data-protection review.
7. **HTTPS and origins:** custom domains on both hosts; confirm `WEB_ORIGIN` equals the web app origin exactly.
8. **Start the API;** check `GET https://api.<domain>/api/health/live` and `/api/health/ready` → 200.
9. **Smoke test:** sign in as each role; Administrator cannot open Execution; Supervisor opens the January plan;
   Employee sees only own records; `POST /api/auth/register` → 404; response headers include HSTS and CSP; browser
   console shows no CSP violations on signed-in pages.
10. **Backups:** schedule `scripts/db/backup.sh` (or the provider's export) and run one restore drill.
11. **Rollback:** keep the previous web artifact and image tag ([ROLLBACK.md](ROLLBACK.md)).

## Troubleshooting

| Symptom | Likely cause |
|---|---|
| API exits at start with a configuration message | `loadConfig` refused a value: read the message (it names the variable) |
| Sign-in succeeds but every page says "Please sign in" | Cookie not sent: web and API are cross-site, or `WEB_ORIGIN` mismatch |
| 403 "Cross-site request refused." on writes | Request `Origin` is not exactly `WEB_ORIGIN` |
| All users rate-limited together | `TRUST_PROXY` unset behind a proxy: every request appears to come from the proxy |
| `/api/health/ready` 503 | Database unreachable, TLS settings, or wrong credentials (see the API's `warn` log line) |
| Browser blocks API calls (CSP) | Web app built with a different `VITE_API_URL` than the API's real origin |
