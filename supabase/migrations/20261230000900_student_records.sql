-- Student records: who to call, where the record came from, and help for the import.

alter table public.students
  add column guardian_name text check (length(guardian_name) <= 200),
  add column guardian_phone text check (guardian_phone ~ '^[0-9+() -]{6,20}$'),
  add column guardian_email text check (length(guardian_email) <= 254),
  -- Unique, so one application cannot become two students.
  add column admission_id uuid unique references public.admissions (id) on delete set null,
  add column created_at timestamptz not null default now(),
  add constraint students_admission_no_length check (length(trim(admission_no)) between 1 and 40),
  add constraint students_address_length check (length(address) <= 500);
create unique index students_admission_no_ci_idx on public.students (lower(admission_no));
create index students_created_idx on public.students (created_at desc);

-- The office adds and edits students. Removing a record is for the super admin.
create policy "only super admin deletes students" on public.students as restrictive for delete to authenticated
  using ((select app.has_role('super_admin')));

-- For checking an import. One value instead of rows, because the API cuts long
-- lists off at 1000 rows. Runs as the caller, so it shows only what they may see.
create function public.student_import_lookup(numbers text[]) returns jsonb
language sql stable set search_path = ''
as $$
  select jsonb_build_object(
    'existing', coalesce((
      select jsonb_agg(lower(s.admission_no)) from public.students s
      where lower(s.admission_no) in (select lower(n) from unnest(numbers) n)
    ), '[]'),
    'rolls', coalesce((
      select jsonb_agg(s.section_id || ' ' || s.roll_no) from public.students s
      where s.status = 'Active' and s.section_id is not null and s.roll_no is not null
    ), '[]')
  )
$$;
grant execute on function public.student_import_lookup(text[]) to authenticated;

-- For suggesting the next number. Everyone in one import has the same time, and
-- as text M999 sorts after M1200, so the longer number wins.
create function public.latest_admission_no() returns text
language sql stable set search_path = ''
as $$
  select admission_no from public.students
  order by created_at desc, length(admission_no) desc, admission_no desc limit 1
$$;
grant execute on function public.latest_admission_no() to authenticated;
