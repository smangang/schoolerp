-- More about everyone on the staff: personal and job details, education and earlier jobs, and their papers as photos or PDFs.
-- HR and the super admin keep all of it, under the same rules as the staff record itself.
alter table public.employees
  add column email text check (length(email) <= 254),
  add column gender text check (gender in ('Female', 'Male', 'Other')),
  add column marital_status text check (marital_status in ('Single', 'Married', 'Other')),
  add column relative_name text check (length(relative_name) <= 200),
  add column blood_group text check (blood_group in ('A+', 'A-', 'B+', 'B-', 'AB+', 'AB-', 'O+', 'O-')),
  add column home_address text check (length(home_address) <= 500),
  add column department text check (length(department) <= 80),
  add column work_hours text check (length(work_hours) <= 80),
  -- For teaching staff.
  add column teacher_level text check (teacher_level in ('PrePrimary', 'PRT', 'TGT', 'PGT')),
  add column teaches text check (length(teaches) <= 200);

-- Whether the caller may change this staff record: HR for everyone else, and the super admin.
create function app.keeps_employee(employee uuid) returns boolean
language sql stable security definer set search_path = ''
as $$ select app.has_role('super_admin') or (app.has_role('hr') and employee is distinct from app.my_employee()) $$;
revoke execute on function app.keeps_employee(uuid) from public, anon;
grant execute on function app.keeps_employee(uuid) to authenticated;

-- The ids below are made by the browser, so that an entry sent twice is kept once.
create table public.staff_education (
  id uuid primary key,
  employee_id uuid not null references public.employees (id) on delete cascade,
  level text not null check (level in ('ClassX', 'ClassXII', 'Diploma', 'Graduate', 'Postgraduate', 'TeachingDegree', 'Doctorate', 'EligibilityTest', 'Training')),
  name text not null check (length(trim(name)) between 1 and 120),
  subjects text check (length(subjects) <= 200),
  institute text check (length(institute) <= 200),
  year smallint check (year between 1940 and 2100),
  result text check (length(result) <= 40),
  number text check (length(number) <= 60),
  created_at timestamptz not null default now()
);
create index staff_education_employee_idx on public.staff_education (employee_id);

create table public.staff_jobs (
  id uuid primary key,
  employee_id uuid not null references public.employees (id) on delete cascade,
  employer text not null check (length(trim(employer)) between 1 and 200),
  job_title text not null check (length(trim(job_title)) between 1 and 80),
  starts date not null check (starts >= '1940-01-01'),
  ends date not null check (ends >= starts),
  -- Only teaching counts as teaching experience.
  teaching boolean not null default false,
  detail text check (length(detail) <= 300),
  created_at timestamptz not null default now()
);
create index staff_jobs_employee_idx on public.staff_jobs (employee_id);

create table public.staff_documents (
  id uuid primary key,
  employee_id uuid not null references public.employees (id) on delete cascade,
  kind text not null check (kind in ('Photo', 'Aadhaar', 'Pan', 'Degree', 'Eligibility', 'Experience', 'Appointment', 'Police', 'Medical', 'Licence', 'Bank', 'Other')),
  title text check (length(title) between 1 and 120),
  number text check (length(number) between 1 and 60),
  valid_until date,
  file_paths text[] not null check (cardinality(file_paths) between 1 and 5),
  added_at timestamptz not null default now(),
  check (kind <> 'Other' or title is not null),
  -- The whole Aadhaar number is never kept, only its last four digits.
  check (kind <> 'Aadhaar' or number ~ '^[0-9]{4}$')
);
create index staff_documents_employee_idx on public.staff_documents (employee_id);

do $$
declare t text;
begin
  foreach t in array array['staff_education', 'staff_jobs', 'staff_documents'] loop
    execute format('alter table public.%I enable row level security', t);
    execute format('revoke all on public.%I from anon, authenticated', t);
    execute format('grant select, insert, update, delete on public.%I to authenticated', t);
    execute format('create policy "hr reads" on public.%I for select to authenticated using ((select app.has_role(''super_admin'', ''hr'')))', t);
    execute format('create policy "hr adds" on public.%I for insert to authenticated with check (app.keeps_employee(employee_id))', t);
    execute format('create policy "hr changes" on public.%I for update to authenticated using (app.keeps_employee(employee_id)) with check (app.keeps_employee(employee_id))', t);
    execute format('create policy "hr removes" on public.%I for delete to authenticated using (app.keeps_employee(employee_id))', t);
  end loop;
end $$;

-- A file is stored first and then named in the document. One that a document names stays.
insert into storage.buckets (id, name, public, file_size_limit) values ('staff', 'staff', false, 10485760) on conflict (id) do nothing;
create policy "hr reads staff files" on storage.objects for select to authenticated
  using (bucket_id = 'staff' and (select app.has_role('super_admin', 'hr')));
create policy "hr adds staff files" on storage.objects for insert to authenticated
  with check (bucket_id = 'staff' and (select app.has_role('super_admin', 'hr')));
create policy "hr clears unused staff files" on storage.objects for delete to authenticated
  using (bucket_id = 'staff' and (select app.has_role('super_admin', 'hr'))
    and not exists (select 1 from public.staff_documents d where objects.name = any (d.file_paths)));

-- ---------------------------------------------------------------- Demo data
-- As before, the earlier functions stay and are called from new ones that add the details.
alter function public.load_demo(jsonb, jsonb) rename to load_demo_staff;
alter function public.load_demo_staff(jsonb, jsonb) set schema app;
alter function public.clear_demo(uuid[]) rename to clear_demo_staff;
alter function public.clear_demo_staff(uuid[]) set schema app;
revoke execute on function app.load_demo_staff(jsonb, jsonb), app.clear_demo_staff(uuid[]) from public, anon, authenticated;

create function public.load_demo(accounts jsonb, files jsonb) returns void
language plpgsql security definer set search_path = ''
as $$
declare person record;
begin
  perform app.load_demo_staff(accounts, files);
  for person in select e.id, e.kind, e.job_title, e.joined_on, row_number() over (order by e.employee_no)::integer as n from public.employees e where app.is_demo('employees', e.id::text) loop
    update public.employees set
      email = 'staff' || person.n || '@demo.invalid', gender = (array['Female', 'Male', 'Female', 'Male', 'Female', 'Female', 'Female', 'Male', 'Female', 'Male'])[person.n],
      marital_status = case when person.n % 3 = 0 then 'Single' else 'Married' end, relative_name = 'Relative ' || person.n || ' (demo)', blood_group = (array['A+', 'B+', 'O+', 'AB+', 'O-'])[person.n % 5 + 1],
      birth_date = person.joined_on - 9000 - person.n * 300, address = 'Demo Lane ' || person.n, emergency_contact = 'Relative ' || person.n || ', 10000 00130',
      qualification = case when person.kind = 'Teaching' then 'M.A., B.Ed.' when person.n <= 7 then 'B.Com.' else 'Class X' end,
      department = case when person.kind = 'Teaching' then 'Teaching' when person.n <= 7 then 'Office' when person.job_title = 'Bus driver' then 'Transport' else 'Support' end,
      work_hours = case when person.kind = 'Teaching' or person.n <= 7 then '8 am to 3 pm' else '6 am to 2 pm' end,
      teacher_level = case when person.kind = 'Teaching' then (array['PGT', 'TGT', 'TGT', 'PRT', 'PRT'])[person.n] end,
      teaches = case when person.kind = 'Teaching' then (array['English', 'Mathematics, Science', 'Social studies', 'Hindi', 'All subjects'])[person.n] end
    where id = person.id;
    insert into public.staff_jobs (id, employee_id, employer, job_title, starts, ends, teaching)
      values (gen_random_uuid(), person.id, 'Hill View School (demo)', person.job_title, person.joined_on - 365 * (person.n % 4 + 1), person.joined_on - 1, person.kind = 'Teaching');
    if person.kind = 'Teaching' then
      insert into public.staff_education (id, employee_id, level, name, subjects, institute, year, result)
        select gen_random_uuid(), person.id, x.level, x.name, x.subjects, 'Demo University', extract(year from person.joined_on) - x.ago, x.result
        from (values ('Graduate', 'B.A.', 'English', 9, '61%'), ('Postgraduate', 'M.A.', 'English', 7, '64%'), ('TeachingDegree', 'B.Ed.', null, 6, 'First division')) x(level, name, subjects, ago, result);
    end if;
  end loop;
  insert into public.staff_documents (id, employee_id, kind, title, valid_until, file_paths)
    select gen_random_uuid(), e.id, x.kind, x.title, case when x.expires then app.school_today() + 20 end, array[x.path]
    from (values ('Senior teacher', 'Photo', null, false, files #>> '{staff,photo}'), ('Senior teacher', 'Degree', 'B.Ed. (demo)', false, files #>> '{staff,degree}'), ('Bus driver', 'Licence', null, true, files #>> '{staff,licence}')) x(job, kind, title, expires, path)
      join public.employees e on e.job_title = x.job and app.is_demo('employees', e.id::text)
    where x.path is not null;
end $$;

create function public.clear_demo(also uuid[]) returns jsonb
language plpgsql security definer set search_path = ''
as $$
declare gone text[]; result jsonb;
begin
  perform app.require_super_admin();
  -- Also the files that someone added to a demo record by hand.
  gone := array(select distinct 'staff/' || f from public.staff_documents d cross join unnest(d.file_paths) f where app.is_demo('employees', d.employee_id::text));
  result := app.clear_demo_staff(also);
  return jsonb_set(result, '{files}', (select coalesce(jsonb_agg(distinct x), '[]') from (select jsonb_array_elements_text(result -> 'files') union select unnest(gone)) y(x)));
end $$;
revoke execute on function public.load_demo(jsonb, jsonb), public.clear_demo(uuid[]) from public, anon;
grant execute on function public.load_demo(jsonb, jsonb), public.clear_demo(uuid[]) to authenticated;
