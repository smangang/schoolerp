-- The year report card by the rules of the boards: each group of classes has its own pass marks, grades and divisions. Theory and practical
-- are passed separately, and everything is counted from the whole marks that are printed, so that the card adds up on paper.

create table public.year_report_rules (
  academic_year_id uuid not null references public.year_reports (academic_year_id) on delete cascade,
  stage text not null check (stage in ('Lower', 'Secondary', 'HigherSecondary')),
  rules jsonb not null check (coalesce(jsonb_typeof(rules) = 'object' and (rules ->> 'pass_percent')::integer between 0 and 100
    and jsonb_typeof(rules -> 'part_passes') = 'array' and jsonb_typeof(rules -> 'always') = 'array' and jsonb_typeof(rules -> 'grades') = 'array'
    and jsonb_typeof(rules -> 'activities') = 'array' and jsonb_typeof(rules -> 'scale') = 'array', false)),
  primary key (academic_year_id, stage)
);
-- Only where the name of the class does not tell.
create table public.year_report_classes (
  academic_year_id uuid not null references public.year_reports (academic_year_id) on delete cascade,
  class_id uuid not null references public.classes (id) on delete cascade,
  stage text not null check (stage in ('Lower', 'Secondary', 'HigherSecondary')),
  primary key (academic_year_id, class_id)
);
create index year_report_classes_class_idx on public.year_report_classes (class_id);
-- Grades for activities, from the class teacher.
create table public.year_activities (
  academic_year_id uuid not null references public.year_reports (academic_year_id) on delete cascade,
  student_id uuid not null references public.students (id) on delete cascade,
  area text not null check (length(area) between 1 and 60),
  grade text not null check (length(grade) between 1 and 12),
  primary key (academic_year_id, student_id, area)
);
create index year_activities_student_idx on public.year_activities (student_id);
-- Everything goes through the functions below.
alter table public.year_report_rules enable row level security;
alter table public.year_report_classes enable row level security;
alter table public.year_activities enable row level security;
revoke all on public.year_report_rules, public.year_report_classes, public.year_activities from anon, authenticated;

alter table public.year_reports
  add column signed boolean not null default false,
  -- The principal's {"path": ..., "name": ...} on the day of publishing.
  add column signature jsonb check (jsonb_typeof(signature) = 'object');

-- The signature on a published year stays, as on certificates.
drop policy "super admin clears unused signatures" on storage.objects;
create policy "super admin clears unused signatures" on storage.objects for delete to authenticated
  using (bucket_id = 'signatures' and (select app.has_role('super_admin'))
    and not exists (select 1 from public.certificates c where strpos(c.signatures::text, objects.name) > 0)
    and not exists (select 1 from public.year_reports r where r.signature ->> 'path' = objects.name));

-- Class 10 and Class X alike.
create function app.guess_stage(class_name text) returns text
language sql immutable set search_path = ''
as $$
  select case
    when class_name ~ '\m(11|12|XI|XII)(th)?\M' then 'HigherSecondary'
    when class_name ~ '\m(9|10|09|IX|X)(th)?\M' then 'Secondary'
    else 'Lower' end
$$;
create function app.year_stage(target_year uuid, target_class uuid) returns text
language sql stable security definer set search_path = ''
as $$
  select coalesce((select c.stage from public.year_report_classes c where c.academic_year_id = target_year and c.class_id = target_class),
    (select app.guess_stage(k.name) from public.classes k where k.id = target_class), 'Lower')
$$;

-- What the boards of Manipur ask, until the school saves its own. A pass mark is looked up by the full marks of the part, and is pass_percent
-- of them where none is named. The list of subjects that always count is for best_of.
create function app.year_rules(target_year uuid, target_stage text) returns jsonb
language sql stable security definer set search_path = ''
as $$
  select coalesce((select r.rules from public.year_report_rules r where r.academic_year_id = target_year and r.stage = target_stage),
    jsonb_build_object('activities', '["Personal and social qualities", "Games and sports", "Literary and scientific activities"]'::jsonb, 'scale', '["A+", "A", "B"]'::jsonb) ||
    case target_stage when 'HigherSecondary' then '{"pass_percent": 33, "total_pass": 33, "best_of": 5, "always": ["English", "Manipuri"],
      "part_passes": [{"type": "Theory", "full": 80, "pass": 26}, {"type": "Theory", "full": 70, "pass": 21}, {"type": "Theory", "full": 50, "pass": 15}, {"type": "Theory", "full": 40, "pass": 13},
        {"type": "Practical", "full": 20, "pass": 7}, {"type": "Practical", "full": 30, "pass": 12}, {"type": "Practical", "full": 50, "pass": 18}, {"type": "Practical", "full": 60, "pass": 20}],
      "grades": [{"grade": "A", "from": 80}, {"grade": "B", "from": 60}, {"grade": "C", "from": 45}, {"grade": "D", "from": 33}, {"grade": "E", "from": 0}],
      "show_grades": false, "show_total": true, "show_division": true, "show_rank": false}'::jsonb
    else '{"pass_percent": 33, "total_pass": null, "best_of": null, "always": [],
      "grades": [{"grade": "A1", "from": 91}, {"grade": "A2", "from": 81}, {"grade": "B1", "from": 71}, {"grade": "B2", "from": 61}, {"grade": "C1", "from": 51}, {"grade": "C2", "from": 41}, {"grade": "D", "from": 33}, {"grade": "E1", "from": 21}, {"grade": "E2", "from": 0}],
      "show_grades": true, "show_total": false, "show_division": false, "show_rank": false}'::jsonb
      || case target_stage when 'Secondary' then '{"part_passes": [{"type": "Theory", "full": 80, "pass": 20}, {"type": "Practical", "full": 20, "pass": 8}]}'::jsonb else '{"part_passes": []}'::jsonb end
    end)
$$;

-- For the settings page.
create function public.year_rules(target_year uuid) returns jsonb
language sql stable security definer set search_path = ''
as $$
  select jsonb_build_object(
    'stages', (select jsonb_object_agg(s, app.year_rules(target_year, s)) from unnest(array['Lower', 'Secondary', 'HigherSecondary']) s),
    'classes', (select coalesce(jsonb_agg(jsonb_build_object('id', k.id, 'name', k.name, 'stage', app.year_stage(target_year, k.id),
      'subjects', (select coalesce(jsonb_agg(distinct trim(u.name)), '[]') from public.subjects u where u.class_id = k.id)) order by k.sort_order, k.name), '[]') from public.classes k))
  where app.has_role('super_admin')
$$;

drop function public.save_year_report(uuid, smallint, boolean, jsonb, jsonb);
-- weights: {"<exam id>": 40, ...} for the exams that count. stages: {"<class id>": "Lower", ...}. all_rules: {"Lower": {...}, ...}.
create function public.save_year_report(target_year uuid, weights jsonb, all_rules jsonb, stages jsonb, sign boolean) returns void
language plpgsql security definer set search_path = ''
as $$
begin
  if not app.has_role('super_admin') then raise exception 'Only a super admin sets the year report' using errcode = '42501'; end if;
  if (select coalesce(sum(value::integer), 0) from jsonb_each_text(weights)) <> 100
    or exists (select 1 from jsonb_object_keys(weights) k where not exists (select 1 from public.exams e where e.id = k::uuid and e.academic_year_id = target_year)) then
    raise exception 'The weights have to add up to 100, for exams of this year' using errcode = '23514';
  end if;
  insert into public.year_reports as r (academic_year_id, signed) values (target_year, sign)
  on conflict (academic_year_id) do update set signed = excluded.signed where r.published_at is null;
  if not found then raise exception 'The year report is published' using errcode = 'P0001'; end if;
  delete from public.year_report_exams x where x.academic_year_id = target_year;
  insert into public.year_report_exams (exam_id, academic_year_id, weight) select key::uuid, target_year, value::smallint from jsonb_each_text(weights);
  insert into public.year_report_rules (academic_year_id, stage, rules) select target_year, key, value from jsonb_each(all_rules)
  on conflict (academic_year_id, stage) do update set rules = excluded.rules;
  delete from public.year_report_classes c where c.academic_year_id = target_year;
  insert into public.year_report_classes (academic_year_id, class_id, stage)
    select target_year, k.id, value from jsonb_each_text(stages) join public.classes k on k.id = key::uuid where value <> app.guess_stage(k.name);
end $$;

create or replace function public.publish_year_report(target_year uuid, publish boolean) returns void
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
  update public.year_reports r set published_at = case when publish then coalesce(r.published_at, now()) end,
    signature = case when not publish then null when r.published_at is not null then r.signature
      when r.signed then (select jsonb_build_object('path', s.path, 'name', s.name) from public.signatures s where s.title = 'principal') end
  where r.academic_year_id = target_year;
end $$;

-- A subject and its practical share a name. The year marks of each are the weighted average of its percentages, out of the full marks of the
-- exam that weighs most, in whole marks. Everything else is worked out from those. Exempt papers are left out. With best_of, the subjects
-- that always count come first and then the student's best, so that a failed extra subject does no harm.
create or replace function app.year_sheet(target_year uuid, target_section uuid) returns jsonb
language sql stable security definer set search_path = ''
as $$
  with place as (
    select sec.id as section_id, sec.class_id, y.start_date, g.stage, app.year_rules(target_year, g.stage) as rules,
      least(y.end_date, coalesce((r.published_at at time zone 'Asia/Kolkata')::date, app.school_today())) as last_day,
      (select m.id from public.year_moves m where m.from_year = target_year and m.undone_at is null) as move,
      -- Who passes Class X in the board's own exam is not decided here.
      (select n.name from (select c.id, c.name, lag(c.id) over (order by c.sort_order, c.name) as before from public.classes c) n
        where n.before = sec.class_id and (g.stage, app.year_stage(target_year, n.id)) in (('Lower', 'Lower'), ('Lower', 'Secondary'), ('Lower', 'HigherSecondary'), ('Secondary', 'Secondary'), ('HigherSecondary', 'HigherSecondary'))) as next_class
    from public.sections sec join public.year_reports r on r.academic_year_id = target_year join public.academic_years y on y.id = target_year
    cross join lateral (select app.year_stage(target_year, sec.class_id) as stage) g
    where sec.id = target_section
  ), cells as materialized (
    select c.*, lower(trim(u.name)) as subject, trim(u.name) as name, u.type::text as type
    from place cross join lateral app.year_cells(target_year, place.class_id) c join public.subjects u on u.id = c.subject_id
  ), parts as materialized (
    select p.*, coalesce((select (x ->> 'pass')::numeric from jsonb_array_elements(place.rules -> 'part_passes') x where x ->> 'type' = p.type and (x ->> 'full')::numeric = p.full_marks limit 1),
      ceil(p.full_marks * (place.rules ->> 'pass_percent')::integer / 100)) as pass
    from (select distinct on (c.subject_id) c.subject_id, c.subject, c.name, c.type, trim_scale(c.max_marks) as full_marks from cells c order by c.subject_id, c.weight desc, c.max_marks desc) p cross join place
  ), subjects as (
    select p.subject, min(p.name) as name, exists (select 1 from place cross join lateral jsonb_array_elements_text(place.rules -> 'always') a where lower(trim(a)) = p.subject) as always,
      jsonb_agg(jsonb_build_object('subject_id', p.subject_id, 'type', p.type, 'full', p.full_marks, 'pass', p.pass) order by p.type desc, p.subject_id) as parts
    from parts p group by p.subject
  ), part_lines as (
    select c.student_id, c.subject_id, count(*) filter (where c.status is null) as missing,
      round(round(sum(c.weight * coalesce(c.marks, 0) / c.max_marks) filter (where c.status is distinct from 'Exempt') / nullif(sum(c.weight) filter (where c.status is distinct from 'Exempt'), 0), 8) * p.full_marks) as marks,
      jsonb_object_agg(c.exam_id, jsonb_build_object('status', c.status, 'marks', c.marks, 'max', c.max_marks)) as exams
    from cells c join parts p using (subject_id) group by c.student_id, c.subject_id, p.full_marks
  ), subject_lines as (
    select l.student_id, p.subject, sum(l.missing) as missing, sum(l.marks) as total, sum(p.full_marks) filter (where l.marks is not null) as full_marks,
      coalesce(bool_and(l.marks >= p.pass), false) and sum(l.marks) * 100 >= (select (rules ->> 'pass_percent')::integer from place) * sum(p.full_marks) filter (where l.marks is not null) as passed,
      jsonb_object_agg(l.subject_id, jsonb_build_object('marks', l.marks, 'exams', l.exams)) as parts
    from part_lines l join parts p using (subject_id) group by l.student_id, p.subject
  ), chosen as (
    select l.*, l.full_marks is not null and (s.always or (place.rules ->> 'best_of') is null
      or row_number() over (partition by l.student_id order by (l.full_marks is not null) desc, s.always desc, l.passed desc, l.total / l.full_marks desc nulls last, l.subject) <= (place.rules ->> 'best_of')::integer) as counted
    from subject_lines l join subjects s using (subject) cross join place
  ), lines as (
    select c.student_id, sum(c.missing)::integer as missing, sum(c.total) filter (where c.counted) as total, sum(c.full_marks) filter (where c.counted) as full_marks,
      coalesce(bool_and(c.passed) filter (where c.counted), false) as subjects_passed,
      jsonb_object_agg(c.subject, jsonb_build_object('total', c.total, 'full', c.full_marks, 'passed', c.passed, 'counted', c.counted, 'missing', c.missing > 0, 'parts', c.parts)) as subjects
    from chosen c group by c.student_id
  ), exam_totals as (
    select e.student_id, jsonb_object_agg(e.exam_id, jsonb_build_object('total', e.total, 'maximum', e.maximum)) as totals
    from (
      select c.student_id, c.exam_id, coalesce(sum(c.marks), 0) as total, coalesce(sum(c.max_marks) filter (where c.status is distinct from 'Exempt'), 0) as maximum
      from cells c join chosen x on x.student_id = c.student_id and x.subject = c.subject and x.counted group by c.student_id, c.exam_id
    ) e group by e.student_id
  ), judged as (
    select l.*, l.total * 100 / nullif(l.full_marks, 0) as score, l.subjects_passed and l.total * 100 >= coalesce((place.rules ->> 'total_pass')::integer, 0) * l.full_marks as passed, count(*) over ()::integer as class_size
    from lines l cross join place
  ), ranked as (
    select j.*, case when j.missing = 0 and j.passed then rank() over (partition by j.missing = 0 and j.passed order by round(j.score, 8) desc) end as rank from judged j
  )
  select jsonb_build_object(
    'stage', place.stage, 'rules', place.rules,
    'exams', (
      select coalesce(jsonb_agg(jsonb_build_object('id', e.id, 'name', e.name, 'term', e.term, 'weight', x.weight) order by e.created_at, e.term, e.name), '[]')
      from public.year_report_exams x join public.exams e on e.id = x.exam_id
      where x.academic_year_id = target_year and exists (select 1 from public.exam_papers p join public.subjects s on s.id = p.subject_id where p.exam_id = e.id and s.class_id = place.class_id)
    ),
    'subjects', (select coalesce(jsonb_agg(jsonb_build_object('key', s.subject, 'name', s.name, 'parts', s.parts) order by s.always desc, s.name), '[]') from subjects s),
    'students', (
      select coalesce(jsonb_agg(jsonb_build_object(
        'id', s.id, 'full_name', s.full_name, 'admission_no', s.admission_no, 'roll_no', s.roll_no, 'dob', s.dob, 'guardian_name', s.guardian_name, 'photo_path', s.photo_path,
        'subjects', r.subjects, 'totals', coalesce(t.totals, '{}'), 'total', r.total, 'full', r.full_marks, 'score', trunc(r.score, 2), 'missing', r.missing, 'passed', r.passed, 'rank', r.rank, 'class_size', r.class_size,
        'came', a.came, 'days', a.days, 'remark', (select x.body from public.year_remarks x where x.academic_year_id = target_year and x.student_id = s.id),
        'activities', (select coalesce(jsonb_object_agg(v.area, v.grade), '{}') from public.year_activities v where v.academic_year_id = target_year and v.student_id = s.id),
        -- Once the school has started the next year, what really happened.
        'next', case when place.move is not null then (
            select jsonb_build_object('class', k.name, 'stays', v.to_class = v.from_class) from public.year_move_students v join public.classes k on k.id = v.to_class
            where v.move_id = place.move and v.student_id = s.id and v.from_class = place.class_id and not v.leaves)
          when r.missing = 0 and r.passed and place.next_class is not null then jsonb_build_object('class', place.next_class, 'stays', false) end
      ) order by s.roll_no nulls last, s.full_name, s.id), '[]')
      from ranked r join public.students s on s.id = r.student_id left join exam_totals t using (student_id)
      cross join lateral (
        select count(*) filter (where d.status in ('Present', 'Late'))::integer as came, count(*)::integer as days
        from public.attendance d where d.student_id = s.id and d.date between place.start_date and place.last_day
      ) a
      where app.year_seat(target_year, place.class_id, s.id) = place.section_id
    )
  )
  from place
$$;

-- One child's published year, with nothing about the others except the size of the class.
create or replace function public.child_year(target_year uuid, target_student uuid) returns jsonb
language sql stable security definer set search_path = ''
as $$
  select (sheet - 'students') || jsonb_build_object('year', y.name, 'section', k.name || ' ' || sec.section_name, 'published_at', r.published_at, 'signature', r.signature,
    'student', case when (sheet #>> '{rules,show_rank}')::boolean then line else line || '{"rank": null}' end)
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

-- Whether families see ranks now depends on the class.
create or replace function public.student_ranks(target_student uuid) returns table (year text, class_name text, rank integer, class_size integer, score numeric, merit boolean)
language sql stable security definer set search_path = ''
as $$
  select y.name, r.class_name || ' ' || r.section_name, case when x.office or g.shown then r.rank end, r.class_size, r.score, r.rank <= p.merit_count
  from (select app.has_role('super_admin', 'accountant') as office) x
  join public.year_ranks r on r.student_id = target_student join public.year_reports p using (academic_year_id) join public.academic_years y on y.id = r.academic_year_id
  cross join lateral (select (app.year_rules(r.academic_year_id, app.year_stage(r.academic_year_id, r.class_id)) ->> 'show_rank')::boolean as shown) g
  where x.office or (app.is_family_of(target_student) and (g.shown or r.rank <= p.merit_count))
  order by y.start_date desc
$$;

-- entries: {"<student>": "remark" or null}. activities: {"<student>": {"<area>": "<grade>" or null}}. Only those named are changed.
drop function public.save_year_remarks(uuid, uuid, jsonb);
create function public.save_year_remarks(target_year uuid, target_section uuid, entries jsonb, activities jsonb default '{}') returns integer
language plpgsql security definer set search_path = ''
as $$
declare report public.year_reports; class uuid; ids uuid[]; rules jsonb;
begin
  select s.class_id into class from public.sections s where s.id = target_section
    and (app.has_role('super_admin') or (app.has_role('teacher') and s.class_teacher_id = auth.uid()));
  if class is null then raise exception 'Only the class teacher writes these remarks' using errcode = '42501'; end if;
  select * into report from public.year_reports r where r.academic_year_id = target_year for share;
  if not found then raise exception 'No year report' using errcode = 'no_data_found'; end if;
  if report.published_at is not null then raise exception 'The year report is published' using errcode = 'P0001'; end if;
  rules := app.year_rules(target_year, app.year_stage(target_year, class));
  if exists (select 1 from jsonb_each(activities) s cross join lateral jsonb_each_text(s.value) a where not rules -> 'activities' ? a.key or not rules -> 'scale' ? a.value) then
    raise exception 'No such activity or grade' using errcode = '23514';
  end if;
  select array_agg(c.student_id) into ids from (select distinct y.student_id from app.year_cells(target_year, class) y) c
    where (entries ? c.student_id::text or activities ? c.student_id::text) and app.year_seat(target_year, class, c.student_id) = target_section;
  delete from public.year_remarks r where r.academic_year_id = target_year and r.student_id = any (ids) and entries ? r.student_id::text and entries ->> r.student_id::text is null;
  insert into public.year_remarks (academic_year_id, student_id, body, written_by)
    select target_year, id, entries ->> id::text, auth.uid() from unnest(ids) id where entries ->> id::text is not null
  on conflict (academic_year_id, student_id) do update set body = excluded.body, written_by = excluded.written_by, written_at = now();
  delete from public.year_activities v where v.academic_year_id = target_year and v.student_id = any (ids) and activities -> v.student_id::text ? v.area;
  insert into public.year_activities (academic_year_id, student_id, area, grade)
    select target_year, id, a.key, a.value from unnest(ids) id cross join lateral jsonb_each_text(activities -> id::text) a where a.value is not null;
  return coalesce(cardinality(ids), 0);
end $$;

-- One pass mark and one list of grades for the whole school year are gone. The demo data wrote them.
do $$
declare before text; after text;
begin
  for before in select pg_get_functiondef(p.oid) from pg_proc p where p.pronamespace = 'app'::regnamespace and p.prosrc like '%insert into public.year_reports (academic_year_id, pass_percent%' loop
    after := replace(before, 'insert into public.year_reports (academic_year_id, pass_percent, show_rank, grades) select year, e.pass_percent, true, e.grades from', 'insert into public.year_reports (academic_year_id) select year from');
    after := replace(after, 'insert into public.year_reports (academic_year_id, pass_percent, show_rank, grades, published_at)', 'insert into public.year_reports (academic_year_id, published_at)');
    after := replace(after, 'select past, e.pass_percent, true, e.grades, now() from', 'select past, now() from');
    if after like '%public.year_reports (academic_year_id, pass_percent%' or after like '%true, e.grades%' then raise exception 'The demo data was not updated'; end if;
    execute after;
  end loop;
end $$;
alter table public.year_reports drop column pass_percent, drop column show_rank, drop column grades;

-- The third demo class shows the card of Classes 11 and 12, the others that of the lower classes.
alter function public.load_demo(jsonb, jsonb) rename to load_demo_details;
alter function public.load_demo_details(jsonb, jsonb) set schema app;
revoke execute on function app.load_demo_details(jsonb, jsonb) from public, anon, authenticated;
create function public.load_demo(accounts jsonb, files jsonb) returns void
language plpgsql security definer set search_path = ''
as $$
declare science public.subjects; lab uuid := gen_random_uuid();
begin
  perform app.load_demo_details(accounts, files);
  -- Science there has a practical part: 70 and 30 marks.
  select u.* into science from public.subjects u join public.classes k on k.id = u.class_id where k.name = 'Demo Class 3' and u.name = 'Science' and app.is_demo('classes', k.id::text);
  insert into public.subjects (id, name, code, teacher_id, type, class_id) values (lab, 'Science', science.code || 'P', science.teacher_id, 'Practical', science.class_id);
  update public.exam_marks m set marks_obtained = round(m.marks_obtained * 0.7) where m.subject_id = science.id;
  update public.exam_papers p set max_marks = 70 where p.subject_id = science.id;
  insert into public.exam_papers (exam_id, subject_id, max_marks) select p.exam_id, lab, 30 from public.exam_papers p where p.subject_id = science.id;
  insert into public.exam_marks (exam_id, student_id, subject_id, status, marks_obtained) select m.exam_id, m.student_id, lab, 'Marked', 12 + abs(hashtext(m.student_id::text)) % 18 from public.exam_marks m where m.subject_id = science.id;
  insert into public.year_report_classes (academic_year_id, class_id, stage)
    select r.academic_year_id, k.id, 'HigherSecondary' from public.year_reports r cross join public.classes k where app.is_demo('year_reports', r.academic_year_id::text) and k.name = 'Demo Class 3';
  insert into public.year_activities (academic_year_id, student_id, area, grade)
    select r.academic_year_id, s.id, a, (array['A+', 'A', 'B'])[(s.roll_no + length(a)) % 3 + 1]
    from public.year_reports r cross join public.students s cross join lateral jsonb_array_elements_text(app.year_rules(r.academic_year_id, 'Lower') -> 'activities') a
    where app.is_demo('year_reports', r.academic_year_id::text) and app.is_demo('students', s.id::text);
  insert into public.year_report_rules (academic_year_id, stage, rules)
    select y.id, 'Lower', app.year_rules(y.id, 'Lower') || '{"show_rank": true}' from public.academic_years y where y.name = 'Demo last year' and app.is_demo('academic_years', y.id::text);
end $$;

revoke execute on function app.guess_stage(text), app.year_stage(uuid, uuid), app.year_rules(uuid, text), public.year_rules(uuid), public.save_year_report(uuid, jsonb, jsonb, jsonb, boolean),
  public.save_year_remarks(uuid, uuid, jsonb, jsonb), public.load_demo(jsonb, jsonb) from public, anon, authenticated;
grant execute on function public.year_rules(uuid), public.save_year_report(uuid, jsonb, jsonb, jsonb, boolean), public.save_year_remarks(uuid, uuid, jsonb, jsonb), public.load_demo(jsonb, jsonb) to authenticated;
