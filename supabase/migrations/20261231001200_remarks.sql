-- What teachers write about a student: remarks at any time, and one for each report card.

create table public.student_remarks (
  -- Made by the browser, so that a remark sent twice is kept once.
  id uuid primary key,
  student_id uuid not null references public.students (id) on delete cascade,
  author_id uuid not null references public.profiles (id) on delete restrict default auth.uid(),
  body text not null check (length(trim(body)) between 1 and 1000),
  -- Whether the student and the parents can read it.
  shared boolean not null default false,
  created_at timestamptz not null default now()
);
create index student_remarks_student_idx on public.student_remarks (student_id, created_at desc);
create index student_remarks_recent_idx on public.student_remarks (created_at desc);
create index student_remarks_author_idx on public.student_remarks (author_id);

alter table public.student_remarks enable row level security;
revoke all on public.student_remarks from anon, authenticated;
-- Never changed, so that nobody finds other words than were there before. Wrong ones are deleted.
grant select, delete, insert (id, student_id, body, shared) on public.student_remarks to authenticated;
create policy "super admin manages remarks" on public.student_remarks for all to authenticated
  using ((select app.has_role('super_admin'))) with check ((select app.has_role('super_admin')) and author_id = (select auth.uid()));
create policy "teachers read remarks on their students" on public.student_remarks for select to authenticated
  using ((select app.has_role('teacher')) and app.teaches_student(student_id));
create policy "teachers write remarks on their students" on public.student_remarks for insert to authenticated
  with check ((select app.has_role('teacher')) and author_id = (select auth.uid()) and app.teaches_student(student_id));
create policy "teachers remove own remarks" on public.student_remarks for delete to authenticated
  using ((select app.has_role('teacher')) and author_id = (select auth.uid()));

-- What the family may read, newest first, with the names of teachers, whose profiles they cannot read.
create function public.family_remarks(target_student uuid) returns table (id uuid, body text, author text, created_at timestamptz)
language sql stable security definer set search_path = ''
as $$
  select r.id, r.body, p.full_name, r.created_at
  from public.student_remarks r join public.profiles p on p.id = r.author_id
  where r.student_id = target_student and r.shared and app.is_family_of(target_student)
  order by r.created_at desc, r.id limit 200
$$;

create table public.exam_remarks (
  exam_id uuid not null references public.exams (id) on delete cascade,
  student_id uuid not null references public.students (id) on delete cascade,
  -- Has to fit on the report card.
  body text not null check (length(trim(body)) between 1 and 300),
  written_by uuid references public.profiles (id) on delete set null,
  written_at timestamptz not null default now(),
  primary key (exam_id, student_id)
);
create index exam_remarks_student_idx on public.exam_remarks (student_id);
create index exam_remarks_writer_idx on public.exam_remarks (written_by);
-- Without policies: read with the results, and written by save_exam_remarks.
alter table public.exam_remarks enable row level security;
revoke all on public.exam_remarks from anon, authenticated;

-- As before, with the remark for the report card.
create or replace function app.exam_sheet(target_exam uuid, target_section uuid) returns jsonb
language sql stable security definer set search_path = ''
as $$
  with place as (
    select sec.id as section_id, sec.class_id, e.pass_percent, y.start_date,
      least(y.end_date, coalesce((e.published_at at time zone 'Asia/Kolkata')::date, app.school_today())) as last_day
    from public.sections sec
    join public.exams e on e.id = target_exam
    join public.academic_years y on y.id = e.academic_year_id
    where sec.id = target_section
  ), papers as (
    select p.subject_id, p.max_marks, p.paper_date, p.start_time, sub.name, sub.type
    from public.exam_papers p join public.subjects sub on sub.id = p.subject_id join place on place.class_id = sub.class_id
    where p.exam_id = target_exam
  ), scores as (
    select e.student_id, e.section_id,
      coalesce(sum(m.marks_obtained), 0) as total,
      coalesce(sum(p.max_marks) filter (where m.status <> 'Exempt'), 0) as maximum,
      count(*) filter (where m.status is null)::integer as missing,
      coalesce(bool_and(m.status = 'Marked' and m.marks_obtained * 100 >= place.pass_percent * p.max_marks) filter (where m.status <> 'Exempt'), false) as passed,
      coalesce(jsonb_object_agg(p.subject_id, jsonb_build_object('status', m.status, 'marks', m.marks_obtained)) filter (where m.status is not null), '{}') as marks
    from place cross join lateral app.exam_entrants(target_exam, place.class_id) e
    cross join papers p
    left join public.exam_marks m on m.exam_id = target_exam and m.subject_id = p.subject_id and m.student_id = e.student_id
    group by e.student_id, e.section_id
  ), ranked as (
    select s.*, count(*) over ()::integer as class_size,
      case when s.missing = 0 and s.passed then rank() over (partition by s.missing = 0 and s.passed order by s.total / nullif(s.maximum, 0) desc) end as rank
    from scores s
  )
  select jsonb_build_object(
    'papers', (
      select coalesce(jsonb_agg(jsonb_build_object('subject_id', p.subject_id, 'name', p.name, 'type', p.type, 'max_marks', p.max_marks)
        order by p.paper_date nulls last, p.start_time nulls last, p.name, p.type), '[]') from papers p
    ),
    'students', (
      select coalesce(jsonb_agg(jsonb_build_object(
        'id', s.id, 'full_name', s.full_name, 'admission_no', s.admission_no, 'roll_no', s.roll_no, 'dob', s.dob, 'guardian_name', s.guardian_name,
        'marks', r.marks, 'total', r.total, 'maximum', r.maximum, 'missing', r.missing, 'passed', r.passed, 'rank', r.rank, 'class_size', r.class_size,
        'came', a.came, 'days', a.days,
        'remark', (select x.body from public.exam_remarks x where x.exam_id = target_exam and x.student_id = s.id)
      ) order by s.roll_no nulls last, s.full_name, s.id), '[]')
      from ranked r join public.students s on s.id = r.student_id
      cross join lateral (
        select count(*) filter (where t.status in ('Present', 'Late'))::integer as came, count(*)::integer as days
        from public.attendance t where t.student_id = s.id and t.date between place.start_date and place.last_day
      ) a
      where r.section_id = place.section_id
    )
  )
  from place
$$;

-- The class teacher of the section, or the super admin: {"<student id>": "Works hard", "<student id>": null}, where null
-- clears a remark. Returns how many students were found.
create function public.save_exam_remarks(target_exam uuid, target_section uuid, entries jsonb) returns integer
language plpgsql security definer set search_path = ''
as $$
declare published boolean; class uuid; ids uuid[];
begin
  select s.class_id into class from public.sections s where s.id = target_section
    and (app.has_role('super_admin') or (app.has_role('teacher') and s.class_teacher_id = auth.uid()));
  if class is null then raise exception 'Only the class teacher writes these remarks' using errcode = '42501'; end if;
  -- Waits for somebody who is publishing at this moment.
  select e.results_published into published from public.exams e where e.id = target_exam for share;
  if published is null then raise exception 'No such exam' using errcode = 'no_data_found'; end if;
  if published then raise exception 'Results are published' using errcode = 'P0001'; end if;
  select array_agg(e.student_id) into ids from app.exam_entrants(target_exam, class) e where e.section_id = target_section and entries ? e.student_id::text;
  delete from public.exam_remarks r where r.exam_id = target_exam and r.student_id = any (ids) and entries ->> r.student_id::text is null;
  insert into public.exam_remarks (exam_id, student_id, body, written_by)
    select target_exam, id, entries ->> id::text, auth.uid() from unnest(ids) id where entries ->> id::text is not null
  on conflict (exam_id, student_id) do update set body = excluded.body, written_by = excluded.written_by, written_at = now();
  return coalesce(cardinality(ids), 0);
end $$;

revoke all on function public.family_remarks(uuid), public.save_exam_remarks(uuid, uuid, jsonb) from public, anon;
grant execute on function public.family_remarks(uuid), public.save_exam_remarks(uuid, uuid, jsonb) to authenticated;
