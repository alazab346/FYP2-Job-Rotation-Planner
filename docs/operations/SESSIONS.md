# Persistent sessions and secure logout

**Status (2026-11-27):** code implemented; migration `prisma/migrations/0012_user_session` and the `UserSession` model
are in place, and the migration is **applied to `planner_test` only** (owner approval for the test database). All 13
database-mode session tests pass there. `planner`, `planner_smoke` and any staging database do **not** have it yet:
each needs its own approval and a verified backup. A database without the table runs in *legacy* session mode outside
production (previous behaviour, start-up warning); production **refuses to start** without it.

## Before: how sessions worked

An HS256 JWT in an HttpOnly cookie carries the user id (`sub`) and the account's `session_version` (`sv`), valid 8 h.
Every request re-reads the user (status, role, permissions) and compares `sv` with `session_version`, which password
change, password reset and deactivation increase (signing out *every* device). Logout only cleared the cookie: a
copied token stayed valid until it expired.

## After: design

| Element | Choice | Why |
|---|---|---|
| Session secret | 32 random bytes (base64url, 43 chars), new on every sign-in | Unguessable; no session fixation |
| JWT | adds claim `sid` = the secret; same key, algorithm, lifetime and cookie | No new library or cookie change |
| Storage | table `user_session(session_hash PK, user_id FK, created_at, expires_at, revoked_at)` | Only `SHA-256(secret)` is stored: a database leak cannot be replayed (and tokens also need `JWT_SECRET`) |
| No personal data | no IP address, user agent or device name | Data minimisation |
| Validation (each request) | valid JWT → active user with matching `session_version` → row with that hash **and** that user id, not revoked, `expires_at` in the future | Primary-key lookup; fails closed on a database error |
| Tokens without `sid` | refused once the table exists | Old tokens cannot bypass the check |
| Logout | `UPDATE … SET revoked_at` for this session only; cookie cleared; idempotent 204; **503** if the update fails | Other devices stay signed in; never claims a revocation that did not happen |
| New sign-in in the same browser | the previous cookie's session is revoked first | No orphaned sessions |
| Password change | `session_version` +1 (all old tokens invalid), all rows revoked, this device gets a new session | Unchanged policy, now also visible in the table |
| Password reset / admin reset / deactivation | `session_version` +1 and all rows revoked | Unchanged policy; deactivation already raised the version |
| Expiry | `expires_at` = sign-in + 8 h, same as the JWT | One lifetime |
| Cleanup | at start-up and hourly: delete rows expired or revoked more than 24 h ago, batches of 1 000, at most 20 batches per run | Bounded, idempotent; index on `expires_at` |
| Account deletion (D-36) | `ON DELETE CASCADE` | Sessions disappear with the account |

Concurrency: a request whose session check runs after the logout `UPDATE` commits is refused; a request already past
its check finishes (standard read-committed semantics). Two concurrent logouts both answer 204; one changes the row.

## Threat model

| Threat | Mitigation | Residual |
|---|---|---|
| Copied token used after logout | Row revoked; every request checks it | None after the migration |
| Database leak | Hashes only; JWT key not in the database | Attacker with DB write access could insert a hash — but then also needs `JWT_SECRET` to sign a token |
| `JWT_SECRET` leak | Tokens can be forged, but only for a `sid` whose row exists and is live for that user | Rotate the secret and revoke all rows (procedure below) |
| Session table unavailable | Requests fail (no fall-back to "allow") | Availability depends on the database, as for every page already |
| Cost / DoS | One extra primary-key lookup per authenticated request; per-user rate limit (600/min); bounded purge | Each request now uses the pool twice (user + session) |
| Rolling deployment (old and new API together) | Old API ignores `sid` and accepts tokens the new API refuses → a revoked token could still work on an old instance | Deploy as **stop old → migrate → start new** (single instance), never side by side |

## Deployment sequence (after approval)

1. Approval recorded for the target database.
2. Verified backup: `BACKUP_DATABASE_URL=… scripts/db/backup.sh /secure/backups --keep 14`.
3. Stop the API.
4. Apply: `pnpm db:deploy` (or the image's `migrate` target) — creates only the new table.
5. Start the new API; its log shows `"authStore":"database"`. Everyone signs in again once (old tokens have no `sid`).
6. Verify: `pnpm db:check`, sign in/out on two browsers, the revoked one gets 401, the other stays signed in.

## Rollback

- **Code only:** redeploy the previous API image. It ignores the table (and `sid`), so tokens keep working until they
  expire; logout returns to cookie-only. No data is lost.
- **Schema:** `DROP TABLE user_session;` removes only session rows (everyone signs in again). No workforce, planning,
  execution or assessment data is touched. Do this only after the previous code is running.
- **Emergency "sign everyone out":** `UPDATE user_session SET revoked_at = now() AT TIME ZONE 'UTC' WHERE revoked_at IS NULL;`
  (or rotate `JWT_SECRET`, which invalidates every token immediately).
