# Configuration

The API validates its environment once at start-up (`apps/api/src/config.ts`, `loadConfig`) and refuses to start on a
missing or unsafe value. Templates: [`deploy/env/api.staging.env.example`](../../deploy/env/api.staging.env.example)
(server-only) and [`deploy/env/web.staging.env.example`](../../deploy/env/web.staging.env.example) (public build-time).

## API (server-only; set in the hosting platform's secret store, never in Git or the image)

| Variable | Required | Production rule | Notes |
|---|---|---|---|
| `NODE_ENV` | yes | `production` | Enables the strict checks below, `Secure` cookies and HSTS |
| `DATABASE_URL` | yes | set; no default/example password | Use the provider's TLS option (`?sslmode=require`) |
| `JWT_SECRET` | yes | ≥ 32 chars, not a placeholder, not repetitive | `openssl rand -hex 32`; one per environment; rotating signs everyone out |
| `WEB_ORIGIN` | prod | `https://` origin, no path | CORS and the cross-site write guard |
| `PORT` | no | 1–65535 | Default 4000 |
| `TRUST_PROXY` | no | `false` or a hop count 1–9 | Number of reverse proxies in front of the API; `true` is refused |
| `ALLOW_SELF_REGISTRATION` | no | `true`/`false` | Default `false` (owner decision to enable; logged as a warning) |
| `LOG_LEVEL` | no | debug/info/warn/error/silent | Default `info` (`silent` under tests) |
| `API_RATE_LIMIT_PER_MINUTE` | no | ≥ 60 | Requests per minute per signed-in user (per IP without a session); default 600; health endpoints not counted |
| `METRICS_TOKEN` | no | ≥ 24 random chars | Enables `GET /api/metrics` with `Authorization: Bearer …`; unset = 404 |
| `SMTP_HOST`, `SMTP_PORT`, `SMTP_SECURE`, `SMTP_USER`, `SMTP_PASSWORD`, `MAIL_FROM` | for recovery-code emails | warning if missing | The API checks the mail server for real (login only, nothing sent; cached 5 min when working, 30 s when failing; `lib/mail-readiness.ts`). If it is not configured, not running or refuses the login, `/api/auth/forgot-password` answers 503 for every request and `/api/auth/options` reports `passwordRecoveryByEmail: false`, so the screens say recovery is unavailable and an Administrator resets the password instead. It recovers by itself when the service is back. Gmail: `smtp.gmail.com`, port 465, `SMTP_SECURE=true`, an App Password (see `.env.example`) |
| `APP_REFERENCE_DATE` | never | **refused** | Local demonstrations only (X-15) |
| `SEED_PASSWORD` | never | not used | Development seeds only; seeds refuse production |

## Web app (build-time, public: everything ends up in JavaScript)

| Variable | Required | Notes |
|---|---|---|
| `VITE_API_URL` | yes for production builds | `https://<api-host>/api`; also sets the CSP `connect-src` |
| `VITE_AUTH_MODE` | no | `mock` only for development; production builds refuse it (`ALLOW_MOCK_BUILD=true` for an offline demo only) |
| `VITE_SHOW_DEMO_ACCOUNTS` | no | `true` lists the synthetic demo accounts on the sign-in page of a demonstration build |

## Origins, domains and the session cookie

The cookie is `SameSite=Lax` and has no `Domain` attribute. Browsers send it on the web app's API calls only when
both hosts share a registrable domain ("same site"), e.g. `app.staging.example.org` and `api.staging.example.org`.
Two unrelated platform subdomains (e.g. `*.pages.dev` and `*.onrender.com`) are *cross-site*: the cookie would not be
sent and sign-in would fail. Use a custom domain for both, or serve the API under the web app's domain through the
host's reverse proxy (`/api/*` → API). HTTPS is mandatory on both.

## Business date and time zone

Dates are calendar dates (`YYYY-MM-DD`); "today" is the server's local date. Run the API with `TZ` set to the plant's
time zone (e.g. `TZ=Asia/Kuala_Lumpur`) so day boundaries match the users'. Audit timestamps are stored in UTC.
