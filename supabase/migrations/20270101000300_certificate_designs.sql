-- Certificates for events, for merit and until the board's own certificate comes, a design for each kind,
-- and the ranks of a school year kept with the students.

-- A new type and not new values in the old one, because those could not be used before this file is through.
drop function public.issue_certificate(uuid, uuid, public.certificate_type, jsonb);
drop index public.certificates_one_tc_idx;
alter type public.certificate_type rename to certificate_type_old;
create type public.certificate_type as enum ('TC', 'Provisional', 'Character', 'Bonafide', 'Event', 'Merit', 'AdmitCard');
alter table public.certificates alter column type type public.certificate_type using type::text::public.certificate_type;
drop type public.certificate_type_old;
create unique index certificates_one_tc_idx on public.certificates (student_id) where type = 'TC' and cancelled_at is null;
create unique index certificates_one_merit_idx on public.certificates (student_id, (details ->> 'year')) where type = 'Merit' and cancelled_at is null;

-- How each kind looks. A kind without a row has the design that comes with the portal.
create table public.certificate_designs (
  type public.certificate_type primary key,
  design jsonb not null check (jsonb_typeof(design) = 'object' and length(design::text) <= 5000),
  updated_at timestamptz not null default now(),
  updated_by uuid references public.profiles (id) on delete set null default auth.uid()
);
create index certificate_designs_by_idx on public.certificate_designs (updated_by);
alter table public.certificate_designs enable row level security;
revoke all on public.certificate_designs from anon, authenticated;
grant select, insert, update, delete on public.certificate_designs to authenticated;
create policy "office reads" on public.certificate_designs for select to authenticated using ((select app.has_role('super_admin', 'accountant')));
create policy "super admin writes" on public.certificate_designs for all to authenticated
  using ((select app.has_role('super_admin'))) with check ((select app.has_role('super_admin')));

alter table public.certificates
  -- As printed, so that a new design or wording does not change a certificate already given.
  add column design jsonb check (jsonb_typeof(design) = 'object'),
  -- Those made in one go, to print together.
  add column batch uuid;
create index certificates_batch_idx on public.certificates (batch) where batch is not null;
update public.certificates set design = '{"style": "plain", "main": "#1d3c8f"}' where true;

-- How many of each class are merit students in a year.
alter table public.year_reports add column merit_count smallint not null default 3 check (merit_count between 3 and 5);
create function app.same_merit_count() returns trigger
language plpgsql security definer set search_path = ''
as $$
begin
  new.merit_count := coalesce((
    select r.merit_count from public.year_reports r join public.academic_years y on y.id = r.academic_year_id
    where y.start_date < (select n.start_date from public.academic_years n where n.id = new.academic_year_id) order by y.start_date desc limit 1
  ), new.merit_count);
  return new;
end $$;
create trigger year_reports_merit before insert on public.year_reports for each row execute function app.same_merit_count();

-- The ranks of a published year. Kept, because working them out takes the marks of a whole class.
create table public.year_ranks (
  academic_year_id uuid not null references public.year_reports (academic_year_id) on delete cascade,
  student_id uuid not null references public.students (id) on delete cascade,
  class_id uuid references public.classes (id) on delete set null,
  class_name text not null,
  section_name text not null,
  rank integer not null check (rank > 0),
  score numeric(5, 2) not null,
  class_size integer not null,
  primary key (academic_year_id, student_id)
);
create index year_ranks_student_idx on public.year_ranks (student_id);
create index year_ranks_class_idx on public.year_ranks (class_id);
alter table public.year_ranks enable row level security;
revoke all on public.year_ranks from anon, authenticated;

create function app.fill_ranks(target_year uuid) returns void
language plpgsql security definer set search_path = ''
as $$
begin
  delete from public.year_ranks r where r.academic_year_id = target_year;
  insert into public.year_ranks (academic_year_id, student_id, class_id, class_name, section_name, rank, score, class_size)
    -- Somebody who changed class in the middle of the year counts where they are now.
    select distinct on (s.id) target_year, s.id, k.id, k.name, sec.section_name, (line ->> 'rank')::integer, (line ->> 'score')::numeric, (line ->> 'class_size')::integer
    from public.sections sec join public.classes k on k.id = sec.class_id
    cross join lateral app.year_sheet(target_year, sec.id) sheet
    cross join lateral jsonb_array_elements(sheet -> 'students') line
    join public.students s on s.id = (line ->> 'id')::uuid
    where line ->> 'rank' is not null and line ->> 'score' is not null
      and exists (select 1 from public.year_reports r where r.academic_year_id = target_year and r.published_at is not null)
    order by s.id, (s.class_id = k.id) desc, k.sort_order desc;
end $$;
create function app.follow_year_report() returns trigger
language plpgsql security definer set search_path = ''
as $$ begin perform app.fill_ranks(new.academic_year_id); return null; end $$;
create trigger year_reports_ranks after update of published_at on public.year_reports
for each row when (old.published_at is distinct from new.published_at) execute function app.follow_year_report();
select app.fill_ranks(r.academic_year_id) from public.year_reports r where r.published_at is not null;

create function public.set_merit_count(target_year uuid, how_many smallint) returns void
language plpgsql security definer set search_path = ''
as $$
begin
  perform app.require_super_admin();
  update public.year_reports r set merit_count = how_many where r.academic_year_id = target_year;
  if not found then raise exception 'No year report' using errcode = 'P0002'; end if;
end $$;

-- The merit students of a published year by class, with the certificate each has been given. Equal marks share a rank, so there can be more.
create function public.merit_list(target_year uuid) returns jsonb
language sql stable security definer set search_path = ''
as $$
  select coalesce(jsonb_agg(jsonb_build_object('name', c.class_name, 'size', c.class_size, 'students', c.students) order by c.sort_order, c.class_name), '[]')
  from (
    select r.class_name, max(r.class_size) as class_size, min(k.sort_order) as sort_order, jsonb_agg(jsonb_build_object(
      'id', s.id, 'full_name', s.full_name, 'admission_no', s.admission_no, 'section', r.section_name, 'rank', r.rank, 'score', r.score,
      'certificate', (select t.id from public.certificates t where t.student_id = s.id and t.type = 'Merit' and t.cancelled_at is null and t.details ->> 'year' = y.name)
    ) order by r.rank, s.full_name, s.id) as students
    from public.year_ranks r join public.year_reports p using (academic_year_id) join public.academic_years y on y.id = r.academic_year_id
    join public.students s on s.id = r.student_id left join public.classes k on k.id = r.class_id
    where r.academic_year_id = target_year and r.rank <= p.merit_count and app.has_role('super_admin', 'accountant')
    group by r.class_id, r.class_name
  ) c
$$;

-- Every rank of one student, newest first. Families see ranks only if the year report shows them, and otherwise that the child is a merit student.
create function public.student_ranks(target_student uuid) returns table (year text, class_name text, rank integer, class_size integer, score numeric, merit boolean)
language sql stable security definer set search_path = ''
as $$
  select y.name, r.class_name || ' ' || r.section_name, case when x.office or p.show_rank then r.rank end, r.class_size, r.score, r.rank <= p.merit_count
  from (select app.has_role('super_admin', 'accountant') as office) x
  join public.year_ranks r on r.student_id = target_student join public.year_reports p using (academic_year_id) join public.academic_years y on y.id = r.academic_year_id
  where x.office or (app.is_family_of(target_student) and (p.show_rank or r.rank <= p.merit_count))
  order by y.start_date desc
$$;

-- As before, with the new kinds, and the design kept with the certificate.
create function public.issue_certificate(new_id uuid, target_student uuid, kind public.certificate_type, printed jsonb) returns uuid
language plpgsql security definer set search_path = ''
as $$
declare current_status public.student_status; this_year smallint := extract(year from app.school_today()); next integer; prefix text;
begin
  perform app.require_office();
  prefix := case kind when 'TC' then 'TC' when 'Bonafide' then 'BC' when 'Character' then 'CC' when 'Provisional' then 'PC' when 'Event' then 'EC' when 'Merit' then 'MC' end;
  if prefix is null then raise exception 'Not made here' using errcode = '42501'; end if;
  perform pg_advisory_xact_lock(hashtext('issue_certificate'));
  if exists (select 1 from public.certificates c where c.id = new_id and c.student_id = target_student and c.type = kind and c.issued_by = auth.uid()) then
    return new_id;
  end if;
  select s.status into current_status from public.students s where s.id = target_student for update;
  if not found then raise exception 'No such student' using errcode = 'P0002'; end if;
  if (kind = 'Bonafide' and current_status <> 'Active') or (kind = 'TC' and current_status = 'TC_Issued') then
    raise exception 'Not for a student who has left' using errcode = 'P0001';
  end if;
  if kind = 'Merit' and not exists (
    select 1 from public.year_ranks r join public.year_reports p using (academic_year_id) join public.academic_years y on y.id = r.academic_year_id
    where r.student_id = target_student and y.name = printed ->> 'year' and r.rank <= p.merit_count and r.rank::text = printed -> 'fields' ->> 'rank'
  ) then raise exception 'Not a merit student of that year' using errcode = 'P0001'; end if;
  select coalesce(max(c.number), 0) + 1 into next from public.certificates c where c.type = kind and c.year = this_year;
  insert into public.certificates (id, student_id, type, serial_no, year, number, issued_date, details, previous_status, design)
    values (new_id, target_student, kind, prefix || '/' || this_year || '/' || lpad(next::text, greatest(3, length(next::text)), '0'),
      this_year, next, app.school_today(), printed, case when kind = 'TC' then current_status end, (select d.design from public.certificate_designs d where d.type = kind));
  if kind = 'TC' then update public.students set status = 'TC_Issued' where id = target_student; end if;
  return new_id;
end $$;

-- Several of one kind, all or none. entries: [{"id": new id, "student": id, "printed": {...}}, ...]
create function public.issue_certificates(new_batch uuid, kind public.certificate_type, entries jsonb) returns integer
language plpgsql security definer set search_path = ''
as $$
declare entry jsonb; made integer := 0;
begin
  perform app.require_office();
  if kind not in ('Event', 'Merit') or jsonb_array_length(entries) not between 1 and 300 then raise exception 'Not made together' using errcode = '23514'; end if;
  for entry in select value from jsonb_array_elements(entries) loop
    perform public.issue_certificate((entry ->> 'id')::uuid, (entry ->> 'student')::uuid, kind, entry -> 'printed');
    update public.certificates c set batch = new_batch where c.id = (entry ->> 'id')::uuid and c.batch is null;
    made := made + 1;
  end loop;
  return made;
end $$;

-- Everyone who can be given an event certificate. Row-level security decides who may read it.
create function public.students_by_section() returns jsonb
language sql stable set search_path = ''
as $$
  select coalesce(jsonb_agg(jsonb_build_object('id', x.id, 'name', x.name, 'students', x.students) order by x.sort_order, x.name), '[]')
  from (
    select sec.id, k.name || ' ' || sec.section_name as name, k.sort_order, jsonb_agg(jsonb_build_object('id', s.id, 'name', s.full_name, 'no', s.admission_no) order by s.roll_no nulls last, s.full_name) as students
    from public.students s join public.sections sec on sec.id = s.section_id join public.classes k on k.id = sec.class_id
    where s.status = 'Active' group by sec.id, k.id
  ) x
$$;

-- The demo data gets certificates of the new kinds, and a past year with ranks. All of it goes again with the demo students and the demo year.
alter function public.load_demo(jsonb, jsonb) set schema app;
alter function app.load_demo(jsonb, jsonb) rename to load_demo_records;
create function public.load_demo(accounts jsonb, files jsonb) returns void
language plpgsql security definer set search_path = ''
as $$
declare past uuid; child record; details jsonb;
begin
  perform app.load_demo_records(accounts, files);
  insert into public.academic_years (name, start_date, end_date)
    select 'Demo last year', min(y.start_date) - interval '1 year', min(y.start_date) - 1 from public.academic_years y returning id into past;
  insert into app.demo_items values ('academic_years', past);
  insert into public.year_reports (academic_year_id, pass_percent, show_rank, grades, published_at)
    select past, e.pass_percent, true, e.grades, now() from public.exams e where app.is_demo('exams', e.id::text) limit 1;
  insert into public.year_ranks (academic_year_id, student_id, class_id, class_name, section_name, rank, score, class_size)
    select past, s.id, k.id, k.name, x.section_name, n.at, 97.4 - n.at * 1.6, n.size
    from (select id, row_number() over w as at, count(*) over (partition by class_id) as size from public.students where app.is_demo('students', id::text) window w as (partition by class_id order by (admission_no <> 'DEMO-002'), hashtext(admission_no))) n
    join public.students s on s.id = n.id join public.classes k on k.id = s.class_id join public.sections x on x.id = s.section_id where n.at <= 12;
  for child in
    select s.*, k.name || ' ' || x.section_name as place, r.rank, r.score, r.class_size from public.students s join public.classes k on k.id = s.class_id join public.sections x on x.id = s.section_id
    left join public.year_ranks r on r.student_id = s.id and r.academic_year_id = past where app.is_demo('students', s.id::text) order by s.class_id, r.rank, s.admission_no
  loop
    details := jsonb_build_object('name', child.full_name, 'admission_no', child.admission_no, 'class_name', child.place, 'guardian', child.guardian_name, 'dob', child.dob, 'studying', child.status = 'Active');
    if child.rank <= 3 then
      perform public.issue_certificate(gen_random_uuid(), child.id, 'Merit', details || jsonb_build_object('year', 'Demo last year', 'fields', jsonb_build_object('rank', child.rank::text, 'score', child.score::text, 'class_size', child.class_size::text)));
    end if;
    if child.admission_no in ('DEMO-001', 'DEMO-012', 'DEMO-023', 'DEMO-034') then
      perform public.issue_certificate(gen_random_uuid(), child.id, 'Event', details || jsonb_build_object('year', null, 'fields', jsonb_build_object('event', 'the inter-class quiz',
        'award', case child.admission_no when 'DEMO-001' then 'first place' when 'DEMO-012' then 'second place' when 'DEMO-023' then 'third place' else 'taking part' end, 'event_date', (app.school_today() - 3)::text)));
    end if;
    if child.admission_no = 'DEMO-039' then
      perform public.issue_certificate(gen_random_uuid(), child.id, 'Provisional', details || jsonb_build_object('year', null, 'fields', jsonb_build_object('exam', 'Demo Board Examination', 'held', 'March', 'result', 'first division')));
    end if;
  end loop;
end $$;

revoke execute on function app.load_demo_records(jsonb, jsonb), app.same_merit_count(), app.fill_ranks(uuid), app.follow_year_report(), public.load_demo(jsonb, jsonb), public.set_merit_count(uuid, smallint), public.merit_list(uuid), public.student_ranks(uuid),
  public.issue_certificate(uuid, uuid, public.certificate_type, jsonb), public.issue_certificates(uuid, public.certificate_type, jsonb), public.students_by_section() from public, anon, authenticated;
grant execute on function public.load_demo(jsonb, jsonb), public.set_merit_count(uuid, smallint), public.merit_list(uuid), public.student_ranks(uuid),
  public.issue_certificate(uuid, uuid, public.certificate_type, jsonb), public.issue_certificates(uuid, public.certificate_type, jsonb), public.students_by_section() to authenticated;
