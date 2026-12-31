-- Moving every student to the next class when a new school year starts. The plan is made over days or weeks,
-- carried out in one step together with the change of the school year, and can be undone for a while.

-- The plan holds only what differs from the usual way: one class up into the section of the same name,
-- and out of school after the last class. Kept for each year, so undoing brings the plan back too.
create table public.next_section_choices (
  for_year uuid not null references public.academic_years (id) on delete cascade,
  from_class uuid not null references public.classes (id) on delete cascade,
  -- Null for the students of a class who have no section.
  from_section uuid references public.sections (id) on delete cascade,
  kind text not null check (kind in ('stay', 'leave', 'place')),
  to_class uuid references public.classes (id) on delete cascade,
  to_section uuid,
  unique nulls not distinct (for_year, from_class, from_section),
  foreign key (to_section, to_class) references public.sections (id, class_id) on delete cascade,
  check ((kind = 'place') = (to_class is not null) and (to_section is null or to_class is not null))
);
create table public.next_student_choices (
  for_year uuid not null references public.academic_years (id) on delete cascade,
  student_id uuid not null references public.students (id) on delete cascade,
  kind text not null check (kind in ('stay', 'leave', 'place')),
  to_class uuid references public.classes (id) on delete cascade,
  to_section uuid,
  primary key (for_year, student_id),
  foreign key (to_section, to_class) references public.sections (id, class_id) on delete cascade,
  check ((kind = 'place') = (to_class is not null) and (to_section is null or to_class is not null))
);

-- What was done, for undoing it and for telling old registers and exams from new ones.
create table public.year_moves (
  id uuid primary key default gen_random_uuid(),
  from_year uuid not null references public.academic_years (id) on delete restrict,
  to_year uuid not null references public.academic_years (id) on delete cascade,
  moved_at timestamptz not null default now(),
  -- The first day of the new classes.
  moved_on date not null default app.school_today(),
  moved_by uuid references public.profiles (id) on delete set null,
  undone_at timestamptz
);
create unique index year_moves_once on public.year_moves (from_year) where undone_at is null;
create table public.year_move_students (
  move_id uuid not null references public.year_moves (id) on delete cascade,
  student_id uuid not null references public.students (id) on delete cascade,
  from_class uuid references public.classes (id) on delete set null,
  from_section uuid references public.sections (id) on delete set null,
  from_roll smallint,
  to_class uuid references public.classes (id) on delete set null,
  to_section uuid references public.sections (id) on delete set null,
  leaves boolean not null,
  primary key (move_id, student_id)
);
create index year_move_students_student_idx on public.year_move_students (student_id);

-- Only the functions below use these tables.
alter table public.next_section_choices enable row level security;
alter table public.next_student_choices enable row level security;
alter table public.year_moves enable row level security;
alter table public.year_move_students enable row level security;
revoke all on public.next_section_choices, public.next_student_choices, public.year_moves, public.year_move_students from anon, authenticated;

-- The plan ------------------------------------------------------------------

-- Where every student goes. own: chosen for this student alone.
create function app.next_places(target uuid)
returns table (student_id uuid, from_class uuid, from_section uuid, from_roll smallint, to_class uuid, to_section uuid, leaves boolean, own boolean)
language sql stable security definer set search_path = ''
as $$
  with ladder as (
    select c.id, lead(c.id) over (order by c.sort_order, c.name) as next from public.classes c
  ), places as (
    select distinct s.class_id, s.section_id from public.students s where s.status = 'Active'
  ), usual as (
    select p.class_id, p.section_id, l.next,
      (
        select t.id from public.sections t left join public.sections f on f.id = p.section_id
        where t.class_id = l.next and p.section_id is not null
          -- With only one section in the next class there is nothing to choose.
          and (lower(t.section_name) = lower(f.section_name) or (select count(*) from public.sections o where o.class_id = l.next) = 1)
        order by lower(t.section_name) = lower(f.section_name) desc limit 1
      ) as next_section
    from places p join ladder l on l.id = p.class_id
  ), planned as (
    select u.class_id, u.section_id,
      case c.kind when 'place' then c.to_class when 'stay' then u.class_id when 'leave' then null else u.next end as to_class,
      case c.kind when 'place' then c.to_section when 'stay' then u.section_id when 'leave' then null else u.next_section end as to_section,
      coalesce(c.kind = 'leave', u.next is null) as leaves
    from usual u
    left join public.next_section_choices c on c.for_year = target and c.from_class = u.class_id and c.from_section is not distinct from u.section_id
  )
  select s.id, s.class_id, s.section_id, s.roll_no,
    case c.kind when 'place' then c.to_class when 'stay' then s.class_id when 'leave' then null else p.to_class end,
    case c.kind when 'place' then c.to_section when 'stay' then s.section_id when 'leave' then null else p.to_section end,
    case when c.kind is null then p.leaves else c.kind = 'leave' end,
    c.kind is not null
  from public.students s
  join planned p on p.class_id = s.class_id and p.section_id is not distinct from s.section_id
  left join public.next_student_choices c on c.for_year = target and c.student_id = s.id
  where s.status = 'Active'
$$;

create function app.place_name(class uuid, section uuid) returns text
language sql stable security definer set search_path = ''
as $$ select concat_ws(' ', c.name, (select s.section_name from public.sections s where s.id = section)) from public.classes c where c.id = class $$;

-- The school year after the current one.
create function app.next_year() returns uuid
language sql stable security definer set search_path = ''
as $$
  select y.id from public.academic_years y join public.academic_years now on now.is_current and y.start_date > now.start_date
  order by y.start_date limit 1
$$;

-- One value instead of rows, because the API cuts long lists off at 1000 rows.
create function public.next_year_plan() returns jsonb
language plpgsql stable security definer set search_path = ''
as $$
declare this public.academic_years; target public.academic_years; plan jsonb;
begin
  perform app.require_super_admin();
  select * into this from public.academic_years where is_current;
  select * into target from public.academic_years where id = app.next_year();
  if target.id is not null then
    with places as materialized (select * from app.next_places(target.id))
    select jsonb_build_object(
      'sections', (
        select coalesce(jsonb_agg(jsonb_build_object(
          'class_id', g.from_class, 'section_id', g.from_section, 'name', app.place_name(g.from_class, g.from_section), 'students', g.students,
          'own', g.own, 'choice', (
            select case h.kind when 'place' then h.to_class || '|' || coalesce(h.to_section::text, '') else h.kind end from public.next_section_choices h
            where h.for_year = target.id and h.from_class = g.from_class and h.from_section is not distinct from g.from_section
          )) order by c.sort_order, c.name, s.section_name nulls last), '[]')
        from (select p.from_class, p.from_section, count(*) as students, count(*) filter (where p.own) as own from places p group by p.from_class, p.from_section) g
        join public.classes c on c.id = g.from_class left join public.sections s on s.id = g.from_section
      ),
      'into', (
        select coalesce(jsonb_agg(jsonb_build_object('name', app.place_name(g.to_class, g.to_section), 'section_id', g.to_section, 'capacity', s.capacity, 'students', g.students, 'staying', g.staying)
          order by c.sort_order, c.name, s.section_name nulls last), '[]')
        from (select p.to_class, p.to_section, count(*) as students, count(*) filter (where p.to_class = p.from_class) as staying from places p where not p.leaves group by p.to_class, p.to_section) g
        join public.classes c on c.id = g.to_class left join public.sections s on s.id = g.to_section
      ),
      'up', (select count(*) from places p where not p.leaves and p.to_class <> p.from_class),
      'stay', (select count(*) from places p where not p.leaves and p.to_class = p.from_class),
      'leave', (select count(*) from places p where p.leaves),
      -- Perhaps admitted for the new year already, who must not go up.
      'recent', (select count(*) from public.students s where s.status = 'Active' and s.created_at > now() - interval '60 days'),
      'exams', (select coalesce(jsonb_agg(e.name || ' ' || e.term order by e.created_at), '[]') from public.exams e where e.academic_year_id = this.id and not e.results_published),
      'report_open', exists (select 1 from public.year_reports r where r.academic_year_id = this.id and r.published_at is null),
      'bills', (
        select count(distinct (b.student_id, lower(b.title), b.starts))
        from generate_series(date_trunc('month', this.start_date::timestamp), least(this.end_date, app.school_today())::timestamp, interval '1 month') m
        cross join lateral app.missing_bills(m::date, null) b
      ),
      'backup_at', (select max(r.finished_at) from public.backup_runs r where r.file_name is not null)
    ) into plan;
  end if;
  return jsonb_build_object(
    'year', case when this.id is not null then jsonb_build_object('id', this.id, 'name', this.name, 'end_date', this.end_date) end,
    'next', case when target.id is not null then jsonb_build_object('id', target.id, 'name', target.name, 'start_date', target.start_date) end,
    'plan', plan,
    'last', (
      select jsonb_build_object('from', f.name, 'to', this.name, 'moved_at', m.moved_at, 'can_undo', app.undo_problem(m) is null, 'problem', app.undo_problem(m),
        'up', count(*) filter (where not s.leaves and s.to_class is distinct from s.from_class), 'stay', count(*) filter (where not s.leaves and s.to_class = s.from_class), 'leave', count(*) filter (where s.leaves))
      from public.year_moves m join public.academic_years f on f.id = m.from_year left join public.year_move_students s on s.move_id = m.id
      where m.to_year = this.id and m.undone_at is null group by m.id, f.name
    )
  );
end $$;

-- place: a section, a class for its students without a section, or 'new' for those added lately.
create function public.next_year_students(target uuid, place text) returns jsonb
language plpgsql stable security definer set search_path = ''
as $$
begin
  perform app.require_super_admin();
  return (
    select coalesce(jsonb_agg(jsonb_build_object('id', s.id, 'full_name', s.full_name, 'admission_no', s.admission_no, 'roll_no', s.roll_no,
      'added', case when s.created_at > now() - interval '60 days' then (s.created_at at time zone 'Asia/Kolkata')::date end,
      'from', app.place_name(p.from_class, p.from_section), 'to', app.place_name(p.to_class, p.to_section), 'leaves', p.leaves, 'stays', not p.leaves and p.to_class = p.from_class, 'own', p.own)
      order by c.sort_order, c.name, p.from_section, s.roll_no nulls last, s.full_name, s.id), '[]')
    from app.next_places(target) p join public.students s on s.id = p.student_id join public.classes c on c.id = p.from_class
    where case place when 'new' then s.created_at > now() - interval '60 days' else coalesce(p.from_section, p.from_class)::text = place end
  );
end $$;

-- choice: '' for the usual way, 'stay', 'leave', or '<class>|<section>' where the section may be empty.
create function public.choose_next_section(target uuid, class uuid, section uuid, choice text) returns void
language plpgsql security definer set search_path = ''
as $$
begin
  perform app.require_super_admin();
  if target is distinct from app.next_year() then raise exception 'Not the next school year' using errcode = 'P0002'; end if;
  delete from public.next_section_choices c where c.for_year = target and c.from_class = class and c.from_section is not distinct from section;
  if choice <> '' then
    insert into public.next_section_choices values (target, class, section, case when choice in ('stay', 'leave') then choice else 'place' end,
      case when choice not in ('stay', 'leave') then split_part(choice, '|', 1)::uuid end, case when choice not in ('stay', 'leave') then nullif(split_part(choice, '|', 2), '')::uuid end);
  end if;
end $$;

create function public.choose_next_students(target uuid, ids uuid[], choice text) returns integer
language plpgsql security definer set search_path = ''
as $$
declare changed integer;
begin
  perform app.require_super_admin();
  if target is distinct from app.next_year() then raise exception 'Not the next school year' using errcode = 'P0002'; end if;
  delete from public.next_student_choices c where c.for_year = target and c.student_id = any (ids);
  get diagnostics changed = row_count;
  if choice <> '' then
    insert into public.next_student_choices
      select target, s.id, case when choice in ('stay', 'leave') then choice else 'place' end,
        case when choice not in ('stay', 'leave') then split_part(choice, '|', 1)::uuid end, case when choice not in ('stay', 'leave') then nullif(split_part(choice, '|', 2), '')::uuid end
      from public.students s where s.id = any (ids) and s.status = 'Active';
    get diagnostics changed = row_count;
  end if;
  return changed;
end $$;

-- Carrying it out ------------------------------------------------------------

-- renumber: roll numbers by name. Otherwise everybody keeps theirs, except where two would have the same.
-- up, stay and leave are the numbers on the screen, so that nobody confirms a plan that has changed since.
create function public.start_next_year(target uuid, renumber boolean, up integer, stay integer, leave integer) returns void
language plpgsql security definer set search_path = ''
as $$
declare move uuid; before uuid;
begin
  perform app.require_super_admin();
  -- Nobody adds or changes a student meanwhile. Reading goes on.
  lock table public.students in share row exclusive mode;
  select id into before from public.academic_years where is_current for update;
  if before is null or target is distinct from app.next_year() then raise exception 'Not the next school year' using errcode = 'P0002'; end if;
  if not exists (select 1 from public.backup_runs r where r.file_name is not null and r.finished_at > now() - interval '1 day') then
    raise exception 'No backup from the last day' using errcode = 'NY001';
  end if;
  insert into public.year_moves (from_year, to_year, moved_by) values (before, target, auth.uid()) returning id into move;
  insert into public.year_move_students
    select move, p.student_id, p.from_class, p.from_section, p.from_roll, p.to_class, p.to_section, p.leaves from app.next_places(target) p;
  if array[up, stay, leave] is distinct from (
    select array[count(*) filter (where not m.leaves and m.to_class <> m.from_class)::integer, count(*) filter (where not m.leaves and m.to_class = m.from_class)::integer, count(*) filter (where m.leaves)::integer]
    from public.year_move_students m where m.move_id = move
  ) then
    raise exception 'The plan has changed' using errcode = 'NY002';
  end if;

  -- Those who leave keep their last class and roll number on the record.
  update public.students s set status = 'Alumni' from public.year_move_students m where m.move_id = move and m.student_id = s.id and m.leaves;
  -- Numbers are unique in a section at every moment, so all are taken away first.
  update public.students s set roll_no = null from public.year_move_students m where m.move_id = move and m.student_id = s.id and not m.leaves;
  update public.students s set class_id = n.to_class, section_id = n.to_section, roll_no = n.roll
  from (
    select m.student_id, m.to_class, m.to_section, case
      when m.to_section is null then null
      when renumber then row_number() over (partition by m.to_section order by lower(x.full_name), x.admission_no)
      when row_number() over (partition by m.to_section, m.from_roll order by m.to_section is distinct from m.from_section, lower(x.full_name), x.admission_no) = 1 then m.from_roll
    end::smallint as roll
    from public.year_move_students m join public.students x on x.id = m.student_id where m.move_id = move and not m.leaves
  ) n where n.student_id = s.id;

  update public.academic_years set is_current = false where id = before;
  update public.academic_years set is_current = true where id = target;
end $$;

-- Why a move cannot be undone any more, or null.
create function app.undo_problem(move public.year_moves) returns text
language sql stable security definer set search_path = ''
as $$
  select case
    when move.moved_at < now() - interval '14 days' then 'It was more than 14 days ago.'
    when exists (select 1 from public.attendance a where a.date >= move.moved_on and a.marked_at > move.moved_at) then 'Attendance has been marked in the new classes.'
    when exists (select 1 from public.fee_invoices i join public.fee_structures f on f.id = i.fee_structure_id where f.academic_year_id = move.to_year) then 'Bills have been made for the new school year.'
    when exists (select 1 from public.exams e where e.academic_year_id = move.to_year) then 'The new school year has exams.'
  end
$$;

-- Puts everybody back who is still where the move put them. Returns how many are not, because somebody changed them since.
create function public.undo_next_year() returns integer
language plpgsql security definer set search_path = ''
as $$
declare move public.year_moves; changed uuid[];
begin
  perform app.require_super_admin();
  lock table public.students in share row exclusive mode;
  select m.* into move from public.year_moves m join public.academic_years y on y.id = m.to_year and y.is_current where m.undone_at is null for update of m;
  if move.id is null then raise exception 'Nothing to undo' using errcode = 'P0002'; end if;
  if app.undo_problem(move) is not null then raise exception '%', app.undo_problem(move) using errcode = 'NY003'; end if;

  select coalesce(array_agg(m.student_id), '{}') into changed
    from public.year_move_students m join public.students s on s.id = m.student_id
    where m.move_id = move.id and (m.from_class is null
      or case when m.leaves then s.status <> 'Alumni' or s.class_id <> m.from_class or s.section_id is distinct from m.from_section
         else s.status <> 'Active' or s.class_id is distinct from m.to_class or s.section_id is distinct from m.to_section end);
  update public.students s set roll_no = null from public.year_move_students m where m.move_id = move.id and m.student_id = s.id and s.id <> all (changed);
  update public.students s set status = 'Active', class_id = m.from_class, section_id = m.from_section,
      roll_no = case when not exists (
        select 1 from public.students o where o.status = 'Active' and o.section_id = m.from_section and o.roll_no = m.from_roll and o.id <> s.id
      ) then m.from_roll end
    from public.year_move_students m where m.move_id = move.id and m.student_id = s.id and s.id <> all (changed);

  update public.year_moves set undone_at = now() where id = move.id;
  update public.academic_years set is_current = false where id = move.to_year;
  update public.academic_years set is_current = true where id = move.from_year;
  return cardinality(changed);
end $$;

revoke execute on function app.next_places(uuid), app.place_name(uuid, uuid), app.next_year(), app.undo_problem(public.year_moves), public.next_year_plan(), public.next_year_students(uuid, text),
  public.choose_next_section(uuid, uuid, uuid, text), public.choose_next_students(uuid, uuid[], text), public.start_next_year(uuid, boolean, integer, integer, integer), public.undo_next_year() from public, anon, authenticated;
grant execute on function public.next_year_plan(), public.next_year_students(uuid, text), public.choose_next_section(uuid, uuid, uuid, text),
  public.choose_next_students(uuid, uuid[], text), public.start_next_year(uuid, boolean, integer, integer, integer), public.undo_next_year() to authenticated;

-- Old records after a move ----------------------------------------------------

create function app.last_move() returns date
language sql stable security definer set search_path = ''
as $$ select coalesce(max(moved_on), '-infinity') from public.year_moves where undone_at is null $$;
-- Whether the students have left the classes of this school year.
create function app.moved_on(target_year uuid) returns boolean
language sql stable security definer set search_path = ''
as $$ select exists (select 1 from public.year_moves where from_year = target_year and undone_at is null) $$;
revoke execute on function app.last_move(), app.moved_on(uuid) from public, anon;
grant execute on function app.last_move(), app.moved_on(uuid) to authenticated;

-- Registers from before a move list those who were marked, not those who sit in the section now.
create or replace function public.attendance_overview(day date)
returns table (
  section_id uuid, class_name text, section_name text, class_teacher text, is_class_teacher boolean,
  students integer, present integer, absent integer, late integer, excused integer
)
language sql stable set search_path = ''
as $$
  select sec.id, c.name, sec.section_name, p.full_name, sec.class_teacher_id is not distinct from auth.uid(),
    case when day < (select app.last_move()) then m.present + m.absent + m.late + m.excused
      else (select count(*)::integer from public.students s where s.class_id = c.id and s.section_id = sec.id and s.status = 'Active') end,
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

create or replace function public.attendance_sheet(target_section uuid, day date)
returns table (id uuid, full_name text, roll_no smallint, status public.attendance_status)
language sql stable set search_path = ''
as $$
  select s.id, s.full_name, s.roll_no, a.status
  from public.students s
  left join public.attendance a on a.student_id = s.id and a.date = day
  where s.id in (
    select n.id from public.students n where n.section_id = target_section and n.status = 'Active' and day >= (select app.last_move())
    union select m.student_id from public.attendance m where m.section_id = target_section and m.date = day
  )
  order by s.roll_no nulls last, s.full_name, s.id
$$;

create or replace function public.attendance_month(target_section uuid, first_day date) returns jsonb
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
  where m.student_id is not null or (s.section_id = target_section and s.status = 'Active' and first_day + interval '1 month' > (select app.last_move()))
$$;

-- An exam of an earlier year has those who sat it, in the section where they sat.
create or replace function app.exam_entrants(target_exam uuid, target_class uuid) returns table (student_id uuid, section_id uuid)
language sql stable security definer set search_path = ''
as $$
  with past as (select app.moved_on(e.academic_year_id) as moved from public.exams e where e.id = target_exam)
  select s.id, coalesce(case when s.class_id = target_class and not past.moved then s.section_id end, sat.section_id)
  from past cross join public.students s
  left join (
    select m.student_id, (array_agg(m.section_id order by m.entered_at desc))[1] as section_id
    from public.exam_marks m join public.subjects sub on sub.id = m.subject_id
    where m.exam_id = target_exam and sub.class_id = target_class
    group by m.student_id
  ) sat on sat.student_id = s.id
  where sat.student_id is not null
    or (not past.moved and s.class_id = target_class and s.section_id is not null and s.status = 'Active' and not app.results_published(target_exam))
$$;

create or replace function app.year_seat(target_year uuid, target_class uuid, student uuid) returns uuid
language sql stable security definer set search_path = ''
as $$
  select coalesce(
    (select s.section_id from public.students s where s.id = student and s.class_id = target_class and not app.moved_on(target_year)),
    (select m.section_id from public.exam_marks m join public.year_report_exams x on x.exam_id = m.exam_id join public.subjects u on u.id = m.subject_id
      where m.student_id = student and x.academic_year_id = target_year and u.class_id = target_class order by m.entered_at desc limit 1)
  )
$$;

-- Last year's homework of the class is not theirs.
drop policy "family reads homework" on public.homework;
create policy "family reads homework" on public.homework for select to authenticated
  using (app.family_in(class_id, section_id) and assigned_on >= (select app.last_move()));
