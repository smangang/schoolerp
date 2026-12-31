#!/bin/bash
# Used by restore-backup.bat. "choose" asks which backup, "apply" puts it back.
set -uo pipefail
. /backup/common.sh
CHOICE="$BACKUPS/.restore-choice"
NEW="$STORAGE/.restoring"
OLD="$STORAGE/.before-restore"
fail() { echo; echo "  $*"; exit 1; }

if [ "${1:-}" = choose ]; then
  rm -f "${CHOICE:?}"
  mapfile -t names < <(list_backups)
  [ ${#names[@]} -gt 0 ] || fail 'There are no backups in the backups folder. Copy a school-backup file into it first.'
  echo; echo '  Backups, newest first:'; echo
  for i in "${!names[@]}"; do
    n=${names[$i]}
    printf '  %3d   %s  %s:%s\n' $((i + 1)) "${n:14:10}" "${n:25:2}" "${n:27:2}"
  done
  echo; read -rp '  Number of the backup to put back (Enter to stop): ' number
  [[ $number =~ ^[0-9]{1,4}$ ]] && [ "$((10#$number))" -ge 1 ] && [ "$((10#$number))" -le ${#names[@]} ] || fail 'Nothing was changed.'
  name=${names[$((10#$number - 1))]}
  info=$(tar --extract --to-stdout --file="$BACKUPS/$name" info.txt 2>/dev/null) || fail 'This file is damaged. Choose another one. Nothing was changed.'
  echo; echo "$info" | sed 's/^/  /'
  echo; echo '  Everything entered in the portal after this backup will be replaced.'
  echo '  A backup of the portal as it is now is made first.'
  echo; read -rp '  Type RESTORE to go on: ' word
  [ "$word" = RESTORE ] || fail 'Nothing was changed.'
  echo "$name" > "$CHOICE"
  exit 0
fi

[ "${1:-}" = apply ] || fail 'Use restore-backup.bat.'
name=$(cat "$CHOICE" 2>/dev/null) || fail 'No backup was chosen.'
rm -f "${CHOICE:?}"
source="$BACKUPS/$name"
[ -f "$source" ] || fail "$name is not in the backups folder."

# 1. Prepare everything next to the running data, so a bad file changes nothing.
work=$(mktemp -d) || fail 'The disk is full. Nothing was changed.'
trap 'rm -rf "${work:?}"' EXIT
abandon() {
  query -d template1 -c 'drop database if exists school_restoring with (force)'
  rm -rf "${NEW:?}"
  fail "$* Nothing was changed."
}
rm -rf "${NEW:?}"; mkdir -p "$NEW"
echo '  Checking the backup...'
tar --extract --file="$source" --directory="$work" database.dump \
  && tar --extract --file="$source" --directory="$NEW" --xattrs --xattrs-include='user.*' --strip-components=1 files/ \
  || abandon 'This file is damaged or the disk is full.'
query -d template1 -c 'drop database if exists school_restoring with (force)' -c 'create database school_restoring template template0 owner postgres' \
  || abandon 'The database did not answer.'
pg_restore --dbname=school_restoring --exit-on-error "$work/database.dump" || abandon 'The database in this backup could not be read.'
[ "$(query -d school_restoring -c "select count(*) > 0 from public.profiles where role = 'super_admin' and is_active")" = t ] \
  || abandon 'This backup has no super admin, so nobody could sign in.'
# Internet access stays off until someone checks the result. The backup could also be from another PC,
# where the saved tunnel token was locked with a different key.
query -d school_restoring <<'SQL' || abandon 'The database could not be prepared.'
create schema if not exists _realtime authorization supabase_admin;
update public.system_settings set online_access_enabled = false;
delete from public.backup_runs where finished_at is null;
SQL

# 2. Keep what is there now.
echo '  Making a backup of the portal as it is now...'
kept=1
if make_backup; then echo "  Saved as $FILE"; else kept=0; echo "  That did not work: $PROBLEM The old data stays on this PC instead."; fi

# 3. Swap. Both renames happen together or not at all.
echo '  Putting the backup back...'
swapped=0
query -d template1 -c 'drop database if exists school_before_restore with (force)' || abandon 'The database is busy.'
for _ in 1 2 3 4 5 6 7 8 9 10; do
  # Background workers come back by themselves, so ending them and renaming must be close together.
  if query -d template1 > "$work/swap.log" 2>&1 <<'SQL'
select count(pg_terminate_backend(pid)) from pg_stat_activity where datname in ('postgres', 'school_restoring');
begin;
-- Settings and rights of the database itself are not in the dump. Those of this PC are kept.
update pg_db_role_setting set setdatabase = (select oid from pg_database where datname = 'school_restoring')
  where setdatabase = (select oid from pg_database where datname = 'postgres');
update pg_database set datacl = (select datacl from pg_database where datname = 'postgres') where datname = 'school_restoring';
alter database postgres rename to school_before_restore;
alter database school_restoring rename to postgres;
commit;
SQL
  then swapped=1; break; fi
  sleep 1
done
[ $swapped = 1 ] || { cat "$work/swap.log"; abandon 'The database is in use.'; }

rm -rf "${OLD:?}"; mkdir -p "$OLD"
find "$STORAGE" -mindepth 1 -maxdepth 1 ! -name .restoring ! -name .before-restore -exec mv {} "$OLD/" \;
find "$NEW" -mindepth 1 -maxdepth 1 -exec mv {} "$STORAGE/" \;
rmdir "$NEW"
# The old data is in the backup made a moment ago.
if [ $kept = 1 ]; then
  query -d template1 -c 'drop database if exists school_before_restore with (force)'
  rm -rf "${OLD:?}"
fi
echo '  The backup is back in place.'
