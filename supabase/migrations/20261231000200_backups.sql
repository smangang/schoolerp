-- Backups: what the backup service has done, and what it should do next.

create table public.backup_runs (
  id uuid primary key default gen_random_uuid(),
  created_at timestamptz not null default now(),
  -- Null when the schedule started it.
  requested_by uuid references public.profiles (id) on delete set null,
  started_at timestamptz,
  finished_at timestamptz,
  file_name text,
  size_bytes bigint,
  error text,
  -- When someone last saved a copy somewhere else.
  downloaded_at timestamptz
);
create index backup_runs_created_idx on public.backup_runs (created_at desc);
-- One at a time.
create unique index backup_runs_one_open on public.backup_runs ((true)) where finished_at is null;

alter table public.backup_runs enable row level security;
grant select on public.backup_runs to authenticated;
create policy "super admin reads backups" on public.backup_runs for select to authenticated
  using ((select app.has_role('super_admin')));
grant select, update (downloaded_at) on public.backup_runs to service_role;

create function public.request_backup() returns void
language plpgsql security definer set search_path = ''
as $$
begin
  if not app.has_role('super_admin') then
    raise exception 'Only a super admin can make a backup' using errcode = '42501';
  end if;
  insert into public.backup_runs (requested_by) values (auth.uid()) on conflict do nothing;
end $$;
revoke execute on function public.request_backup() from public, anon;
grant execute on function public.request_backup() to authenticated;

-- For the backup service. Returns the run to do now, or null.
-- A backup is due every day at 3 pm, when the day's attendance is in. If the PC was
-- off then, it is due as soon as the PC is on again. After a failure it waits half an hour.
create function app.claim_backup(moment timestamptz default now()) returns uuid
language plpgsql set search_path = ''
as $$
declare
  claimed uuid;
  slot timestamptz := (date_trunc('day', (moment at time zone 'Asia/Kolkata') - interval '15 hours') + interval '15 hours') at time zone 'Asia/Kolkata';
begin
  update public.backup_runs set started_at = moment where finished_at is null and started_at is null returning id into claimed;
  if claimed is null
     and not exists (select 1 from public.backup_runs where finished_at is null)
     and not exists (select 1 from public.backup_runs where file_name is not null and started_at >= slot)
     and not exists (select 1 from public.backup_runs where error is not null and finished_at > moment - interval '30 minutes') then
    insert into public.backup_runs (started_at) values (moment) returning id into claimed;
  end if;
  return claimed;
end $$;
revoke execute on function app.claim_backup(timestamptz) from public, anon, authenticated;
