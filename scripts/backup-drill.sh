#!/usr/bin/env bash
# Backup and restore drill (BUILD_PLAN 5.7), LOCAL STACK ONLY. Never point this at staging or production.
# Dumps the local Supabase database (public schema data + auth users), restores it into a scratch database inside
# the same container, compares row counts table by table, then drops the scratch database.
# Staging drill: use Supabase's own backups (dashboard > Database > Backups, or PITR) and run the same row-count
# comparison against the restored project. That is Manish's action.
set -euo pipefail

CONTAINER="${DRILL_CONTAINER:-supabase_db_project-x}"
case "$CONTAINER" in *project-x) ;; *) echo "refusing: container $CONTAINER is not the local project-x stack" >&2; exit 2 ;; esac
SCRATCH=drill_restore
ERR=$(mktemp)
DUMP=/tmp/drill.dump
PSQL=(docker exec -i "$CONTAINER" psql -U postgres -v ON_ERROR_STOP=1 -qAt)

start=$(date +%s)
docker exec "$CONTAINER" pg_dump -U postgres -d postgres -Fc --schema=public --schema=auth --no-owner --no-privileges -f "$DUMP"
dump_bytes=$(docker exec "$CONTAINER" stat -c %s "$DUMP")

"${PSQL[@]}" -d postgres -c "drop database if exists $SCRATCH;" -c "create database $SCRATCH;"
# Supabase roles and extensions exist cluster-wide, so a plain restore into a fresh database works.
"${PSQL[@]}" -d "$SCRATCH" -c "create extension if not exists pgcrypto;" >/dev/null
docker exec "$CONTAINER" pg_restore -U postgres -d "$SCRATCH" --no-owner --no-privileges "$DUMP" 2> "$ERR" || true
# A fresh database already has schema "public"; that one restore error is expected and ignored.
restore_errors=$(grep "error:" "$ERR" | grep -vc 'schema "public" already exists' || true)
grep "error:" "$ERR" | grep -v 'schema "public" already exists' | head -5 >&2 || true
end=$(date +%s)

counts() {
  "${PSQL[@]}" -d "$1" -c "select string_agg(t || '=' || n, ' ' order by t) from (
    select c.relname t, (xpath('/row/n/text()', query_to_xml(format('select count(*) n from %I.%I', n.nspname, c.relname), false, true, '')))[1]::text::int n
    from pg_class c join pg_namespace n on n.oid = c.relnamespace where n.nspname = 'public' and c.relkind = 'r') x;"
}
src=$(counts postgres)
dst=$(counts "$SCRATCH")
users_src=$("${PSQL[@]}" -d postgres -c "select count(*) from auth.users")
users_dst=$("${PSQL[@]}" -d "$SCRATCH" -c "select count(*) from auth.users")
"${PSQL[@]}" -d postgres -c "drop database $SCRATCH;"
docker exec "$CONTAINER" rm -f "$DUMP"

echo "dump_bytes=$dump_bytes seconds=$((end - start)) restore_errors=$restore_errors"
echo "auth.users source=$users_src restored=$users_dst"
if [ "$src" = "$dst" ] && [ "$users_src" = "$users_dst" ]; then
  echo "row counts match for every public table ($(echo "$src" | wc -w | tr -d ' ') tables)"
else
  echo "MISMATCH"; echo "source:   $src"; echo "restored: $dst"; exit 1
fi
