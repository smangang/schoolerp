#!/bin/bash
# Runs all the time. Makes a backup when one is due or the super admin asks for it.
set -uo pipefail
. /backup/common.sh
trap 'exit 0' TERM INT

pause() { sleep "$1" & wait $!; }

# Whatever was open when the service stopped will never finish.
until query -d postgres -c "update public.backup_runs set finished_at = now(), error = 'The server was stopped before the backup finished.' where started_at is not null and finished_at is null" 2>/dev/null; do pause 5; done
remove_partial
log 'Backup service is ready'

while true; do
  run=$(query -d postgres -c 'select app.claim_backup()' 2>/dev/null)
  if [ -n "$run" ]; then
    log 'Backup started'
    if make_backup; then
      log "Backup saved: $FILE ($SIZE bytes)"
      remove_old_backups
    else
      log "Backup failed: $PROBLEM"
    fi
    query -d postgres -v run="$run" -v file="$FILE" -v size="$SIZE" -v problem="$PROBLEM" <<'SQL' || log 'The result could not be recorded'
update public.backup_runs
  set finished_at = now(), file_name = nullif(:'file', ''), size_bytes = nullif(:'size', '')::bigint, error = nullif(:'problem', '')
  where id = :'run';
SQL
  fi
  pause 5
done
