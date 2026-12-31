-- Daily attendance: one register for each section and day.

-- The server's clock runs in UTC, where the school's morning can still be yesterday.
create function app.school_today() returns date
language sql stable set search_path = ''
as $$ select (now() at time zone 'Asia/Kolkata')::date $$;
grant execute on function app.school_today() to authenticated;

alter table public.attendance
  -- Where the student sat that day, which stays true after they move.
  add column section_id uuid,
  add column marked_at timestamptz not null default now(),
  add constraint attendance_section_fkey foreign key (section_id, class_id) references public.sections (id, class_id) on delete restrict,
  alter column date set default app.school_today();
update public.attendance a set section_id = s.section_id
  from public.students s where s.id = a.student_id and s.class_id = a.class_id;
create index attendance_section_date_idx on public.attendance (section_id, date);

-- Callers choose the student, day and status. The rest is filled in here.
create function app.fill_attendance() returns trigger
language plpgsql set search_path = ''
as $$
begin
  if tg_op = 'INSERT' then
    select s.class_id, s.section_id into new.class_id, new.section_id from public.students s where s.id = new.student_id;
  end if;
  if auth.uid() is not null then
    new.marked_by := auth.uid();
    new.marked_at := now();
  end if;
  return new;
end $$;
create trigger attendance_fill before insert or update of status on public.attendance
for each row execute function app.fill_attendance();

revoke insert, update on public.attendance from authenticated;
grant insert (student_id, date, status), update (status) on public.attendance to authenticated;

-- Nobody marks a day that has not come. Teachers can correct the last week, and older days are for the super admin.
create policy "attendance is marked in time" on public.attendance as restrictive for insert to authenticated
  with check (date <= app.school_today() and (date >= app.school_today() - 7 or (select app.has_role('super_admin'))));
create policy "attendance is corrected in time" on public.attendance as restrictive for update to authenticated
  using (date <= app.school_today() and (date >= app.school_today() - 7 or (select app.has_role('super_admin'))));

-- These run as the caller, so row-level security decides what they see and change.

create function public.attendance_overview(day date)
returns table (
  section_id uuid, class_name text, section_name text, class_teacher text, is_class_teacher boolean,
  students integer, present integer, absent integer, late integer, excused integer
)
language sql stable set search_path = ''
as $$
  select sec.id, c.name, sec.section_name, p.full_name, sec.class_teacher_id is not distinct from auth.uid(),
    (select count(*)::integer from public.students s where s.class_id = c.id and s.section_id = sec.id and s.status = 'Active'),
    m.present, m.absent, m.late, m.excused
  from public.sections sec
  join public.classes c on c.id = sec.class_id
  left join public.profiles p on p.id = sec.class_teacher_id
  cross join lateral (
    select count(*) filter (where a.status = 'Present')::integer as present, count(*) filter (where a.status = 'Absent')::integer as absent,
      count(*) filter (where a.status = 'Late')::integer as late, count(*) filter (where a.status = 'Excused')::integer as excused
    from public.attendance a where a.section_id = sec.id and a.date = day
  ) m
  where (select app.has_role('super_admin', 'accountant')) or app.teaches(c.id, sec.id)
  order by c.sort_order, c.name, sec.section_name
$$;

-- Everyone in the section now, and everyone who was marked in it that day.
create function public.attendance_sheet(target_section uuid, day date)
returns table (id uuid, full_name text, roll_no smallint, status public.attendance_status)
language sql stable set search_path = ''
as $$
  select s.id, s.full_name, s.roll_no, a.status
  from public.students s
  left join public.attendance a on a.student_id = s.id and a.date = day
  where s.id in (
    select n.id from public.students n where n.section_id = target_section and n.status = 'Active'
    union select m.student_id from public.attendance m where m.section_id = target_section and m.date = day
  )
  order by s.roll_no nulls last, s.full_name, s.id
$$;

-- One value instead of rows, because the API cuts long lists off at 1000 rows.
create function public.attendance_month(target_section uuid, first_day date) returns jsonb
language sql stable set search_path = ''
as $$
  with marks as (
    select a.student_id, jsonb_object_agg(extract(day from a.date)::integer, a.status) as days
    from public.attendance a
    where a.section_id = target_section and a.date >= first_day and a.date < first_day + interval '1 month'
    group by a.student_id
  )
  select coalesce(jsonb_agg(
    jsonb_build_object('id', s.id, 'full_name', s.full_name, 'roll_no', s.roll_no, 'days', coalesce(m.days, '{}'))
    order by s.roll_no nulls last, s.full_name, s.id
  ), '[]')
  from public.students s left join marks m on m.student_id = s.id
  where m.student_id is not null or (s.section_id = target_section and s.status = 'Active')
$$;

-- Saves a register in one step: {"<student id>": "Absent", ...}. Returns how many were
-- saved, leaving out students who are not in the section any more.
create function public.save_attendance(target_section uuid, day date, marks jsonb) returns integer
language plpgsql set search_path = ''
as $$
declare ids uuid[];
begin
  select array_agg(sheet.id) into ids from public.attendance_sheet(target_section, day) sheet where marks ? sheet.id::text;
  insert into public.attendance (student_id, date, status)
    select id, day, (marks ->> id::text)::public.attendance_status from unnest(ids) id
  on conflict (student_id, date) do update set status = excluded.status
    where attendance.status <> excluded.status;
  return coalesce(cardinality(ids), 0);
end $$;

grant execute on function public.attendance_overview(date), public.attendance_sheet(uuid, date),
  public.attendance_month(uuid, date), public.save_attendance(uuid, date, jsonb) to authenticated;
