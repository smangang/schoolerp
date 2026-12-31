-- Days without school. Sundays are known already and need no entry.
create table public.holidays (
  id uuid primary key default gen_random_uuid(),
  name text not null check (length(trim(name)) between 1 and 80),
  starts date not null check (starts >= '2000-01-01'),
  ends date not null check (ends between starts and starts + 120),
  -- False when only the students stay at home, so that leave on these days still counts.
  staff_off boolean not null default true,
  -- One name for each day.
  constraint holidays_apart exclude using gist (daterange(starts, ends, '[]') with &&)
);

alter table public.holidays enable row level security;
revoke all on public.holidays from anon, authenticated;
grant select, insert, update, delete on public.holidays to authenticated;
create policy "members read holidays" on public.holidays for select to authenticated using ((select app.is_member()));
create policy "super admin manages holidays" on public.holidays for all to authenticated
  using ((select app.has_role('super_admin'))) with check ((select app.has_role('super_admin')));

create function app.is_holiday(day date) returns boolean
language sql stable security definer set search_path = ''
as $$ select exists (select 1 from public.holidays h where is_holiday.day between h.starts and h.ends) $$;
revoke execute on function app.is_holiday(date) from public, anon, authenticated;

-- There are no lessons to take over on a holiday. Substitutes chosen before it was entered are kept but
-- not shown, and count again if the holiday is taken back. Otherwise these functions are as they were.
create or replace function public.cover_day(day date) returns jsonb
language sql stable security definer set search_path = ''
as $$
  with lessons as (
    -- From today on as the timetable stands, and earlier days as they were kept.
    select t.section_id, t.period_no, t.subject_id, t.teacher_id as absent_id, l.half_day, c.teacher_id as substitute_id
    from public.timetables t
    join public.staff_leave l on l.staff_id = t.teacher_id and l.status = 'Approved' and cover_day.day between l.starts and l.ends
    left join public.substitutions c on c.day = cover_day.day and c.section_id = t.section_id and c.period_no = t.period_no
    where cover_day.day >= app.school_today() and not app.is_holiday(cover_day.day) and t.day_of_week = extract(isodow from cover_day.day)
    union all
    select c.section_id, c.period_no, c.subject_id, c.absent_id, false, c.teacher_id
    from public.substitutions c where c.day = cover_day.day and cover_day.day < app.school_today()
  )
  select jsonb_build_object(
    'lessons', coalesce((
      select jsonb_agg(jsonb_build_object('section_id', l.section_id, 'section', c.name || ' ' || s.section_name, 'period', l.period_no, 'subject', u.name,
        'absent_id', l.absent_id, 'absent', a.full_name, 'half', l.half_day, 'substitute_id', l.substitute_id, 'substitute', p.full_name) order by a.full_name, a.id, l.period_no)
      from lessons l join public.sections s on s.id = l.section_id join public.classes c on c.id = s.class_id join public.subjects u on u.id = l.subject_id
      join public.profiles a on a.id = l.absent_id left join public.profiles p on p.id = l.substitute_id
    ), '[]'),
    'teachers', coalesce((
      select jsonb_agg(jsonb_build_object('id', p.id, 'full_name', p.full_name,
        'half', exists (select 1 from public.staff_leave l where l.staff_id = p.id and l.status = 'Approved' and cover_day.day between l.starts and l.ends),
        'busy', (select coalesce(jsonb_agg(t.period_no), '[]') from public.timetables t where t.teacher_id = p.id and t.day_of_week = extract(isodow from cover_day.day)),
        'sections', (select coalesce(jsonb_agg(w.section_id), '[]') from app.who_teaches() w where w.teacher_id = p.id),
        'covers', (select count(*) from public.substitutions c where c.teacher_id = p.id and c.day between cover_day.day - 30 and cover_day.day - 1)) order by p.full_name, p.id)
      from public.profiles p where p.role = 'teacher' and p.is_active and not app.away_on(p.id, cover_day.day)
    ), '[]'))
  where app.has_role('super_admin')
$$;

create or replace function public.uncovered_lessons() returns integer
language sql stable security definer set search_path = ''
as $$
  select count(*)::integer
  from public.timetables t join public.periods p on p.period_no = t.period_no
  where app.has_role('super_admin') and not app.is_holiday(app.school_today()) and t.day_of_week = extract(isodow from app.school_today()) and p.end_time > (now() at time zone 'Asia/Kolkata')::time
    and app.away_on(t.teacher_id, app.school_today())
    and not exists (select 1 from public.substitutions c where c.day = app.school_today() and c.section_id = t.section_id and c.period_no = t.period_no)
$$;

create or replace function public.my_covers() returns table (day date, period smallint, start_time time, end_time time, section_id uuid, section text, subject text, room text, absent text)
language sql stable security definer set search_path = ''
as $$
  select c.day, c.period_no, p.start_time, p.end_time, c.section_id, k.name || ' ' || s.section_name, u.name, t.room_no, a.full_name
  from public.substitutions c
  join public.periods p on p.period_no = c.period_no
  join public.sections s on s.id = c.section_id join public.classes k on k.id = s.class_id
  join public.subjects u on u.id = c.subject_id join public.profiles a on a.id = c.absent_id
  left join public.timetables t on t.section_id = c.section_id and t.period_no = c.period_no and t.day_of_week = extract(isodow from c.day)
  where c.teacher_id = auth.uid() and c.day >= app.school_today() and app.has_role('teacher') and not app.is_holiday(c.day)
  order by c.day, c.period_no
$$;

create or replace function public.family_covers(target_student uuid) returns table (day date, period smallint, subject text, teacher text)
language sql stable security definer set search_path = ''
as $$
  select c.day, c.period_no, u.name, p.full_name
  from public.students st join public.substitutions c on c.section_id = st.section_id
  join public.subjects u on u.id = c.subject_id join public.profiles p on p.id = c.teacher_id
  where st.id = target_student and app.is_family_of(target_student) and c.day between app.school_today() and app.school_today() + 6 and not app.is_holiday(c.day)
  order by c.day, c.period_no
$$;
