-- Certificates and marksheets are kept with the qualification, and experience letters with the job they are about.
-- The name of a file says what it is: <staff record>/certificate-<id>.pdf, marksheet- or letter-.
alter table public.staff_education add column file_paths text[] not null default '{}' check (cardinality(file_paths) <= 10);
alter table public.staff_jobs add column file_paths text[] not null default '{}' check (cardinality(file_paths) <= 10);

-- Nobody saves one without a paper. Entries from before this rule stay, and need one the next time they are changed.
drop policy "hr adds" on public.staff_education;
drop policy "hr changes" on public.staff_education;
drop policy "hr adds" on public.staff_jobs;
drop policy "hr changes" on public.staff_jobs;
create policy "hr adds" on public.staff_education for insert to authenticated with check (app.keeps_employee(employee_id) and cardinality(file_paths) > 0);
create policy "hr changes" on public.staff_education for update to authenticated using (app.keeps_employee(employee_id)) with check (app.keeps_employee(employee_id) and cardinality(file_paths) > 0);
create policy "hr adds" on public.staff_jobs for insert to authenticated with check (app.keeps_employee(employee_id) and cardinality(file_paths) > 0);
create policy "hr changes" on public.staff_jobs for update to authenticated using (app.keeps_employee(employee_id)) with check (app.keeps_employee(employee_id) and cardinality(file_paths) > 0);

-- Small files of three kinds. Larger ones from before stay readable.
update storage.buckets set file_size_limit = 1048576, allowed_mime_types = '{image/jpeg,image/png,application/pdf}' where id = 'staff';
drop policy "hr clears unused staff files" on storage.objects;
create policy "hr clears unused staff files" on storage.objects for delete to authenticated
  using (bucket_id = 'staff' and (select app.has_role('super_admin', 'hr'))
    and not exists (select 1 from public.staff_documents d where objects.name = any (d.file_paths))
    and not exists (select 1 from public.staff_education d where objects.name = any (d.file_paths))
    and not exists (select 1 from public.staff_jobs d where objects.name = any (d.file_paths)));

-- The demo staff share one certificate and one letter.
alter function public.load_demo(jsonb, jsonb) rename to load_demo_cards;
alter function public.load_demo_cards(jsonb, jsonb) set schema app;
alter function public.clear_demo(uuid[]) rename to clear_demo_documents;
alter function public.clear_demo_documents(uuid[]) set schema app;
revoke execute on function app.load_demo_cards(jsonb, jsonb), app.clear_demo_documents(uuid[]) from public, anon, authenticated;
create function public.load_demo(accounts jsonb, files jsonb) returns void
language plpgsql security definer set search_path = ''
as $$
begin
  perform app.load_demo_cards(accounts, files);
  update public.staff_education set file_paths = array[files #>> '{staff,degree}'] where app.is_demo('employees', employee_id::text) and files #>> '{staff,degree}' is not null;
  update public.staff_jobs set file_paths = array[files #>> '{staff,letter}'] where app.is_demo('employees', employee_id::text) and files #>> '{staff,letter}' is not null;
  delete from public.staff_documents where kind = 'Degree' and app.is_demo('employees', employee_id::text);
end $$;
create function public.clear_demo(also uuid[]) returns jsonb
language plpgsql security definer set search_path = ''
as $$
declare gone text[]; result jsonb;
begin
  perform app.require_super_admin();
  gone := array(select distinct 'staff/' || f from (select employee_id, file_paths from public.staff_education union all select employee_id, file_paths from public.staff_jobs) d cross join unnest(d.file_paths) f where app.is_demo('employees', d.employee_id::text));
  result := app.clear_demo_documents(also);
  return jsonb_set(result, '{files}', (select coalesce(jsonb_agg(distinct x), '[]') from (select jsonb_array_elements_text(result -> 'files') union select unnest(gone)) y(x)));
end $$;
revoke execute on function public.load_demo(jsonb, jsonb), public.clear_demo(uuid[]) from public, anon;
grant execute on function public.load_demo(jsonb, jsonb), public.clear_demo(uuid[]) to authenticated;
