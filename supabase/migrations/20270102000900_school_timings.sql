-- School timings: sets such as Summer and Winter, each used from its date every year until the next one begins.
-- They are the same for the whole school, and the website shows them.

create table public.school_timings (
  name text not null check (name = trim(name) and length(name) between 1 and 40),
  from_month smallint not null,
  from_day smallint not null,
  day_start time not null,
  day_end time not null check (day_end > day_start),
  -- [{"start": "09:00", "end": "09:40"}, ...] in the order of the periods. Every set has the same number of them.
  periods jsonb not null,
  primary key (from_month, from_day),
  -- 2000 was a leap year, so 29 February is allowed. An impossible date cannot be made.
  check (make_date(2000, from_month, from_day) is not null)
);
create unique index school_timings_name_idx on public.school_timings (lower(name));
alter table public.school_timings enable row level security;
revoke all on public.school_timings from anon, authenticated;
grant select on public.school_timings to anon, authenticated;
create policy "anyone reads the timings" on public.school_timings for select to anon, authenticated using (true);

-- The table of periods still says which periods there are, for the lessons. Its times only count while a school has saved no timings.
revoke insert, update, delete on public.periods from authenticated;
drop policy "super admin manages" on public.periods;
drop function public.save_periods(jsonb);

-- The times of the periods on a day. Before the first date of a year, the last set of the year before still runs.
create function public.periods_on(day date) returns table (period_no smallint, start_time time, end_time time)
language sql stable set search_path = ''
as $$
  with now as (
    select t.periods from public.school_timings t
    order by (t.from_month, t.from_day) <= (extract(month from periods_on.day), extract(day from periods_on.day)) desc, t.from_month desc, t.from_day desc limit 1
  )
  select e.place::smallint, (e.item ->> 'start')::time, (e.item ->> 'end')::time from now, jsonb_array_elements(now.periods) with ordinality as e(item, place)
  union all
  select p.period_no, p.start_time, p.end_time from public.periods p where not exists (select 1 from now)
  order by 1
$$;

-- Replaces all sets at once, so that they always have the same periods.
create function public.save_timings(list jsonb) returns void
language plpgsql security definer set search_path = ''
as $$
declare many integer := jsonb_array_length(list -> 0 -> 'periods');
begin
  if not app.has_role('super_admin') then
    raise exception 'Only a super admin can change the school timings' using errcode = '42501';
  end if;
  if jsonb_array_length(list) not between 1 and 4 or many is null or many not between 1 and 12 then
    raise exception 'There must be 1 to 4 sets with 1 to 12 periods' using errcode = '23514';
  end if;
  delete from public.school_timings where true;
  insert into public.school_timings (name, from_month, from_day, day_start, day_end, periods)
    select trim(t.name), t.from_month, t.from_day, t.day_start, t.day_end,
      (select jsonb_agg(jsonb_build_object('start', to_char((e.item ->> 'start')::time, 'HH24:MI'), 'end', to_char((e.item ->> 'end')::time, 'HH24:MI')) order by e.place)
        from jsonb_array_elements(t.periods) with ordinality as e(item, place))
    from jsonb_to_recordset(list) as t(name text, from_month smallint, from_day smallint, day_start time, day_end time, periods jsonb);
  if exists (
    select 1 from public.school_timings t cross join lateral (
      select (e.item ->> 'start')::time as starts, (e.item ->> 'end')::time as ends, lag((e.item ->> 'end')::time) over (order by e.place) as before
      from jsonb_array_elements(t.periods) with ordinality as e(item, place)
    ) p
    where jsonb_array_length(t.periods) <> many or p.starts is null or p.ends is null or p.ends <= p.starts or p.starts < p.before or p.starts < t.day_start or p.ends > t.day_end
  ) then
    raise exception 'The periods do not fit' using errcode = '23514';
  end if;

  delete from public.periods p where p.period_no > many;
  insert into public.periods (period_no, start_time, end_time)
    select e.place, (e.item ->> 'start')::time, (e.item ->> 'end')::time from jsonb_array_elements(list -> 0 -> 'periods') with ordinality as e(item, place)
  on conflict (period_no) do update set start_time = excluded.start_time, end_time = excluded.end_time;
  -- The periods of the demo data are the school's own from now on, so removing that data leaves them.
  delete from app.demo_items d where d.kind = 'periods';
end $$;

revoke all on function public.periods_on(date), public.save_timings(jsonb) from public, anon, authenticated;
grant execute on function public.periods_on(date), public.save_timings(jsonb) to authenticated;

create or replace function public.uncovered_lessons() returns integer
language sql stable security definer set search_path = ''
as $$
  select count(*)::integer
  from public.timetables t join public.periods_on(app.school_today()) p on p.period_no = t.period_no
  where app.has_role('super_admin') and not app.is_holiday(app.school_today()) and t.day_of_week = extract(isodow from app.school_today()) and p.end_time > (now() at time zone 'Asia/Kolkata')::time
    and app.away_on(t.teacher_id, app.school_today())
    and not exists (select 1 from public.substitutions c where c.day = app.school_today() and c.section_id = t.section_id and c.period_no = t.period_no)
$$;

create or replace function public.my_covers() returns table (day date, period smallint, start_time time, end_time time, section_id uuid, section text, subject text, room text, absent text)
language sql stable security definer set search_path = ''
as $$
  select c.day, c.period_no, p.start_time, p.end_time, c.section_id, k.name || ' ' || s.section_name, u.name, t.room_no, a.full_name
  from public.substitutions c
  join lateral public.periods_on(c.day) p on p.period_no = c.period_no
  join public.sections s on s.id = c.section_id join public.classes k on k.id = s.class_id
  join public.subjects u on u.id = c.subject_id join public.profiles a on a.id = c.absent_id
  left join public.timetables t on t.section_id = c.section_id and t.period_no = c.period_no and t.day_of_week = extract(isodow from c.day)
  where c.teacher_id = auth.uid() and c.day >= app.school_today() and app.has_role('teacher') and not app.is_holiday(c.day)
  order by c.day, c.period_no
$$;

-- A school with period times starts with them in both sets, so nothing changes until the super admin edits one.
insert into public.school_timings (name, from_month, from_day, day_start, day_end, periods)
  select s.name, s.month, 1, min(p.start_time), max(p.end_time),
    jsonb_agg(jsonb_build_object('start', to_char(p.start_time, 'HH24:MI'), 'end', to_char(p.end_time, 'HH24:MI')) order by p.period_no)
  from (values ('Summer', 3), ('Winter', 11)) as s(name, month) cross join public.periods p
  where not exists (select 1 from app.demo_items d where d.kind = 'periods')
  group by s.name, s.month;
