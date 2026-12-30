-- File buckets. Tables store relative paths such as students/<student id>/photo.jpg.

insert into storage.buckets (id, name, public, file_size_limit) values
  ('school-assets', 'school-assets', true, 10485760),
  ('students', 'students', false, 10485760),
  ('admissions', 'admissions', false, 10485760)
on conflict (id) do nothing;

-- The first folder of a students file is the student's id.
create function app.student_of_file(path text) returns uuid
language plpgsql immutable set search_path = ''
as $$
begin
  return split_part(path, '/', 1)::uuid;
exception when invalid_text_representation then
  return null;
end $$;
grant execute on function app.student_of_file(text) to authenticated;

create policy "super admin manages school assets" on storage.objects for all to authenticated
  using (bucket_id = 'school-assets' and (select app.has_role('super_admin')))
  with check (bucket_id = 'school-assets' and (select app.has_role('super_admin')));

create policy "office manages student files" on storage.objects for all to authenticated
  using (bucket_id = 'students' and (select app.has_role('super_admin', 'accountant')))
  with check (bucket_id = 'students' and (select app.has_role('super_admin', 'accountant')));
create policy "teachers and family read student files" on storage.objects for select to authenticated
  using (
    bucket_id = 'students'
    and (app.teaches_student(app.student_of_file(name)) or app.is_family_of(app.student_of_file(name)))
  );

create policy "office manages admission files" on storage.objects for all to authenticated
  using (bucket_id = 'admissions' and (select app.has_role('super_admin', 'accountant')))
  with check (bucket_id = 'admissions' and (select app.has_role('super_admin', 'accountant')));
