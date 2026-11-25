# Backups, migrations and restore

**Status:** scripts written and tested locally for the backup path and every refusal path. A real restore has **not**
been performed: it needs a new, empty database, which requires the owner's approval. No hosted backups exist yet.

## Backup — `scripts/db/backup.sh`

```sh
BACKUP_DATABASE_URL='postgresql://…/jrp' scripts/db/backup.sh /secure/backups/jrp --keep 14
```

- `pg_dump -Fc` (one consistent snapshot, compressed), `--no-owner --no-privileges`.
- Refuses an output directory inside the repository; files are mode 600; the URL is never printed.
- Verifies the archive with `pg_restore --list` and writes a `.sha256` checksum.
- `--keep N` prunes the oldest dumps of that database in the directory.
- Tested: dump of `planner_test` (24 tables with data, verified, checksum written); refusal of an in-repository path.

**Retention (recommendation for the pilot):** daily dumps kept 14 days, weekly kept 8 weeks, plus one dump taken
immediately before every migration and kept until the next release is stable. A managed database's own point-in-time
recovery, when available, complements but does not replace exported dumps.

**Storage and access:** encrypted storage outside the hosting account of the database (e.g. a separate bucket with
server-side encryption and versioning), write access only for the backup job, read access only for named operators.
Backup credentials are a separate read-only database role, kept in the secret store, never in Git.

## Restore — `scripts/db/restore.sh`

```sh
# 1. Create a NEW, empty database yourself (the script never creates, drops or overwrites one).
# 2. Restore into it:
RESTORE_DATABASE_URL='postgresql://…/jrp_restore_check' scripts/db/restore.sh /secure/backups/jrp/jrp_….dump --confirm jrp_restore_check
# 3. Verify: DATABASE_URL=<that database> pnpm prisma migrate status && pnpm db:check
```

Safety: the target must match `--confirm`, must be empty, and may not be `planner`, `planner_smoke` or
`planner_test`; the checksum is verified; `pg_restore --single-transaction --exit-on-error` leaves nothing behind on
failure. Tested refusals: each protected name, a `--confirm` mismatch, a tampered checksum.

**Restore drill (to schedule after approval):** restore the latest staging dump into a throwaway database, run
`prisma migrate status`, `pnpm db:check` and a sign-in smoke test, record the duration, then drop the throwaway
database.

## Migrations in releases

- Releases use `prisma migrate deploy` only (`pnpm db:deploy`, or the image's `migrate` target) as a separate step
  before the new API version starts. `migrate dev`, `migrate reset` and seeds are refused in production and against
  non-local databases (`scripts/guard-dev-database.mjs`, seed guards).
- Order: verified backup → `migrate deploy` → start the new API → readiness → smoke test.
- Classify each migration before release: **additive** (new tables/columns/indexes: the previous API version keeps
  working, so code can be rolled back without touching the schema) or **destructive** (drops, type changes, data
  rewrites: needs a tested forward-fix or the pre-migration dump). A fresh staging database applies all 11 existing
  migrations from empty; the latest, 0011, is additive (columns, the `execution_event` table, indexes, constraints).
- Prisma has no automatic down-migrations. Recovery is either a reviewed forward migration or restoring the
  pre-migration dump into a new database and switching to it (losing writes made after the dump).
