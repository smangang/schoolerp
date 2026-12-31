# Shared by backup.sh and restore.sh.
# A backup is one .tar file: database.dump, info.txt and the uploaded files.

BACKUPS=/backups
STORAGE=/var/lib/storage
export PGHOST=supabase-db PGUSER=supabase_admin PGPASSWORD="$POSTGRES_PASSWORD" PGCONNECT_TIMEOUT=10
export PGOPTIONS='-c client_min_messages=warning'

query() { psql --no-psqlrc --quiet --tuples-only --no-align --set ON_ERROR_STOP=1 "$@"; }
log() { echo "$(date -u '+%F %T') $*" >&2; }

list_backups() {
  find "$BACKUPS" -maxdepth 1 -name 'school-backup-????-??-??-????.tar' | sed 's,.*/,,' | sort -r
}

# What an interrupted backup leaves behind.
remove_partial() { rm -f "${BACKUPS:?}"/school-backup-*.partial; }

# Makes one backup. Sets FILE and SIZE, or PROBLEM with a sentence for the super admin.
make_backup() {
  FILE='' SIZE='' PROBLEM=''
  local work name part need free code=0
  work=$(mktemp -d) || { PROBLEM='The disk is full.'; return 1; }
  remove_partial
  # Names go by the minute. Waits for the next one rather than replace a backup.
  while name="school-backup-$(query -d postgres -c "select to_char(now() at time zone 'Asia/Kolkata', 'YYYY-MM-DD-HH24MI')")" \
    && [ -e "$BACKUPS/$name.tar" ]; do sleep 5; done
  if [ "$name" = school-backup- ]; then
    PROBLEM='The database did not answer.'
  else
    part="$BACKUPS/$name.partial"
    need=$(( $(du -sk "$STORAGE" | cut -f1) + $(query -d postgres -c "select pg_database_size('postgres') / 1024") + 102400 ))
    free=$(df -Pk "$BACKUPS" | awk 'NR == 2 { print $4 }')
    if [ "${free:-0}" -lt "$need" ]; then
      PROBLEM="The disk with the backups folder is too full. This backup needs $(( need / 1024 )) MB free."
    # The Realtime service keeps only its own setup in _realtime, locked with this PC's keys.
    elif ! nice pg_dump -d postgres --format=custom --exclude-schema=_realtime --file="$work/database.dump" \
      || ! pg_restore --file=/dev/null "$work/database.dump"; then
      PROBLEM='The database could not be copied.'
    else
      query -d postgres -c "select 'School: ' || school_name || E'\nMade: ' || to_char(now() at time zone 'Asia/Kolkata', 'DD Mon YYYY HH24:MI') from public.system_settings" > "$work/info.txt"
      # Files come after the database, so every file the database knows about is there.
      # Code 1 only means a file changed meanwhile. Stored files are only added or removed, never changed.
      nice tar --create --file="$part" --xattrs --xattrs-include='user.*' --transform='s,^\./,files/,' \
        --directory="$work" database.dump info.txt \
        --directory="$STORAGE" --exclude=./.restoring --exclude=./.before-restore ./ || code=$?
      if [ "$code" -gt 1 ] || ! tar --list --file="$part" > "$work/list" || ! grep -qx database.dump "$work/list" \
        || ! mv -f "$part" "$BACKUPS/$name.tar"; then
        PROBLEM='The backup file could not be written.'
      else
        FILE="$name.tar"
        SIZE=$(stat -c %s "$BACKUPS/$FILE")
      fi
    fi
  fi
  rm -rf "${work:?}"
  [ -z "$PROBLEM" ] || remove_partial
  [ -n "$FILE" ]
}

# Reads backup names, newest first, and prints those no longer needed. Keeps everything
# since the date given, then the last one of 7 days, 5 weeks and 12 months.
to_remove() {
  local since=$1 name day week month last_day='' last_week='' last_month='' keep
  local -i d=0 w=0 m=0
  while read -r name; do
    day=${name:14:10}
    week=$(date -d "$day" +%G-%V)
    month=${day:0:7}
    keep=0
    [[ $day < $since ]] || keep=1
    if [ "$day" != "$last_day" ] && [ $d -lt 7 ]; then d+=1; keep=1; fi
    if [ "$week" != "$last_week" ] && [ $w -lt 5 ]; then w+=1; keep=1; fi
    if [ "$month" != "$last_month" ] && [ $m -lt 12 ]; then m+=1; keep=1; fi
    last_day=$day last_week=$week last_month=$month
    [ $keep = 1 ] || echo "$name"
  done
}

remove_old_backups() {
  local name
  list_backups | to_remove "$(date -d "@$(( $(date +%s) - 172800 ))" +%F)" | while read -r name; do
    log "Removing old backup $name"
    rm -f "${BACKUPS:?}/${name:?}"
  done
}
