-- The checklist a new school works through. What is done is read from the records themselves, so only
-- the steps a school does not need and the end of the setup are stored.
alter table public.system_settings
  add column setup_skipped text[] not null default '{}' check (setup_skipped <@ array['periods', 'timetable', 'fees', 'holidays']),
  -- From then on the floating checklist is gone.
  add column setup_finished_at timestamptz;
grant select (setup_skipped, setup_finished_at), update (setup_skipped, setup_finished_at) on public.system_settings to authenticated;

-- Runs as the caller, and gives nothing to anyone but the super admin.
create function public.setup_progress() returns jsonb
language sql stable set search_path = ''
as $$
  with used as (
    -- A class without sections is not in use.
    select c.id, c.name, c.sort_order from public.classes c where exists (select 1 from public.sections s where s.class_id = c.id)
  ), places as (
    select s.id, c.name || ' ' || s.section_name as name, s.class_teacher_id, c.sort_order from public.sections s join public.classes c on c.id = s.class_id
  ), year as (
    select y.id, y.start_date, y.end_date from public.academic_years y where y.is_current
  )
  select jsonb_build_object(
    'finished_at', g.setup_finished_at,
    'skipped', g.setup_skipped,
    'address', nullif(trim(g.contact_address), '') is not null,
    'phone', nullif(trim(g.contact_phone), '') is not null,
    'year', exists (select 1 from year),
    'sections', (select count(*) from places),
    'no_subjects', (select coalesce(jsonb_agg(u.name order by u.sort_order, u.name), '[]') from used u where not exists (select 1 from public.subjects x where x.class_id = u.id)),
    'teachers', (select count(*) from public.profiles p where p.role = 'teacher' and p.is_active),
    'no_class_teacher', (select coalesce(jsonb_agg(p.name order by p.sort_order, p.name), '[]') from places p where p.class_teacher_id is null),
    'students', (select count(*) from public.students s where s.status = 'Active'),
    'no_section', (select count(*) from public.students s where s.status = 'Active' and s.section_id is null),
    'periods', (select count(*) from public.periods),
    'no_lessons', (select coalesce(jsonb_agg(p.name order by p.sort_order, p.name), '[]') from places p where not exists (select 1 from public.timetables t where t.section_id = p.id)),
    'no_fees', (select coalesce(jsonb_agg(u.name order by u.sort_order, u.name), '[]') from used u
      where not exists (select 1 from public.fee_structures f join year y on y.id = f.academic_year_id where f.class_id = u.id)),
    'holidays', (select count(*) from public.holidays h join year y on h.starts <= y.end_date and h.ends >= y.start_date),
    'backup', exists (select 1 from public.backup_runs b where b.file_name is not null),
    'logo', g.school_logo_path is not null,
    'internet', g.online_access_enabled,
    'whatsapp', g.whatsapp_enabled,
    'online_payments', g.online_payments_enabled,
    'cloud', g.cloud_backup_since is not null
  )
  from public.system_settings g where (select app.has_role('super_admin'))
$$;
revoke execute on function public.setup_progress() from public, anon;
grant execute on function public.setup_progress() to authenticated;
