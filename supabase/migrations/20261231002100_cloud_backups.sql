-- A copy of every backup in the school's own Cloudflare R2 bucket, locked before it leaves the school.

alter table public.system_settings
  -- Since when copies are made. Null while they are off.
  add column cloud_backup_since timestamptz,
  add column cloud_backup_host text check (cloud_backup_host ~ '^[0-9a-f]{32}(\.(eu|us|fedramp))?\.r2\.cloudflarestorage\.com$'),
  add column cloud_backup_bucket text check (cloud_backup_bucket ~ '^[a-z0-9][a-z0-9-]{1,61}[a-z0-9]$'),
  add column cloud_backup_key_id text check (length(cloud_backup_key_id) <= 200),
  -- Encrypted by the portal, like the tunnel token. The checks refuse plain values.
  add column cloud_backup_secret text check (cloud_backup_secret like 'v1:%'),
  -- The recovery key that opens the copies. The school also has it on paper.
  add column cloud_backup_recovery_key text check (cloud_backup_recovery_key like 'v1:%'),
  -- Why the latest copy could not be made. Empty again after the next one that is.
  add column cloud_backup_error text check (length(cloud_backup_error) <= 500),
  add constraint cloud_backup_is_complete check (
    cloud_backup_since is null or (cloud_backup_host is not null and cloud_backup_bucket is not null and cloud_backup_key_id is not null and cloud_backup_secret is not null and cloud_backup_recovery_key is not null)
  );
grant select (cloud_backup_since, cloud_backup_host, cloud_backup_bucket, cloud_backup_key_id, cloud_backup_error) on public.system_settings to authenticated;
grant update (cloud_backup_since, cloud_backup_host, cloud_backup_bucket, cloud_backup_key_id, cloud_backup_secret, cloud_backup_recovery_key, cloud_backup_error) on public.system_settings to authenticated;

-- When the copy in the cloud was complete.
alter table public.backup_runs add column cloud_at timestamptz;
grant update (cloud_at) on public.backup_runs to service_role;
