#!/usr/bin/env bash
# Restore a backup into a NEW, EMPTY database (Phase 4A; docs/operations/BACKUP_RESTORE.md).
#
#   RESTORE_DATABASE_URL=postgresql://.../jrp_restore_check scripts/db/restore.sh <file.dump> --confirm <database-name>
#
# Safety rules (the script never creates, drops or overwrites a database):
# - the target database must already exist, be empty (no tables in schema public) and match --confirm exactly;
# - the local development, smoke and test databases (planner, planner_smoke, planner_test) are refused as targets;
# - the dump's checksum is verified when a .sha256 file is present;
# - pg_restore runs in a single transaction and stops at the first error, so a failed restore leaves nothing behind.
set -euo pipefail

file="${1:-}"; flag="${2:-}"; confirm="${3:-}"
[[ -n "${RESTORE_DATABASE_URL:-}" ]] || { echo "RESTORE_DATABASE_URL is not set." >&2; exit 2; }
[[ -f "$file" && "$flag" == "--confirm" && -n "$confirm" ]] || { echo "usage: RESTORE_DATABASE_URL=... $0 <file.dump> --confirm <database-name>" >&2; exit 2; }

db="$(printf '%s' "$RESTORE_DATABASE_URL" | sed -E 's#^[a-z]+://[^/]*/([^?]*).*$#\1#')"
[[ "$db" == "$confirm" ]] || { echo "The target database is '$db', not '$confirm'. Refusing." >&2; exit 2; }
case "$db" in planner|planner_smoke|planner_test) echo "Refusing to restore into '$db' (protected local database)." >&2; exit 2;; esac

if [[ -f "$file.sha256" ]]; then
  ( cd "$(dirname "$file")" && sha256sum --check --status "$(basename "$file").sha256" ) || { echo "Checksum mismatch for $file. Refusing." >&2; exit 1; }
fi
pg_restore --list "$file" > /dev/null || { echo "$file is not a readable pg_dump archive." >&2; exit 1; }

tables="$(psql "$RESTORE_DATABASE_URL" -tAc "SELECT count(*) FROM information_schema.tables WHERE table_schema = 'public'")"
[[ "$tables" == "0" ]] || { echo "Target database '$db' is not empty ($tables tables). Restore only into a new, empty database." >&2; exit 2; }

pg_restore --no-owner --no-privileges --single-transaction --exit-on-error --dbname="$RESTORE_DATABASE_URL" "$file"
echo "Restored $(basename "$file") into '$db'. Verify with: DATABASE_URL=<that database> pnpm db:check (and prisma migrate status)."
