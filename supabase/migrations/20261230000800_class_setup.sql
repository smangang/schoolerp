-- What the Classes screens need: tidy names, a class order and one current school year.

alter table public.classes add constraint classes_name_length check (length(trim(name)) between 1 and 60);
alter table public.sections
  add constraint sections_name_length check (length(trim(section_name)) between 1 and 30);
alter table public.subjects
  add constraint subjects_name_length check (length(trim(name)) between 1 and 100),
  add constraint subjects_code_length check (length(trim(code)) between 1 and 20);
alter table public.academic_years
  add constraint academic_years_name_length check (length(trim(name)) between 1 and 40);

-- "a" and "A" are the same section to everyone at school.
create unique index classes_name_ci_idx on public.classes (lower(name));
create unique index sections_name_ci_idx on public.sections (class_id, lower(section_name));
create unique index subjects_code_ci_idx on public.subjects (class_id, lower(code));

-- These run as the caller, so row-level security lets only a super admin change anything.

-- Adds or renames a class and puts it after another one, or first.
create function public.save_class(target uuid, class_name text, after_class uuid) returns uuid
language plpgsql set search_path = ''
as $$
declare saved uuid;
begin
  if not app.has_role('super_admin') then
    raise exception 'Only a super admin can change classes' using errcode = '42501';
  end if;
  perform pg_advisory_xact_lock(hashtext('save_class'));
  if target is null then
    insert into public.classes (name) values (trim(class_name)) returning id into saved;
  else
    update public.classes set name = trim(class_name) where id = target returning id into saved;
    if saved is null then raise exception 'No such class' using errcode = 'P0002'; end if;
  end if;

  with others as (
    select id, row_number() over (order by sort_order, name) as place from public.classes where id <> saved
  ), slot as (
    select coalesce((select place from others where id = after_class), 0) as place
  ), placed as (
    select id, case when place > (select place from slot) then place + 1 else place end as place from others
    union all select saved, (select place from slot) + 1
  )
  update public.classes c set sort_order = placed.place from placed where placed.id = c.id and c.sort_order <> placed.place;
  return saved;
end $$;
grant execute on function public.save_class(uuid, text, uuid) to authenticated;

create function public.set_current_year(target uuid) returns void
language plpgsql set search_path = ''
as $$
begin
  if not app.has_role('super_admin') then
    raise exception 'Only a super admin can change the school year' using errcode = '42501';
  end if;
  if not exists (select 1 from public.academic_years where id = target) then
    raise exception 'No such school year' using errcode = 'P0002';
  end if;
  update public.academic_years set is_current = false where is_current and id <> target;
  update public.academic_years set is_current = true where id = target and not is_current;
end $$;
grant execute on function public.set_current_year(uuid) to authenticated;
