-- Substitutes: who takes the lessons of a teacher on approved leave, for one day.

create table public.substitutions (
  day date not null,
  section_id uuid not null references public.sections (id) on delete cascade,
  period_no smallint not null,
  -- As they were that day, which stays true after the timetable changes.
  subject_id uuid not null references public.subjects (id) on delete cascade,
  absent_id uuid not null references public.profiles (id) on delete cascade,
  teacher_id uuid not null references public.profiles (id) on delete cascade,
  primary key (day, section_id, period_no),
  constraint substitutions_teacher unique (teacher_id, day, period_no),
  check (teacher_id <> absent_id)
);
create index substitutions_absent_idx on public.substitutions (absent_id);
create index substitutions_section_idx on public.substitutions (section_id);
create index substitutions_subject_idx on public.substitutions (subject_id);
-- Reached only through the functions below.
alter table public.substitutions enable row level security;
revoke all on public.substitutions from anon, authenticated;

-- The lesson is still in the timetable, its teacher is away, and the substitute is here and free.
create function app.cover_fits(c public.substitutions) returns boolean
language sql stable security definer set search_path = ''
as $$
  select exists (
      select 1 from public.timetables t
      where t.section_id = c.section_id and t.day_of_week = extract(isodow from c.day) and t.period_no = c.period_no and t.teacher_id = c.absent_id and t.subject_id = c.subject_id
    )
    and exists (select 1 from public.staff_leave l where l.staff_id = c.absent_id and l.status = 'Approved' and c.day between l.starts and l.ends)
    and exists (select 1 from public.profiles p where p.id = c.teacher_id and p.role = 'teacher' and p.is_active)
    and not app.away_on(c.teacher_id, c.day)
    and not exists (select 1 from public.timetables t where t.teacher_id = c.teacher_id and t.day_of_week = extract(isodow from c.day) and t.period_no = c.period_no)
$$;

-- Leave, the timetable and accounts can change after a substitute was chosen. Checked at the end of
-- the transaction, because saving a timetable removes a lesson before it puts it back.
create function app.drop_stale_covers() returns trigger
language plpgsql security definer set search_path = ''
as $$
begin
  delete from public.substitutions c where c.day >= app.school_today() and not app.cover_fits(c);
  return null;
end $$;
create constraint trigger covers_follow_timetable after insert or update or delete on public.timetables
  deferrable initially deferred for each row execute function app.drop_stale_covers();
create constraint trigger covers_follow_leave after insert or update on public.staff_leave
  deferrable initially deferred for each row execute function app.drop_stale_covers();
create constraint trigger covers_follow_accounts after update of role, is_active on public.profiles
  deferrable initially deferred for each row execute function app.drop_stale_covers();

-- For that one day a substitute sees the section like its other teachers, so that they can mark its attendance.
create or replace function app.teaches(class uuid, section uuid) returns boolean
language sql stable security definer set search_path = ''
as $$
  select app.has_role('teacher') and (
    exists (select 1 from public.sections s where s.class_id = class and (section is null or s.id = section) and s.class_teacher_id = auth.uid())
    or exists (select 1 from public.subjects s where s.class_id = class and s.teacher_id = auth.uid())
    or exists (select 1 from public.timetables t where t.class_id = class and (section is null or t.section_id = section) and t.teacher_id = auth.uid())
    or exists (select 1 from public.substitutions c where c.teacher_id = auth.uid() and c.day = app.school_today() and c.section_id = section)
  )
$$;

-- One day for the super admin: the lessons of teachers who are away, and who could take them.
create function public.cover_day(day date) returns jsonb
language sql stable security definer set search_path = ''
as $$
  with lessons as (
    -- From today on as the timetable stands, and earlier days as they were kept.
    select t.section_id, t.period_no, t.subject_id, t.teacher_id as absent_id, l.half_day, c.teacher_id as substitute_id
    from public.timetables t
    join public.staff_leave l on l.staff_id = t.teacher_id and l.status = 'Approved' and cover_day.day between l.starts and l.ends
    left join public.substitutions c on c.day = cover_day.day and c.section_id = t.section_id and c.period_no = t.period_no
    where cover_day.day >= app.school_today() and t.day_of_week = extract(isodow from cover_day.day)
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

-- Saves the lessons that changed: [{"section": id, "period": 1, "teacher": id or null}, ...].
create function public.save_cover(day date, changes jsonb) returns void
language plpgsql security definer set search_path = ''
as $$
begin
  if not app.has_role('super_admin') then raise exception 'Only a super admin chooses substitutes' using errcode = '42501'; end if;
  if save_cover.day not between app.school_today() and app.school_today() + 366 then raise exception 'This day cannot be changed' using errcode = '23514'; end if;
  delete from public.substitutions c using jsonb_to_recordset(changes) as x(section uuid, period smallint)
    where c.day = save_cover.day and c.section_id = x.section and c.period_no = x.period;
  if exists (
    select 1 from jsonb_to_recordset(changes) as x(section uuid, period smallint, teacher uuid)
    where x.teacher is not null and not exists (
      select 1 from public.timetables t where t.section_id = x.section and t.period_no = x.period and t.day_of_week = extract(isodow from save_cover.day)
    )
  ) then raise exception 'This lesson was moved' using errcode = '23514'; end if;
  insert into public.substitutions (day, section_id, period_no, subject_id, absent_id, teacher_id)
    select save_cover.day, x.section, x.period, t.subject_id, t.teacher_id, x.teacher
    from jsonb_to_recordset(changes) as x(section uuid, period smallint, teacher uuid)
    join public.timetables t on t.section_id = x.section and t.period_no = x.period and t.day_of_week = extract(isodow from save_cover.day)
    where x.teacher is not null;
  if exists (select 1 from public.substitutions c where c.day = save_cover.day and not app.cover_fits(c)) then
    raise exception 'This substitute is not free' using errcode = '23514';
  end if;
end $$;

-- For a teacher who calls in the morning: one day of approved leave, which the super admin can decline later.
create function public.record_absence(request uuid, teacher uuid, day date) returns void
language plpgsql security definer set search_path = ''
as $$
begin
  if not app.has_role('super_admin') then raise exception 'Only a super admin records this' using errcode = '42501'; end if;
  if record_absence.day not between app.school_today() and app.school_today() + 366
    or not exists (select 1 from public.profiles p where p.id = teacher and p.role = 'teacher' and p.is_active) then
    raise exception 'This cannot be recorded' using errcode = '23514';
  end if;
  perform app.check_leave_free(teacher, request, record_absence.day, record_absence.day);
  insert into public.staff_leave (id, staff_id, kind, starts, ends, reason, status, decided_by, decided_at)
    values (request, teacher, 'Other', record_absence.day, record_absence.day, 'Recorded by the school', 'Approved', auth.uid(), now());
end $$;

-- Lessons today that have no teacher and are not over yet. Half a day of leave does not say which half, so it does not count.
create function public.uncovered_lessons() returns integer
language sql stable security definer set search_path = ''
as $$
  select count(*)::integer
  from public.timetables t join public.periods p on p.period_no = t.period_no
  where app.has_role('super_admin') and t.day_of_week = extract(isodow from app.school_today()) and p.end_time > (now() at time zone 'Asia/Kolkata')::time
    and app.away_on(t.teacher_id, app.school_today())
    and not exists (select 1 from public.substitutions c where c.day = app.school_today() and c.section_id = t.section_id and c.period_no = t.period_no)
$$;

-- What the signed-in teacher takes for others, from today on.
create function public.my_covers() returns table (day date, period smallint, start_time time, end_time time, section_id uuid, section text, subject text, room text, absent text)
language sql stable security definer set search_path = ''
as $$
  select c.day, c.period_no, p.start_time, p.end_time, c.section_id, k.name || ' ' || s.section_name, u.name, t.room_no, a.full_name
  from public.substitutions c
  join public.periods p on p.period_no = c.period_no
  join public.sections s on s.id = c.section_id join public.classes k on k.id = s.class_id
  join public.subjects u on u.id = c.subject_id join public.profiles a on a.id = c.absent_id
  left join public.timetables t on t.section_id = c.section_id and t.period_no = c.period_no and t.day_of_week = extract(isodow from c.day)
  where c.teacher_id = auth.uid() and c.day >= app.school_today() and app.has_role('teacher')
  order by c.day, c.period_no
$$;

-- For families: who takes a lesson of the child in the coming week. It does not say why.
create function public.family_covers(target_student uuid) returns table (day date, period smallint, subject text, teacher text)
language sql stable security definer set search_path = ''
as $$
  select c.day, c.period_no, u.name, p.full_name
  from public.students st join public.substitutions c on c.section_id = st.section_id
  join public.subjects u on u.id = c.subject_id join public.profiles p on p.id = c.teacher_id
  where st.id = target_student and app.is_family_of(target_student) and c.day between app.school_today() and app.school_today() + 6
  order by c.day, c.period_no
$$;

revoke all on function app.cover_fits(public.substitutions), app.drop_stale_covers(), public.cover_day(date), public.save_cover(date, jsonb), public.record_absence(uuid, uuid, date),
  public.uncovered_lessons(), public.my_covers(), public.family_covers(uuid) from public, anon, authenticated;
grant execute on function public.cover_day(date), public.save_cover(date, jsonb), public.record_absence(uuid, uuid, date), public.uncovered_lessons(), public.my_covers(), public.family_covers(uuid) to authenticated;
