#!/bin/bash
# Applies each file in /migrations once, in name order, each in one transaction.
# Uses the Supabase CLI's history table, so `supabase migration list` agrees.
set -euo pipefail

psql() { command psql --no-psqlrc --quiet --set ON_ERROR_STOP=1 "$@"; }

psql <<'SQL'
set client_min_messages = warning;
create schema if not exists supabase_migrations;
create table if not exists supabase_migrations.schema_migrations (
  version text primary key, statements text[], name text
);
SQL

for file in /migrations/*.sql; do
  base=$(basename "$file" .sql)
  version=${base%%_*}
  name=${base#*_}
  if [ "$(psql -tAc "select 1 from supabase_migrations.schema_migrations where version = '$version'")" = "1" ]; then
    continue
  fi
  echo "Applying $base"
  psql --single-transaction -f "$file" \
    -c "insert into supabase_migrations.schema_migrations (version, name) values ('$version', '$name')"
done

psql -c "notify pgrst, 'reload schema'"
echo "Database is up to date"
