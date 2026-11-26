# Security architecture and Phase 4A review

Status: implemented and tested locally (branch `feature/phase-4a-production-readiness`). Nothing is deployed. Items
marked *residual* are tracked in [BACKLOG.md](BACKLOG.md).

## Architecture in one paragraph

A static React app (no server code, no secrets) calls the Express API with an HttpOnly, SameSite=Lax session cookie.
The API re-reads the user's role, permissions and account status from PostgreSQL on every request, so deactivation,
role changes and password changes take effect immediately. Every route enforces its own permission on the server
(D-34); the web app only hides navigation. Employees are scoped to their own linked employee record on the server.

## Authentication and sessions

| Control | Implementation |
|---|---|
| Password storage | bcrypt, cost 10 (`apps/api/src/lib/accounts.ts`); hashes never leave the API |
| Password policy | 8–72 characters, letters and digits (`passwordField`); 72 is bcrypt's input limit |
| Sign-in | Same message and timing for unknown login and wrong password (dummy hash comparison) |
| Brute force | 10 attempts per 15 minutes per client IP on login, password change, registration and reset; 5 on forgot-password |
| Session | HS256 JWT (user id + session version), 8 h, in an HttpOnly cookie; `Secure` in production; `SameSite=Lax` |
| Revocation | Password change/reset raises `session_version` (signs out every session); deactivation and role changes apply on the next request |
| Logout | Revokes this device's persistent session and clears the cookie; other devices stay signed in ([SESSIONS.md](SESSIONS.md)). **Requires migration 0012** (applied to `planner_test` only so far); without it cookie-only outside production, and production refuses to start |
| Password reset | 32 random bytes, only the SHA-256 stored, single use, 5 minutes, constant response (no enumeration) |
| Secrets | `JWT_SECRET` ≥ 32 characters, not a placeholder, not repetitive in production; refused otherwise |

### Registration policy (Phase 4A)

Public self-registration is **disabled by default**. `POST /api/auth/register` answers 404 before reading the body
unless the server runs with `ALLOW_SELF_REGISTRATION=true`. Accounts are created by an Administrator (`users.manage`).
The web app asks `GET /api/auth/options` and fails closed: without a confirmed `selfRegistration: true` it shows
"Accounts are created by your administrator" and no form. Enabling it is a documented owner decision; even then a
registration can only create an Employee account linked to an existing, unlinked employee record matched by number and
name, and a `roleId` in the request is ignored. Tests: `routes/production-security.test.ts`, `routes/auth-hardening.test.ts`.

## Authorisation (RBAC and object level)

The approved policy (docs/decisions.md, "Pre-PR cleanup") is tested twice: as default grants and as endpoint
enforcement under those grants (`lib/rbac-defaults.test.ts`, `routes/date-selection.test.ts`, `routes/*`).

- Administrator: users, roles, settings, master data; read-only planning, dashboard, reports. No execution, no
  assessments, no plan generation or decisions.
- Supervisor: planning, decisions, execution, assessments/reassessments, gaps, reports. No users or roles.
- Employee: `self.view` only; every `/api/me/*` route and the competency snapshot use the session's employee id and
  ignore any id in the request (BOLA tests in `date-selection.test.ts`, `competency-snapshot.test.ts`).
- Privilege escalation: role permissions change only with `roles.manage`; the Administrator's account-management
  permissions cannot be removed; a user cannot change their own role (`production-security.test.ts`).
- Reports and exports: the printable report is assembled in the browser from the same authorised API calls; there is
  no separate export endpoint to protect.

## Response headers

- API (`middleware/security-headers.ts`): `Content-Security-Policy: default-src 'none'; frame-ancestors 'none'; …`,
  `X-Frame-Options: DENY`, `nosniff`, `Referrer-Policy: no-referrer`, `Permissions-Policy`, COOP/CORP,
  `Cache-Control: no-store`, and HSTS in production. Implemented in ~20 lines instead of adding `helmet` (no new
  dependency); tested on 2xx, 4xx and error responses.
- Web app: the production build emits `dist/_headers` (Cloudflare Pages / Netlify format) with a CSP of
  `script-src 'self'`, `connect-src 'self' <API origin>`, `frame-ancestors 'none'`, `object-src 'none'`. Styles need
  `'unsafe-inline'` because sonner and react-style-singleton inject `<style>` elements; Google Fonts is the only
  third-party origin (*residual R-08: self-host the fonts*). Verified in headless Chrome: 0 CSP violations on the
  public pages of the production build, and **0 violations, 0 exceptions, 0 console errors on 24 signed-in page visits and a dialog for all
  three roles** (dialogs, date filters, matrix history, execution, dashboards, printable report), with the production
  bundle served under its CSP and the API reverse-proxied on the same origin.

## Proxy, CORS, CSRF

- `TRUST_PROXY` is a hop count (default none); `true` is refused, so a client cannot spoof `X-Forwarded-For` to
  evade the rate limiter (test: 12 attempts with 12 different forwarded IPs are still limited).
- CORS allows exactly `WEB_ORIGIN` with credentials. State-changing requests from another origin are refused
  (`same-origin.ts`), on top of `SameSite=Lax`.

## Mock sign-in and demonstration mode

- `VITE_AUTH_MODE=mock` is for development. `vite build` refuses it in production mode unless `ALLOW_MOCK_BUILD=true`
  (an explicitly offline demo build); CI proves the refusal. Such a build is written to `dist-offline-demo/` (git-ignored),
  never `dist/`; an attempt to write it into any `dist` folder is refused; its CSP allows no API origin; it shows an
  "Offline demonstration" banner; and it fails `check-web-bundle.mjs`, so it cannot pass the release workflow. It talks
  to no server, so it cannot expose real data.
- The demo password is injected at build time only into mock builds; API-mode bundles contain an empty string, and the
  mock login refuses empty passwords. `scripts/check-web-bundle.mjs` fails the build if `demo1234`, a source map or the
  value of any server-only secret appears in `apps/web/dist`.
- Demo accounts are listed on the sign-in page only in development, mock mode, or with `VITE_SHOW_DEMO_ACCOUNTS=true`.
- `APP_REFERENCE_DATE` is refused when `NODE_ENV=production`; it never affects sessions, tokens, rate limits, reset
  links or audit timestamps (X-15).
- Seeds and `migrate dev/reset` refuse production and non-local databases (`scripts/guard-dev-database.mjs`).

## Logging

JSON lines with request ids; sensitive keys (password, token, cookie, authorization, secret, session, hash…) are
redacted at any depth; strings truncated; access logs carry the route pattern, status, duration and user id only — no
query strings, bodies or employee details. Unexpected errors return a generic message plus the request id.

## Full-stack checklist (20 points)

| # | Category | Applies | Existing / added control | Evidence | Residual |
|---|---|---|---|---|---|
| 1 | SQL injection | Yes | Prisma queries; raw SQL only as tagged templates (parameterised) | code review, `grep $queryRawUnsafe` = 0 in app code | – |
| 2 | XSS | Yes | React escaping; no `dangerouslySetInnerHTML`; strict `script-src 'self'` CSP | code review, CSP check | style `'unsafe-inline'` (R-08) |
| 3 | CSRF | Yes | SameSite=Lax, CORS allow-list, cross-site write guard | `analytics.test.ts`, `production-security.test.ts` | – |
| 4 | SSRF | Low | The API makes no outbound requests from user input; SMTP host is configuration only | code review | – |
| 5 | Broken object-level authorisation | Yes | Session-derived employee id on every self-service route | BOLA tests | – |
| 6 | Broken function-level authorisation | Yes | `requirePermission` on every route; every route is probed without a session: only the documented public ones answer | `auth-hardening.test.ts` (every route probed), RBAC tests | – |
| 7 | Authentication/session | Yes | See above | tests | logout does not revoke the JWT (R-03) |
| 8 | Password storage/reset | Yes | bcrypt; hashed single-use reset tokens | `auth-hardening.test.ts` | bcrypt cost 10 (R-12) |
| 9 | Privilege escalation/insecure defaults | Yes | Registration off; locked admin permissions; secure config defaults | tests | – |
| 10 | CORS | Yes | Single origin; https in production | config tests | – |
| 11 | Cookies | Yes | HttpOnly, Secure (prod), SameSite=Lax | code review | `__Host-` prefix not used (R-13) |
| 12 | Headers/CSP | Yes | API and web headers | tests, CSP check | as above |
| 13 | Rate limiting | Yes | Per-IP limits on auth routes; per-user (or per-IP) API limit, 600/min default; proxy-safe; bounded memory | `production-security.test.ts` | in-memory, single instance (R-04) |
| 14 | Sensitive data exposure | Yes | `no-store`; generic errors; minimal health/metrics output | tests | – |
| 15 | Logging/error leakage | Yes | Redacting structured logger; request ids | `logger.test.ts`, error test | – |
| 16 | Dependencies/supply chain | Yes | Frozen lockfile; `pnpm audit --audit-level=high` in CI; gitleaks | CI | 1 moderate advisory in a web build tool (R-09) |
| 17 | File upload | No | No upload endpoints (evidence is a text note) | code review | – |
| 18 | Configuration/environment | Yes | `loadConfig` fails fast; templates separate public and server-only values | `config.test.ts` | – |
| 19 | Source maps/build exposure | Yes | `sourcemap: false`; bundle check | `check-web-bundle.mjs` | – |
| 20 | Input validation/resource limits | Yes | Zod on every input; 100 kB bodies (now 413, was 500); page and range caps | `performance-smoke.test.ts` | – |

A category is listed as covered only where the control was read in the code and exercised by a test or check; the
"Residual" column records what remains.
