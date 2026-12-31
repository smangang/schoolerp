-- The report card of a school year: chosen exams, each with a weight, make one result.

create table public.year_reports (
  academic_year_id uuid primary key references public.academic_years (id) on delete cascade,
  pass_percent smallint not null check (pass_percent between 0 and 100),
  show_rank boolean not null,
  -- Highest first, as in exams.
  grades jsonb not null check (jsonb_typeof(grades) = 'array'),
  published_at timestamptz
);
create table public.year_report_exams (
  exam_id uuid primary key references public.exams (id) on delete cascade,
  academic_year_id uuid not null references public.year_reports (academic_year_id) on delete cascade,
  weight smallint not null check (weight between 1 and 100)
);
create index year_report_exams_year_idx on public.year_report_exams (academic_year_id);
create table public.year_remarks (
  academic_year_id uuid not null references public.year_reports (academic_year_id) on delete cascade,
  student_id uuid not null references public.students (id) on delete cascade,
  body text not null check (length(trim(body)) between 1 and 300),
  written_by uuid references public.profiles (id) on delete set null,
  written_at timestamptz not null default now(),
  primary key (academic_year_id, student_id)
);
create index year_remarks_student_idx on public.year_remarks (student_id);
create index year_remarks_writer_idx on public.year_remarks (written_by);

-- Staff read the settings. Everything else goes through the functions below.
alter table public.year_reports enable row level security;
alter table public.year_report_exams enable row level security;
alter table public.year_remarks enable row level security;
revoke all on public.year_reports, public.year_report_exams, public.year_remarks from anon, authenticated;
grant select on public.year_reports, public.year_report_exams to authenticated;
create policy "staff read" on public.year_reports for select to authenticated using ((select app.has_role('super_admin', 'accountant', 'teacher')));
create policy "staff read" on public.year_report_exams for select to authenticated using ((select app.has_role('super_admin', 'accountant', 'teacher')));

-- {"<exam id>": 40, ...} for the exams that count.
create function public.save_year_report(target_year uuid, pass smallint, rank_shown boolean, new_grades jsonb, weights jsonb) returns void
language plpgsql security definer set search_path = ''
as $$
begin
  if not app.has_role('super_admin') then raise exception 'Only a super admin sets the year report' using errcode = '42501'; end if;
  if (select coalesce(sum(value::integer), 0) from jsonb_each_text(weights)) <> 100
    or exists (select 1 from jsonb_object_keys(weights) k where not exists (select 1 from public.exams e where e.id = k::uuid and e.academic_year_id = target_year)) then
    raise exception 'The weights have to add up to 100, for exams of this year' using errcode = '23514';
  end if;
  insert into public.year_reports as r (academic_year_id, pass_percent, show_rank, grades) values (target_year, pass, rank_shown, new_grades)
  on conflict (academic_year_id) do update set pass_percent = excluded.pass_percent, show_rank = excluded.show_rank, grades = excluded.grades
    where r.published_at is null;
  if not found then raise exception 'The year report is published' using errcode = 'P0001'; end if;
  delete from public.year_report_exams x where x.academic_year_id = target_year;
  insert into public.year_report_exams (exam_id, academic_year_id, weight) select key::uuid, target_year, value::smallint from jsonb_each_text(weights);
end $$;

-- Only over published exams, whose marks are locked.
create function public.publish_year_report(target_year uuid, publish boolean) returns void
language plpgsql security definer set search_path = ''
as $$
begin
  if not app.has_role('super_admin') then raise exception 'Only a super admin publishes' using errcode = '42501'; end if;
  perform 1 from public.year_reports r where r.academic_year_id = target_year for update;
  if not found then raise exception 'Nothing to publish' using errcode = 'no_data_found'; end if;
  if publish then
    -- Waits for somebody who is opening one of them at this moment.
    perform 1 from public.exams e join public.year_report_exams x on x.exam_id = e.id where x.academic_year_id = target_year for share of e;
    if not exists (select 1 from public.year_report_exams x where x.academic_year_id = target_year)
      or (select sum(x.weight) from public.year_report_exams x where x.academic_year_id = target_year) <> 100
      or exists (select 1 from public.year_report_exams x join public.exams e on e.id = x.exam_id where x.academic_year_id = target_year and not e.results_published) then
      raise exception 'An exam is not published' using errcode = '23514';
    end if;
  end if;
  update public.year_reports r set published_at = case when publish then coalesce(r.published_at, now()) end where r.academic_year_id = target_year;
end $$;

-- Otherwise a mark could change below a printed year report.
create function app.keep_counted_exams() returns trigger
language plpgsql security definer set search_path = ''
as $$
begin
  if exists (select 1 from public.year_report_exams x join public.year_reports r using (academic_year_id) where x.exam_id = old.id and r.published_at is not null) then
    raise exception 'The year report is published' using errcode = 'YR001';
  end if;
  return new;
end $$;
create trigger exams_counted before update of results_published on public.exams
for each row when (old.results_published and not new.results_published) execute function app.keep_counted_exams();

-- Every paper of every counted exam, for each student of a class who has any mark in that exam. Somebody who
-- joined later has no mark in the earlier exams, which then do not count for them.
create function app.year_cells(target_year uuid, target_class uuid)
returns table (student_id uuid, exam_id uuid, subject_id uuid, weight smallint, max_marks numeric, status public.mark_status, marks numeric)
language sql stable security definer set search_path = ''
as $$
  with papers as (
    select p.exam_id, p.subject_id, p.max_marks, x.weight
    from public.year_report_exams x join public.exam_papers p on p.exam_id = x.exam_id join public.subjects s on s.id = p.subject_id
    where x.academic_year_id = target_year and s.class_id = target_class
  ), sat as (
    select distinct m.exam_id, m.student_id from public.exam_marks m join papers p on p.exam_id = m.exam_id and p.subject_id = m.subject_id
  )
  select sat.student_id, p.exam_id, p.subject_id, p.weight, p.max_marks, m.status, m.marks_obtained
  from sat join papers p on p.exam_id = sat.exam_id
  left join public.exam_marks m on m.exam_id = p.exam_id and m.subject_id = p.subject_id and m.student_id = sat.student_id
$$;

-- The section of a student in that class: the present one, or where they last sat after leaving the class.
create function app.year_seat(target_year uuid, target_class uuid, student uuid) returns uuid
language sql stable security definer set search_path = ''
as $$
  select coalesce(
    (select s.section_id from public.students s where s.id = student and s.class_id = target_class),
    (select m.section_id from public.exam_marks m join public.year_report_exams x on x.exam_id = m.exam_id join public.subjects u on u.id = m.subject_id
      where m.student_id = student and x.academic_year_id = target_year and u.class_id = target_class order by m.entered_at desc limit 1)
  )
$$;

-- A subject's result is the weighted average of its percentages, and the whole result that of the exams'
-- percentages, so that a paper of 30 marks weighs less than one of 70. Exempt papers are left out.
-- Rounded at the eighth decimal only to undo what division loses, then cut, never rounded up.
create function app.year_sheet(target_year uuid, target_section uuid) returns jsonb
language sql stable security definer set search_path = ''
as $$
  with place as (
    select sec.id as section_id, sec.class_id, r.pass_percent, y.start_date,
      least(y.end_date, coalesce((r.published_at at time zone 'Asia/Kolkata')::date, app.school_today())) as last_day
    from public.sections sec join public.year_reports r on r.academic_year_id = target_year join public.academic_years y on y.id = target_year
    where sec.id = target_section
  ), cells as materialized (
    select c.* from place cross join lateral app.year_cells(target_year, place.class_id) c
  ), subject_lines as (
    select c.student_id, c.subject_id, count(*) filter (where c.status is null) as missing,
      round(sum(c.weight * coalesce(c.marks, 0) * 100 / c.max_marks) filter (where c.status is distinct from 'Exempt') / nullif(sum(c.weight) filter (where c.status is distinct from 'Exempt'), 0), 8) as result,
      jsonb_object_agg(c.exam_id, jsonb_build_object('status', c.status, 'marks', c.marks, 'max', c.max_marks)) as exams
    from cells c group by c.student_id, c.subject_id
  ), exam_lines as (
    select c.student_id, c.exam_id, c.weight, coalesce(sum(c.marks), 0) as total, coalesce(sum(c.max_marks) filter (where c.status is distinct from 'Exempt'), 0) as maximum
    from cells c group by c.student_id, c.exam_id, c.weight
  ), overall as (
    select e.student_id, round(sum(e.weight * e.total * 100 / nullif(e.maximum, 0)) / nullif(sum(e.weight) filter (where e.maximum > 0), 0), 8) as score,
      jsonb_object_agg(e.exam_id, jsonb_build_object('total', e.total, 'maximum', e.maximum)) as totals
    from exam_lines e group by e.student_id
  ), lines as (
    select l.student_id, sum(l.missing)::integer as missing, coalesce(bool_and(l.result >= place.pass_percent), false) as passed,
      jsonb_object_agg(l.subject_id, jsonb_build_object('result', trunc(l.result, 2), 'exams', l.exams)) as subjects
    from subject_lines l cross join place group by l.student_id
  ), ranked as (
    select l.*, o.score, o.totals, count(*) over ()::integer as class_size,
      case when l.missing = 0 and l.passed then rank() over (partition by l.missing = 0 and l.passed order by o.score desc) end as rank
    from lines l join overall o using (student_id)
  )
  select jsonb_build_object(
    'exams', (
      select coalesce(jsonb_agg(jsonb_build_object('id', e.id, 'name', e.name, 'term', e.term, 'weight', x.weight) order by e.created_at, e.id), '[]')
      from public.year_report_exams x join public.exams e on e.id = x.exam_id
      where x.academic_year_id = target_year and exists (select 1 from public.exam_papers p join public.subjects s on s.id = p.subject_id where p.exam_id = e.id and s.class_id = place.class_id)
    ),
    'subjects', (
      select coalesce(jsonb_agg(jsonb_build_object('subject_id', s.id, 'name', s.name, 'type', s.type) order by s.name, s.type), '[]')
      from public.subjects s where s.id in (select c.subject_id from cells c)
    ),
    'students', (
      select coalesce(jsonb_agg(jsonb_build_object(
        'id', s.id, 'full_name', s.full_name, 'admission_no', s.admission_no, 'roll_no', s.roll_no, 'dob', s.dob, 'guardian_name', s.guardian_name,
        'subjects', r.subjects, 'totals', r.totals, 'score', trunc(r.score, 2), 'missing', r.missing, 'passed', r.passed, 'rank', r.rank, 'class_size', r.class_size,
        'came', a.came, 'days', a.days, 'remark', (select x.body from public.year_remarks x where x.academic_year_id = target_year and x.student_id = s.id)
      ) order by s.roll_no nulls last, s.full_name, s.id), '[]')
      from ranked r join public.students s on s.id = r.student_id
      cross join lateral (
        select count(*) filter (where t.status in ('Present', 'Late'))::integer as came, count(*)::integer as days
        from public.attendance t where t.student_id = s.id and t.date between place.start_date and place.last_day
      ) a
      where app.year_seat(target_year, place.class_id, s.id) = place.section_id
    )
  )
  from place
$$;

-- The sections the caller may see, with how many students have a result and how many lack a mark.
create function public.year_sections(target_year uuid) returns jsonb
language sql stable security definer set search_path = ''
as $$
  with lines as (
    select k.id as class_id, app.year_seat(target_year, k.id, c.student_id) as section_id, bool_or(c.status is null) as incomplete
    from public.classes k cross join lateral app.year_cells(target_year, k.id) c
    where app.has_role('super_admin', 'accountant', 'teacher')
    group by k.id, c.student_id
  ), seats as (
    select l.class_id, l.section_id, count(*) as students, count(*) filter (where l.incomplete) as incomplete from lines l group by l.class_id, l.section_id
  )
  select coalesce(jsonb_agg(jsonb_build_object('section_id', s.id, 'name', k.name || ' ' || s.section_name, 'students', x.students, 'incomplete', x.incomplete)
    order by k.sort_order, k.name, s.section_name), '[]')
  from seats x join public.sections s on s.id = x.section_id join public.classes k on k.id = x.class_id
  where app.has_role('super_admin') or (app.has_role('accountant') and exists (select 1 from public.year_reports r where r.academic_year_id = target_year and r.published_at is not null))
    or app.teaches(k.id, s.id)
$$;

create function public.year_results(target_year uuid, target_section uuid) returns jsonb
language sql stable security definer set search_path = ''
as $$
  select app.year_sheet(target_year, target_section)
  from public.sections sec
  where sec.id = target_section and (
    app.has_role('super_admin') or app.teaches(sec.class_id, sec.id)
    or (app.has_role('accountant') and exists (select 1 from public.year_reports r where r.academic_year_id = target_year and r.published_at is not null))
  )
$$;

-- One child's published year, with nothing about the others except the size of the class.
create function public.child_year(target_year uuid, target_student uuid) returns jsonb
language sql stable security definer set search_path = ''
as $$
  select jsonb_build_object('year', y.name, 'section', k.name || ' ' || sec.section_name, 'exams', sheet -> 'exams', 'subjects', sheet -> 'subjects',
    'pass_percent', r.pass_percent, 'show_rank', r.show_rank, 'grades', r.grades, 'published_at', r.published_at,
    'student', case when r.show_rank then line else line || '{"rank": null}' end)
  from public.year_reports r join public.academic_years y on y.id = r.academic_year_id
  join lateral (
    select u.class_id from public.exam_marks m join public.year_report_exams x on x.exam_id = m.exam_id join public.subjects u on u.id = m.subject_id
    where m.student_id = target_student and x.academic_year_id = r.academic_year_id order by m.entered_at desc, u.class_id limit 1
  ) sat on true
  join public.sections sec on sec.id = app.year_seat(r.academic_year_id, sat.class_id, target_student)
  join public.classes k on k.id = sec.class_id
  cross join lateral app.year_sheet(r.academic_year_id, sec.id) sheet
  cross join lateral jsonb_array_elements(sheet -> 'students') line
  where r.academic_year_id = target_year and r.published_at is not null and app.is_family_of(target_student) and line ->> 'id' = target_student::text
$$;

-- The published years of a child, newest first.
create function public.child_years(target_student uuid) returns table (id uuid, name text)
language sql stable security definer set search_path = ''
as $$
  select y.id, y.name from public.year_reports r join public.academic_years y on y.id = r.academic_year_id
  where r.published_at is not null and app.is_family_of(target_student)
    and exists (select 1 from public.exam_marks m join public.year_report_exams x on x.exam_id = m.exam_id where m.student_id = target_student and x.academic_year_id = y.id)
  order by y.start_date desc
$$;

-- As save_exam_remarks, for the year.
create function public.save_year_remarks(target_year uuid, target_section uuid, entries jsonb) returns integer
language plpgsql security definer set search_path = ''
as $$
declare report public.year_reports; class uuid; ids uuid[];
begin
  select s.class_id into class from public.sections s where s.id = target_section
    and (app.has_role('super_admin') or (app.has_role('teacher') and s.class_teacher_id = auth.uid()));
  if class is null then raise exception 'Only the class teacher writes these remarks' using errcode = '42501'; end if;
  select * into report from public.year_reports r where r.academic_year_id = target_year for share;
  if not found then raise exception 'No year report' using errcode = 'no_data_found'; end if;
  if report.published_at is not null then raise exception 'The year report is published' using errcode = 'P0001'; end if;
  select array_agg(c.student_id) into ids from (select distinct y.student_id from app.year_cells(target_year, class) y) c
    where entries ? c.student_id::text and app.year_seat(target_year, class, c.student_id) = target_section;
  delete from public.year_remarks r where r.academic_year_id = target_year and r.student_id = any (ids) and entries ->> r.student_id::text is null;
  insert into public.year_remarks (academic_year_id, student_id, body, written_by)
    select target_year, id, entries ->> id::text, auth.uid() from unnest(ids) id where entries ->> id::text is not null
  on conflict (academic_year_id, student_id) do update set body = excluded.body, written_by = excluded.written_by, written_at = now();
  return coalesce(cardinality(ids), 0);
end $$;

revoke all on function app.keep_counted_exams(), app.year_cells(uuid, uuid), app.year_seat(uuid, uuid, uuid), app.year_sheet(uuid, uuid),
  public.save_year_report(uuid, smallint, boolean, jsonb, jsonb), public.publish_year_report(uuid, boolean), public.year_sections(uuid), public.year_results(uuid, uuid),
  public.child_year(uuid, uuid), public.child_years(uuid), public.save_year_remarks(uuid, uuid, jsonb) from public, anon, authenticated;
grant execute on function public.save_year_report(uuid, smallint, boolean, jsonb, jsonb), public.publish_year_report(uuid, boolean), public.year_sections(uuid), public.year_results(uuid, uuid),
  public.child_year(uuid, uuid), public.child_years(uuid), public.save_year_remarks(uuid, uuid, jsonb) to authenticated;
