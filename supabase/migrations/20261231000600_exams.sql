-- Exam papers, marks and results. exams and exam_marks were empty tables until now.

alter table public.exams
  add constraint exams_name_length check (length(trim(name)) between 1 and 80),
  add constraint exams_term_length check (length(trim(term)) between 1 and 40),
  add column pass_percent smallint not null default 33 check (pass_percent between 0 and 100),
  add column show_rank boolean not null default true,
  -- Kept with each exam, so changing the grades later does not change old report cards. Highest first.
  add column grades jsonb not null check (jsonb_typeof(grades) = 'array') default
    '[{"grade":"A1","from":91},{"grade":"A2","from":81},{"grade":"B1","from":71},{"grade":"B2","from":61},{"grade":"C1","from":51},{"grade":"C2","from":41},{"grade":"D","from":33},{"grade":"E","from":0}]',
  add column published_at timestamptz,
  add column created_at timestamptz not null default now();

create function app.stamp_results() returns trigger
language plpgsql set search_path = ''
as $$
begin
  new.published_at := case when not new.results_published then null when old.results_published then old.published_at else now() end;
  return new;
end $$;
create trigger exams_stamp before update of results_published, published_at on public.exams
for each row execute function app.stamp_results();

-- One subject of one class in an exam. The subject says which class.
create table public.exam_papers (
  exam_id uuid not null references public.exams (id) on delete cascade,
  subject_id uuid not null references public.subjects (id) on delete restrict,
  max_marks numeric(6, 2) not null check (max_marks > 0),
  paper_date date,
  start_time time,
  end_time time check (end_time > start_time),
  primary key (exam_id, subject_id),
  unique (exam_id, subject_id, max_marks),
  check (start_time is null or paper_date is not null),
  check (end_time is null or start_time is not null)
);
create index exam_papers_subject_idx on public.exam_papers (subject_id);

create type public.mark_status as enum ('Marked', 'Absent', 'Exempt');

alter table public.exam_marks
  -- Worked out from the marks and the exam's own list of grades.
  drop column grade,
  add column status public.mark_status not null default 'Marked',
  -- Where the student sat, which stays true after they move up a class.
  add column section_id uuid not null references public.sections (id) on delete restrict,
  add column entered_by uuid references public.profiles (id) on delete set null,
  add column entered_at timestamptz not null default now(),
  add constraint exam_marks_status check ((status = 'Marked') = (marks_obtained is not null)),
  -- A new maximum reaches marks already entered, and is refused when one of them is higher.
  add constraint exam_marks_paper foreign key (exam_id, subject_id, max_marks)
    references public.exam_papers (exam_id, subject_id, max_marks) on update cascade on delete restrict;
create index exam_marks_section_idx on public.exam_marks (section_id);

-- Callers choose the student, paper and mark. The rest is filled in here.
create function app.fill_mark() returns trigger
language plpgsql set search_path = ''
as $$
begin
  if tg_op = 'INSERT' then
    select p.max_marks, s.section_id into new.max_marks, new.section_id
      from public.exam_papers p
      join public.subjects sub on sub.id = p.subject_id
      join public.students s on s.class_id = sub.class_id
      where p.exam_id = new.exam_id and p.subject_id = new.subject_id and s.id = new.student_id;
    if new.section_id is null then raise exception 'Not a paper of this student' using errcode = '23514'; end if;
  end if;
  if auth.uid() is not null then
    new.entered_by := auth.uid();
    new.entered_at := now();
  end if;
  return new;
end $$;
create trigger exam_marks_fill before insert or update of status, marks_obtained on public.exam_marks
for each row execute function app.fill_mark();

alter table public.exam_papers enable row level security;
grant select, insert, update, delete on public.exam_papers to authenticated;
create policy "members read" on public.exam_papers for select to authenticated using ((select app.is_member()));
create policy "super admin manages" on public.exam_papers for all to authenticated
  using ((select app.has_role('super_admin'))) with check ((select app.has_role('super_admin')));

revoke insert, update on public.exam_marks from authenticated;
grant insert (exam_id, student_id, subject_id, status, marks_obtained, teacher_remarks), update (status, marks_obtained, teacher_remarks) on public.exam_marks to authenticated;
create policy "subject teachers clear marks" on public.exam_marks for delete to authenticated
  using (app.teaches_subject_to(subject_id, student_id));
create policy "accountant reads published marks" on public.exam_marks for select to authenticated
  using ((select app.has_role('accountant')) and app.results_published(exam_id));

-- Published results are locked for everybody, the super admin too, until they are opened again.
do $$
declare t text;
begin
  foreach t in array array['exam_papers', 'exam_marks'] loop
    execute format('create policy "published is locked to new rows" on public.%I as restrictive for insert to authenticated with check (not app.results_published(exam_id))', t);
    execute format('create policy "published is locked to changes" on public.%I as restrictive for update to authenticated using (not app.results_published(exam_id))', t);
    execute format('create policy "published is locked to removal" on public.%I as restrictive for delete to authenticated using (not app.results_published(exam_id))', t);
  end loop;
end $$;

-- Who may enter marks for a subject in one section.
create function app.can_enter_marks(subject uuid, section uuid) returns boolean
language sql stable security definer set search_path = ''
as $$
  select app.has_role('super_admin') or (app.has_role('teacher') and exists (
    select 1 from public.subjects sub where sub.id = subject and (
      sub.teacher_id = auth.uid()
      or exists (select 1 from public.timetables t where t.subject_id = sub.id and t.section_id = section and t.teacher_id = auth.uid())
    )
  ))
$$;

-- The students of a class in an exam: everyone there now until the results are published, and
-- everyone with marks. Those who have left the class count where they last sat.
create function app.exam_entrants(target_exam uuid, target_class uuid) returns table (student_id uuid, section_id uuid)
language sql stable security definer set search_path = ''
as $$
  select s.id, coalesce(case when s.class_id = target_class then s.section_id end, sat.section_id)
  from public.students s
  left join (
    select m.student_id, (array_agg(m.section_id order by m.entered_at desc))[1] as section_id
    from public.exam_marks m join public.subjects sub on sub.id = m.subject_id
    where m.exam_id = target_exam and sub.class_id = target_class
    group by m.student_id
  ) sat on sat.student_id = s.id
  where sat.student_id is not null
    or (s.class_id = target_class and s.section_id is not null and s.status = 'Active' and not app.results_published(target_exam))
$$;

create function public.create_exam(exam_name text, exam_term text, pass smallint, maximum numeric, class_ids uuid[]) returns uuid
language plpgsql set search_path = ''
as $$
declare new_id uuid; last_grades jsonb; last_rank boolean;
begin
  -- The school's own grades carry over from its last exam.
  select e.grades, e.show_rank into last_grades, last_rank from public.exams e order by e.created_at desc limit 1;
  insert into public.exams (academic_year_id, name, term, pass_percent)
    select y.id, trim(exam_name), trim(exam_term), pass from public.academic_years y where y.is_current returning id into new_id;
  if new_id is null then raise exception 'No current school year' using errcode = 'P0002'; end if;
  if last_grades is not null then update public.exams set grades = last_grades, show_rank = last_rank where id = new_id; end if;
  insert into public.exam_papers (exam_id, subject_id, max_marks)
    select new_id, s.id, maximum from public.subjects s where s.class_id = any (class_ids);
  return new_id;
end $$;

-- Replaces the papers of one class: [{"subject", "max", "date", "start", "end"}, ...].
create function public.save_papers(target_exam uuid, target_class uuid, list jsonb) returns void
language plpgsql set search_path = ''
as $$
begin
  if app.results_published(target_exam) then raise exception 'Results are published' using errcode = 'P0001'; end if;
  delete from public.exam_papers p using public.subjects s
    where p.exam_id = target_exam and s.id = p.subject_id and s.class_id = target_class
      and p.subject_id not in (select (x ->> 'subject')::uuid from jsonb_array_elements(list) x);
  insert into public.exam_papers (exam_id, subject_id, max_marks, paper_date, start_time, end_time)
    select target_exam, s.id, (x ->> 'max')::numeric, (x ->> 'date')::date, (x ->> 'start')::time, (x ->> 'end')::time
    from jsonb_array_elements(list) x join public.subjects s on s.id = (x ->> 'subject')::uuid and s.class_id = target_class
  on conflict (exam_id, subject_id) do update
    set max_marks = excluded.max_marks, paper_date = excluded.paper_date, start_time = excluded.start_time, end_time = excluded.end_time;
end $$;

-- Every section the caller may see in an exam, with its papers and how many marks are missing.
-- One value instead of rows, because the API cuts long lists off at 1000 rows.
create function public.exam_progress(target_exam uuid) returns jsonb
language sql stable security definer set search_path = ''
as $$
  with papers as (
    select p.*, sub.name, sub.type, sub.class_id
    from public.exam_papers p join public.subjects sub on sub.id = p.subject_id where p.exam_id = target_exam
  ), entrants as (
    select c.class_id, e.student_id, e.section_id
    from (select distinct p.class_id from papers p) c cross join lateral app.exam_entrants(target_exam, c.class_id) e
  ), seats as (
    select e.class_id, e.section_id, count(*)::integer as students from entrants e
    where (select app.has_role('super_admin', 'accountant')) or app.teaches(e.class_id, e.section_id)
    group by e.class_id, e.section_id
  )
  select coalesce(jsonb_agg(jsonb_build_object(
    'class_id', c.id, 'section_id', sec.id, 'name', c.name || ' ' || sec.section_name, 'students', seats.students,
    'papers', (
      select jsonb_agg(jsonb_build_object(
        'subject_id', p.subject_id, 'name', p.name, 'type', p.type, 'can_enter', app.can_enter_marks(p.subject_id, sec.id),
        'missing', (
          select count(*) from entrants e where e.class_id = c.id and e.section_id = sec.id
            and not exists (select 1 from public.exam_marks m where m.exam_id = target_exam and m.subject_id = p.subject_id and m.student_id = e.student_id)
        )) order by p.paper_date nulls last, p.start_time nulls last, p.name, p.type)
      from papers p where p.class_id = c.id
    )) order by c.sort_order, c.name, sec.section_name), '[]')
  from seats join public.classes c on c.id = seats.class_id join public.sections sec on sec.id = seats.section_id
$$;

-- The students to enter marks for in one paper and section. Empty for anyone who may not.
create function public.marks_sheet(target_exam uuid, target_subject uuid, target_section uuid)
returns table (id uuid, full_name text, roll_no smallint, status public.mark_status, marks numeric)
language sql stable security definer set search_path = ''
as $$
  select s.id, s.full_name, s.roll_no, m.status, m.marks_obtained
  from public.sections sec
  join public.exam_papers p on p.exam_id = target_exam and p.subject_id = target_subject
  join public.subjects sub on sub.id = p.subject_id and sub.class_id = sec.class_id
  cross join lateral app.exam_entrants(target_exam, sec.class_id) e
  join public.students s on s.id = e.student_id
  left join public.exam_marks m on m.exam_id = target_exam and m.subject_id = target_subject and m.student_id = s.id
  where sec.id = target_section and e.section_id = sec.id and app.can_enter_marks(target_subject, target_section)
  order by s.roll_no nulls last, s.full_name, s.id
$$;

-- Saves marks in one step: {"<student id>": {"status": "Marked", "marks": 41.5}, "<student id>": null, ...}.
-- null clears a mark. Runs as the caller, so row-level security decides. Returns how many students were found.
create function public.save_marks(target_exam uuid, target_subject uuid, target_section uuid, entries jsonb) returns integer
language plpgsql set search_path = ''
as $$
declare ids uuid[];
begin
  if app.results_published(target_exam) then raise exception 'Results are published' using errcode = 'P0001'; end if;
  select array_agg(sheet.id) into ids from public.marks_sheet(target_exam, target_subject, target_section) sheet where entries ? sheet.id::text;
  delete from public.exam_marks m
    where m.exam_id = target_exam and m.subject_id = target_subject and m.student_id = any (ids) and entries -> m.student_id::text = 'null';
  -- Not one upsert: that would look for the seat of a student who has left the class since.
  update public.exam_marks m set status = (entries -> m.student_id::text ->> 'status')::public.mark_status, marks_obtained = (entries -> m.student_id::text ->> 'marks')::numeric
    where m.exam_id = target_exam and m.subject_id = target_subject and m.student_id = any (ids);
  insert into public.exam_marks (exam_id, subject_id, student_id, status, marks_obtained)
    select target_exam, target_subject, id, (entries -> id::text ->> 'status')::public.mark_status, (entries -> id::text ->> 'marks')::numeric
    from unnest(ids) id
    where entries -> id::text <> 'null'
      and not exists (select 1 from public.exam_marks m where m.exam_id = target_exam and m.subject_id = target_subject and m.student_id = id);
  return coalesce(cardinality(ids), 0);
end $$;

-- Marks, totals and ranks of one section. The rank is among the whole class, which a teacher of one
-- section cannot read, so this runs with the owner's rights and checks the caller itself.
-- Only students who passed every paper are ranked, and equal percentages share a rank.
create function public.exam_results(target_exam uuid, target_section uuid) returns jsonb
language sql stable security definer set search_path = ''
as $$
  with place as (
    select sec.id as section_id, sec.class_id, e.pass_percent, y.start_date,
      least(y.end_date, coalesce((e.published_at at time zone 'Asia/Kolkata')::date, app.school_today())) as last_day
    from public.sections sec
    join public.exams e on e.id = target_exam
    join public.academic_years y on y.id = e.academic_year_id
    where sec.id = target_section and (
      app.has_role('super_admin') or (app.has_role('accountant') and e.results_published) or app.teaches(sec.class_id, sec.id)
    )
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
        'came', a.came, 'days', a.days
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

revoke execute on function app.exam_entrants(uuid, uuid), app.can_enter_marks(uuid, uuid), public.exam_progress(uuid), public.marks_sheet(uuid, uuid, uuid),
  public.exam_results(uuid, uuid), public.create_exam(text, text, smallint, numeric, uuid[]), public.save_papers(uuid, uuid, jsonb),
  public.save_marks(uuid, uuid, uuid, jsonb) from public, anon;
grant execute on function public.exam_progress(uuid), public.marks_sheet(uuid, uuid, uuid), public.exam_results(uuid, uuid),
  public.create_exam(text, text, smallint, numeric, uuid[]), public.save_papers(uuid, uuid, jsonb), public.save_marks(uuid, uuid, uuid, jsonb) to authenticated;
