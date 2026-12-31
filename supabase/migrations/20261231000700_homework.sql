-- Homework and class notes with files. The table was empty until now.

alter table public.homework
  drop column attachment_path,
  -- Paths in the homework bucket, <homework id>/<file>.
  add column attachment_paths text[] not null default '{}' check (cardinality(attachment_paths) <= 5),
  add column assigned_on date not null default app.school_today(),
  add column created_at timestamptz not null default now(),
  add constraint homework_title_length check (length(trim(title)) between 1 and 120),
  add constraint homework_description_length check (length(description) <= 4000);
comment on column public.homework.due_date is 'Empty for notes, which are not handed in';
create index homework_assigned_idx on public.homework (assigned_on desc);
create index homework_teacher_idx on public.homework (teacher_id);

revoke insert, update on public.homework from authenticated;
grant insert (id, class_id, section_id, subject_id, title, description, due_date), update (title, description, due_date, attachment_paths)
  on public.homework to authenticated;

-- can_enter_marks says who teaches a subject in a section. Without a section it is only the subject's
-- own teacher, so someone timetabled in one section cannot write to the whole class.
grant execute on function app.can_enter_marks(uuid, uuid) to authenticated;
drop policy "teachers manage own homework" on public.homework;
create policy "teachers set homework" on public.homework for insert to authenticated
  with check (teacher_id = (select auth.uid()) and (select app.has_role('teacher')) and app.can_enter_marks(subject_id, section_id));
-- Kept after a change of teacher too, so people can always correct and remove their own.
create policy "teachers change own homework" on public.homework for update to authenticated
  using (teacher_id = (select auth.uid()) and (select app.has_role('teacher')))
  with check (teacher_id = (select auth.uid()));
create policy "teachers read own homework" on public.homework for select to authenticated
  using (teacher_id = (select auth.uid()) and (select app.has_role('teacher')));
create policy "teachers remove own homework" on public.homework for delete to authenticated
  using (teacher_id = (select auth.uid()) and (select app.has_role('teacher')));

insert into storage.buckets (id, name, public, file_size_limit) values ('homework', 'homework', false, 10485760) on conflict (id) do nothing;

-- The first folder is the homework's id. student_of_file only reads it as a uuid.
create policy "super admin manages homework files" on storage.objects for all to authenticated
  using (bucket_id = 'homework' and (select app.has_role('super_admin'))) with check (bucket_id = 'homework' and (select app.has_role('super_admin')));
-- Whoever may read the homework may read its files: the subquery follows the homework policies.
create policy "homework files are read with the homework" on storage.objects for select to authenticated
  using (bucket_id = 'homework' and exists (select 1 from public.homework h where h.id = app.student_of_file(objects.name)));
create policy "teachers add files to own homework" on storage.objects for insert to authenticated
  with check (bucket_id = 'homework' and (select app.has_role('teacher'))
    and exists (select 1 from public.homework h where h.id = app.student_of_file(objects.name) and h.teacher_id = auth.uid()));
create policy "teachers remove files of own homework" on storage.objects for delete to authenticated
  using (bucket_id = 'homework' and (select app.has_role('teacher'))
    and exists (select 1 from public.homework h where h.id = app.student_of_file(objects.name) and h.teacher_id = auth.uid()));
