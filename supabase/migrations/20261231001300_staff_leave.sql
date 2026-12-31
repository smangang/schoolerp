-- Leave of teachers and accountants: they ask, and the super admin decides.

create table public.staff_leave (
  -- Made by the browser, so that a request sent twice is kept once.
  id uuid primary key,
  staff_id uuid not null references public.profiles (id) on delete cascade,
  kind text not null check (kind in ('Casual', 'Medical', 'Earned', 'Duty', 'Other')),
  starts date not null,
  ends date not null check (ends between starts and starts + 180),
  half_day boolean not null default false check (not half_day or starts = ends),
  reason text not null check (length(trim(reason)) between 1 and 500),
  status text not null default 'Pending' check (status in ('Pending', 'Approved', 'Declined', 'Withdrawn')),
  created_at timestamptz not null default now(),
  decided_by uuid references public.profiles (id) on delete set null,
  decided_at timestamptz,
  reply text check (length(reply) <= 500)
);
create index staff_leave_staff_idx on public.staff_leave (staff_id, starts desc);
create index staff_leave_status_idx on public.staff_leave (status, starts);
create index staff_leave_decider_idx on public.staff_leave (decided_by);

-- Read here, and written only by the functions below, which keep the rules.
alter table public.staff_leave enable row level security;
revoke all on public.staff_leave from anon, authenticated;
grant select on public.staff_leave to authenticated;
create policy "staff read own leave" on public.staff_leave for select to authenticated
  using (staff_id = (select auth.uid()) and (select app.has_role('teacher', 'accountant')));
create policy "super admin reads leave" on public.staff_leave for select to authenticated
  using ((select app.has_role('super_admin')));

-- One change at a time for each person, so that two requests cannot both find the days free.
create function app.check_leave_free(staff uuid, request uuid, first_day date, last_day date) returns void
language plpgsql security definer set search_path = ''
as $$
begin
  perform pg_advisory_xact_lock(hashtextextended('staff_leave ' || staff, 0));
  if exists (
    select 1 from public.staff_leave l
    where l.staff_id = staff and l.id <> request and l.status in ('Pending', 'Approved') and l.starts <= last_day and l.ends >= first_day
  ) then raise exception 'These days are in another request' using errcode = 'LV001'; end if;
end $$;

create function public.request_leave(request uuid, leave_kind text, first_day date, last_day date, half boolean, leave_reason text) returns void
language plpgsql security definer set search_path = ''
as $$
begin
  if not app.has_role('teacher', 'accountant') then raise exception 'Only staff ask for leave' using errcode = '42501'; end if;
  -- Medical leave is often written down afterwards.
  if first_day not between app.school_today() - 30 and app.school_today() + 366 then
    raise exception 'These days are too far away' using errcode = '23514';
  end if;
  perform app.check_leave_free(auth.uid(), request, first_day, last_day);
  insert into public.staff_leave (id, staff_id, kind, starts, ends, half_day, reason)
    values (request, auth.uid(), leave_kind, first_day, last_day, half, leave_reason);
end $$;

-- Before the first day, or as long as nobody has decided.
create function public.withdraw_leave(request uuid) returns void
language plpgsql security definer set search_path = ''
as $$
begin
  update public.staff_leave l set status = 'Withdrawn'
    where l.id = request and l.staff_id = auth.uid() and app.has_role('teacher', 'accountant')
      and (l.status = 'Pending' or (l.status = 'Approved' and l.starts > app.school_today()));
  if not found then raise exception 'This leave can no longer be withdrawn' using errcode = 'no_data_found'; end if;
end $$;

-- A decision can be changed later. A request that was withdrawn cannot be decided.
create function public.decide_leave(request uuid, approve boolean, answer text default null) returns void
language plpgsql security definer set search_path = ''
as $$
declare asked public.staff_leave;
begin
  if not app.has_role('super_admin') then raise exception 'Only the super admin decides' using errcode = '42501'; end if;
  select * into asked from public.staff_leave l where l.id = request;
  if approve and found then perform app.check_leave_free(asked.staff_id, request, asked.starts, asked.ends); end if;
  update public.staff_leave l set status = case when approve then 'Approved' else 'Declined' end, reply = nullif(trim(answer), ''), decided_by = auth.uid(), decided_at = now()
    where l.id = request and l.status <> 'Withdrawn';
  if not found then raise exception 'This request was withdrawn' using errcode = 'no_data_found'; end if;
end $$;

revoke all on function app.check_leave_free(uuid, uuid, date, date), public.request_leave(uuid, text, date, date, boolean, text), public.withdraw_leave(uuid),
  public.decide_leave(uuid, boolean, text) from public, anon, authenticated;
grant execute on function public.request_leave(uuid, text, date, date, boolean, text), public.withdraw_leave(uuid), public.decide_leave(uuid, boolean, text) to authenticated;
