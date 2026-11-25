#!/usr/bin/env bash
# Consistent PostgreSQL backup (Phase 4A; docs/operations/BACKUP_RESTORE.md).
#
#   BACKUP_DATABASE_URL=postgresql://... scripts/db/backup.sh <output-directory> [--keep N]
#
# - pg_dump custom format (-Fc): one consistent snapshot, compressed, restorable table by table.
# - The connection string comes only from BACKUP_DATABASE_URL and is never printed.
# - The output directory must be outside this Git repository; files are created with mode 600.
# - The dump is verified (pg_restore --list must read it) and a SHA-256 checksum is written next to it.
# - --keep N deletes the oldest dumps of the same database in that directory beyond the newest N.
set -euo pipefail
umask 077

out="${1:-}"; keep=""
if [[ "${2:-}" == "--keep" ]]; then keep="${3:-}"; fi
[[ -n "${BACKUP_DATABASE_URL:-}" ]] || { echo "BACKUP_DATABASE_URL is not set." >&2; exit 2; }
[[ -n "$out" ]] || { echo "usage: BACKUP_DATABASE_URL=... $0 <output-directory> [--keep N]" >&2; exit 2; }
[[ -z "$keep" || "$keep" =~ ^[1-9][0-9]*$ ]] || { echo "--keep needs a positive number." >&2; exit 2; }
mkdir -p "$out"
out="$(cd "$out" && pwd)"
repo="$(cd "$(dirname "$0")/../.." && pwd)"
case "$out/" in "$repo"/*) echo "Refusing to write a backup inside the repository ($repo)." >&2; exit 2;; esac

# Database name from the URL path (without query string), for the file name only.
db="$(printf '%s' "$BACKUP_DATABASE_URL" | sed -E 's#^[a-z]+://[^/]*/([^?]*).*$#\1#')"
[[ "$db" =~ ^[A-Za-z0-9_-]+$ ]] || { echo "Could not read a database name from BACKUP_DATABASE_URL." >&2; exit 2; }
stamp="$(date -u +%Y%m%dT%H%M%SZ)"
file="$out/${db}_${stamp}.dump"

pg_dump --format=custom --no-owner --no-privileges --file="$file" --dbname="$BACKUP_DATABASE_URL"
pg_restore --list "$file" > /dev/null || { echo "Verification failed: pg_restore cannot read $file" >&2; exit 1; }
tables="$(pg_restore --list "$file" | grep -c ' TABLE DATA ' || true)"
( cd "$out" && sha256sum "$(basename "$file")" > "$(basename "$file").sha256" )
chmod 600 "$file" "$file.sha256" 2>/dev/null || true
echo "Backup written: $file ($(du -h "$file" | cut -f1), $tables tables with data); checksum in $(basename "$file").sha256"

if [[ -n "$keep" ]]; then
  mapfile -t old < <(ls -1t "$out/${db}_"*.dump 2>/dev/null | tail -n +"$((keep + 1))")
  for f in "${old[@]}"; do rm -f -- "$f" "$f.sha256"; echo "Removed old backup: $(basename "$f")"; done
fi
