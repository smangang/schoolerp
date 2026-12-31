-- Parent-teacher meetings. The super admin sets a day for some classes, and parents book times with the teachers of their child.

create table public.meetings (
  id uuid primary key,
  title text not null check (length(trim(title)) between 1 and 80),
  -- Such as where to come.
  note text check (length(note) <= 500),
  held_on date not null,
  starts time not null,
  ends time not null,
  slot_minutes smallint not null check (slot_minutes in (5, 10, 15, 20, 30)),
  created_at timestamptz not null default now(),
  check (ends >= starts + make_interval(mins => slot_minutes) and ends > starts)
);
create index meetings_held_idx on public.meetings (held_on);

create table public.meeting_classes (
  meeting_id uuid not null references public.meetings (id) on delete cascade,
  class_id uuid not null references public.classes (id) on delete cascade,
  primary key (meeting_id, class_id)
);
create index meeting_classes_class_idx on public.meeting_classes (class_id);

create table public.meeting_bookings (
  meeting_id uuid not null references public.meetings (id) on delete cascade,
  teacher_id uuid not null references public.profiles (id) on delete cascade,
  starts time not null,
  -- Empty when the teacher keeps the time free.
  student_id uuid references public.students (id) on delete cascade,
  -- Empty when the school booked it.
  parent_id uuid references public.profiles (id) on delete set null,
  booked_at timestamptz not null default now(),
  constraint meeting_bookings_slot primary key (meeting_id, teacher_id, starts),
  constraint meeting_bookings_student unique (meeting_id, teacher_id, student_id),
  constraint meeting_bookings_parent unique (meeting_id, parent_id, starts)
);
create index meeting_bookings_student_idx on public.meeting_bookings (student_id);
create index meeting_bookings_parent_idx on public.meeting_bookings (parent_id);
create index meeting_bookings_teacher_idx on public.meeting_bookings (teacher_id);

alter table public.meetings enable row level security;
alter table public.meeting_classes enable row level security;
-- Without policies: read and written by the functions below.
alter table public.meeting_bookings enable row level security;
revoke all on public.meetings, public.meeting_classes, public.meeting_bookings from anon, authenticated;
grant select, delete on public.meetings to authenticated;
grant select on public.meeting_classes to authenticated;
create policy "super admin manages meetings" on public.meetings for all to authenticated
  using ((select app.has_role('super_admin'))) with check ((select app.has_role('super_admin')));
create policy "teachers read their meetings" on public.meetings for select to authenticated
  using ((select app.has_role('teacher')) and exists (select 1 from public.meeting_classes c where c.meeting_id = id and app.teaches(c.class_id, null)));
create policy "staff read meeting classes" on public.meeting_classes for select to authenticated
  using ((select app.has_role('super_admin', 'teacher')));

-- Who teaches in each section: its class teacher, the teachers of its subjects and those in its timetable.
create function app.who_teaches() returns table (section_id uuid, teacher_id uuid, subjects text)
language sql stable security definer set search_path = ''
as $$
  select w.section_id, w.teacher_id, coalesce(string_agg(distinct w.subject, ', ' order by w.subject), 'Class teacher')
  from (
    select s.id as section_id, s.class_teacher_id as teacher_id, null::text as subject from public.sections s
    union all select s.id, u.teacher_id, u.name from public.sections s join public.subjects u on u.class_id = s.class_id
    union all select t.section_id, t.teacher_id, u.name from public.timetables t join public.subjects u on u.id = t.subject_id
  ) w
  join public.profiles p on p.id = w.teacher_id and p.role = 'teacher' and p.is_active
  group by w.section_id, w.teacher_id
$$;

create function app.away_on(teacher uuid, day date) returns boolean
language sql stable security definer set search_path = ''
as $$
  select exists (select 1 from public.staff_leave l where l.staff_id = teacher and l.status = 'Approved' and not l.half_day and day between l.starts and l.ends)
$$;

-- Whether a time is one of the meeting's slots.
create function app.is_slot(meeting public.meetings, slot time) returns boolean
language sql immutable set search_path = ''
as $$
  select slot >= meeting.starts and slot - meeting.starts <= meeting.ends - meeting.starts - make_interval(mins => meeting.slot_minutes)
    and extract(epoch from slot - meeting.starts)::integer % (meeting.slot_minutes * 60) = 0
$$;

-- Adds a meeting or changes one. Once a time is booked only the title and the note can change.
create function public.save_meeting(target_meeting uuid, new_title text, new_note text, day date, first_time time, last_time time, minutes smallint, class_ids uuid[]) returns void
language plpgsql security definer set search_path = ''
as $$
declare old public.meetings; chosen uuid[];
begin
  if not app.has_role('super_admin') then raise exception 'Only the super admin sets meetings' using errcode = '42501'; end if;
  select array_agg(c.id order by c.id) into chosen from public.classes c where c.id = any (class_ids);
  if chosen is null then raise exception 'No classes' using errcode = '23514'; end if;
  select * into old from public.meetings m where m.id = target_meeting for update;
  if not found or (day, first_time, last_time, minutes) is distinct from (old.held_on, old.starts, old.ends, old.slot_minutes)
    or chosen is distinct from (select array_agg(c.class_id order by c.class_id) from public.meeting_classes c where c.meeting_id = target_meeting) then
    if exists (select 1 from public.meeting_bookings b where b.meeting_id = target_meeting) then raise exception 'Times are booked' using errcode = 'MT001'; end if;
    if day < app.school_today() then raise exception 'This day has passed' using errcode = '23514'; end if;
  end if;
  insert into public.meetings (id, title, note, held_on, starts, ends, slot_minutes) values (target_meeting, new_title, new_note, day, first_time, last_time, minutes)
    on conflict (id) do update set title = excluded.title, note = excluded.note, held_on = excluded.held_on, starts = excluded.starts, ends = excluded.ends, slot_minutes = excluded.slot_minutes;
  delete from public.meeting_classes c where c.meeting_id = target_meeting and c.class_id <> all (chosen);
  insert into public.meeting_classes select target_meeting, id from unnest(chosen) id on conflict do nothing;
end $$;

-- For the super admin: every teacher who takes part, with how many times are booked.
create function public.meeting_teachers(target_meeting uuid) returns table (id uuid, full_name text, away boolean, booked integer)
language sql stable security definer set search_path = ''
as $$
  select p.id, p.full_name, app.away_on(p.id, m.held_on),
    (select count(*)::integer from public.meeting_bookings b where b.meeting_id = m.id and b.teacher_id = p.id and b.student_id is not null)
  from public.meetings m join public.profiles p on p.id in (
    select w.teacher_id from app.who_teaches() w join public.sections s on s.id = w.section_id join public.meeting_classes c on c.class_id = s.class_id and c.meeting_id = m.id
    union select b.teacher_id from public.meeting_bookings b where b.meeting_id = m.id
  )
  where m.id = target_meeting and app.has_role('super_admin')
  order by p.full_name, p.id
$$;

-- One teacher's times, for that teacher and the super admin, with the students who can still be booked.
create function public.meeting_sheet(target_meeting uuid, target_teacher uuid) returns jsonb
language sql stable security definer set search_path = ''
as $$
  select jsonb_build_object('teacher', p.full_name, 'away', app.away_on(p.id, m.held_on),
    'taken', coalesce((
      select jsonb_agg(jsonb_build_object('starts', to_char(b.starts, 'HH24:MI'), 'student', s.full_name, 'section', c.name || coalesce(' ' || sec.section_name, ''),
        'roll_no', s.roll_no, 'phone', coalesce(parent.phone, s.guardian_phone), 'parent', parent.full_name) order by b.starts)
      from public.meeting_bookings b left join public.students s on s.id = b.student_id left join public.classes c on c.id = s.class_id
      left join public.sections sec on sec.id = s.section_id left join public.profiles parent on parent.id = b.parent_id
      where b.meeting_id = m.id and b.teacher_id = p.id
    ), '[]'),
    'students', coalesce((
      select jsonb_agg(jsonb_build_object('id', s.id, 'full_name', s.full_name, 'section', c.name || ' ' || sec.section_name) order by c.sort_order, c.name, sec.section_name, s.roll_no nulls last, s.full_name)
      from app.who_teaches() w join public.sections sec on sec.id = w.section_id join public.classes c on c.id = sec.class_id
      join public.meeting_classes mc on mc.class_id = c.id and mc.meeting_id = m.id
      join public.students s on s.section_id = sec.id and s.status = 'Active'
      where w.teacher_id = p.id and not exists (select 1 from public.meeting_bookings b where b.meeting_id = m.id and b.teacher_id = p.id and b.student_id = s.id)
    ), '[]'))
  from public.meetings m join public.profiles p on p.id = target_teacher and p.role = 'teacher'
  where m.id = target_meeting and (app.has_role('super_admin') or (app.has_role('teacher') and p.id = auth.uid()))
$$;

-- Whether this student can meet this teacher at the meeting.
create function app.can_meet(target_meeting uuid, teacher uuid, student uuid) returns boolean
language sql stable security definer set search_path = ''
as $$
  select exists (
    select 1 from public.students s join public.meeting_classes c on c.class_id = s.class_id and c.meeting_id = target_meeting
    join app.who_teaches() w on w.section_id = s.section_id and w.teacher_id = teacher
    where s.id = student and s.status = 'Active'
  )
$$;

-- The school fills a time for a parent who called, or keeps it free when no student is given.
create function public.hold_slot(target_meeting uuid, target_teacher uuid, slot time, target_student uuid default null) returns void
language plpgsql security definer set search_path = ''
as $$
declare m public.meetings;
begin
  if not (app.has_role('super_admin') or (app.has_role('teacher') and target_teacher = auth.uid())) then raise exception 'Not your times' using errcode = '42501'; end if;
  select * into m from public.meetings x where x.id = target_meeting for share;
  if not found or m.held_on < app.school_today() then raise exception 'This meeting is over' using errcode = 'no_data_found'; end if;
  if not app.is_slot(m, slot) then raise exception 'Not a time of this meeting' using errcode = '23514'; end if;
  if target_student is not null and not app.can_meet(m.id, target_teacher, target_student) then raise exception 'Not taught by this teacher' using errcode = '23514'; end if;
  if not exists (select 1 from app.who_teaches() w join public.sections s on s.id = w.section_id join public.meeting_classes c on c.class_id = s.class_id
    where c.meeting_id = m.id and w.teacher_id = target_teacher) then raise exception 'This teacher takes no part' using errcode = '23514'; end if;
  insert into public.meeting_bookings (meeting_id, teacher_id, starts, student_id) values (m.id, target_teacher, slot, target_student);
end $$;

create function public.free_slot(target_meeting uuid, target_teacher uuid, slot time) returns void
language plpgsql security definer set search_path = ''
as $$
begin
  if not (app.has_role('super_admin') or (app.has_role('teacher') and target_teacher = auth.uid())) then raise exception 'Not your times' using errcode = '42501'; end if;
  delete from public.meeting_bookings b using public.meetings m
    where m.id = b.meeting_id and m.held_on >= app.school_today() and b.meeting_id = target_meeting and b.teacher_id = target_teacher and b.starts = slot;
  if not found then raise exception 'Nothing is booked then' using errcode = 'no_data_found'; end if;
end $$;

-- The coming meetings of one child, with the teachers, their taken times and what is booked. Names nobody else.
create function public.family_meetings(target_student uuid) returns jsonb
language sql stable security definer set search_path = ''
as $$
  select coalesce(jsonb_agg(jsonb_build_object('id', m.id, 'title', m.title, 'note', m.note, 'held_on', m.held_on, 'starts', to_char(m.starts, 'HH24:MI'), 'ends', to_char(m.ends, 'HH24:MI'),
    'slot_minutes', m.slot_minutes, 'open', m.held_on > app.school_today(),
    -- When this parent is with a teacher of another child, or with another teacher.
    'busy', (select coalesce(jsonb_agg(to_char(b.starts, 'HH24:MI')), '[]') from public.meeting_bookings b where b.meeting_id = m.id and b.parent_id = auth.uid()),
    'teachers', (
      select coalesce(jsonb_agg(jsonb_build_object('id', p.id, 'full_name', p.full_name, 'subjects', w.subjects, 'away', app.away_on(p.id, m.held_on),
        'taken', (select coalesce(jsonb_agg(to_char(b.starts, 'HH24:MI')), '[]') from public.meeting_bookings b where b.meeting_id = m.id and b.teacher_id = p.id),
        'booked', (select to_char(b.starts, 'HH24:MI') from public.meeting_bookings b where b.meeting_id = m.id and b.teacher_id = p.id and b.student_id = s.id)
      ) order by p.full_name, p.id), '[]')
      from app.who_teaches() w join public.profiles p on p.id = w.teacher_id where w.section_id = s.section_id
    )) order by m.held_on, m.starts, m.id), '[]')
  from public.students s join public.meeting_classes c on c.class_id = s.class_id join public.meetings m on m.id = c.meeting_id
  where s.id = target_student and s.status = 'Active' and m.held_on >= app.school_today() and app.has_role('parent') and app.is_family_of(s.id)
$$;

-- Books a time, or moves the booking this child already has with the teacher. Until the day before.
create function public.book_slot(target_meeting uuid, target_teacher uuid, target_student uuid, slot time) returns void
language plpgsql security definer set search_path = ''
as $$
declare m public.meetings;
begin
  if not (app.has_role('parent') and app.is_family_of(target_student)) then raise exception 'Only parents book for their children' using errcode = '42501'; end if;
  select * into m from public.meetings x where x.id = target_meeting for share;
  if not found or m.held_on <= app.school_today() then raise exception 'Booking is closed' using errcode = 'no_data_found'; end if;
  if not app.is_slot(m, slot) or not app.can_meet(m.id, target_teacher, target_student) then raise exception 'This time cannot be booked' using errcode = '23514'; end if;
  if app.away_on(target_teacher, m.held_on) then raise exception 'The teacher is away' using errcode = 'MT002'; end if;
  insert into public.meeting_bookings (meeting_id, teacher_id, starts, student_id, parent_id) values (m.id, target_teacher, slot, target_student, auth.uid())
    on conflict on constraint meeting_bookings_student do update set starts = excluded.starts, parent_id = excluded.parent_id, booked_at = now();
end $$;

create function public.cancel_slot(target_meeting uuid, target_teacher uuid, target_student uuid) returns void
language plpgsql security definer set search_path = ''
as $$
begin
  if not (app.has_role('parent') and app.is_family_of(target_student)) then raise exception 'Only parents cancel for their children' using errcode = '42501'; end if;
  delete from public.meeting_bookings b using public.meetings m
    where m.id = b.meeting_id and m.held_on > app.school_today() and b.meeting_id = target_meeting and b.teacher_id = target_teacher and b.student_id = target_student;
  if not found then raise exception 'Booking is closed' using errcode = 'no_data_found'; end if;
end $$;

revoke all on function app.who_teaches(), app.away_on(uuid, date), app.is_slot(public.meetings, time), app.can_meet(uuid, uuid, uuid),
  public.save_meeting(uuid, text, text, date, time, time, smallint, uuid[]), public.meeting_teachers(uuid), public.meeting_sheet(uuid, uuid), public.hold_slot(uuid, uuid, time, uuid),
  public.free_slot(uuid, uuid, time), public.family_meetings(uuid), public.book_slot(uuid, uuid, uuid, time), public.cancel_slot(uuid, uuid, uuid) from public, anon, authenticated;
grant execute on function public.save_meeting(uuid, text, text, date, time, time, smallint, uuid[]), public.meeting_teachers(uuid), public.meeting_sheet(uuid, uuid),
  public.hold_slot(uuid, uuid, time, uuid), public.free_slot(uuid, uuid, time), public.family_meetings(uuid), public.book_slot(uuid, uuid, uuid, time), public.cancel_slot(uuid, uuid, uuid) to authenticated;
