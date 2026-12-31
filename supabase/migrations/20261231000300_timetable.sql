-- Timetable: one set of period times for the school, and a whole section saved at once.

create table public.periods (
  period_no smallint primary key check (period_no between 1 and 12),
  start_time time not null,
  end_time time not null check (end_time > start_time)
);
alter table public.periods enable row level security;
grant select, insert, update, delete on public.periods to authenticated;
create policy "members read" on public.periods for select to authenticated using ((select app.is_member()));
create policy "super admin manages" on public.periods for all to authenticated
  using ((select app.has_role('super_admin'))) with check ((select app.has_role('super_admin')));

-- Times belong to the period, so a lesson cannot disagree with it.
alter table public.timetables
  drop column start_time,
  drop column end_time,
  drop constraint timetables_room_no_day_of_week_period_no_key,
  add constraint timetables_period_fkey foreign key (period_no) references public.periods (period_no) on delete restrict,
  add constraint timetables_room_length check (length(trim(room_no)) between 1 and 30);
-- "Lab 1" and "lab 1" are the same room.
create unique index timetables_room_idx on public.timetables (lower(room_no), day_of_week, period_no);

-- Replaces all period times: [{"start": "09:00", "end": "09:40"}, ...] in order.
create function public.save_periods(list jsonb) returns void
language plpgsql set search_path = ''
as $$
begin
  if not app.has_role('super_admin') then
    raise exception 'Only a super admin can change the periods' using errcode = '42501';
  end if;
  delete from public.periods where period_no > jsonb_array_length(list);
  insert into public.periods (period_no, start_time, end_time)
    select place, (item ->> 'start')::time, (item ->> 'end')::time from jsonb_array_elements(list) with ordinality as t(item, place)
  on conflict (period_no) do update set start_time = excluded.start_time, end_time = excluded.end_time;
  if exists (select 1 from public.periods a join public.periods b on b.period_no = a.period_no + 1 where b.start_time < a.end_time) then
    raise exception 'Periods overlap' using errcode = '23514';
  end if;
end $$;

-- Replaces the week of one section: [{"day": 1, "period": 1, "subject": id, "teacher": id, "room": null}, ...].
-- The unique rules on the table refuse a teacher or room that is taken.
create function public.save_timetable(target_section uuid, lessons jsonb) returns void
language plpgsql set search_path = ''
as $$
declare target_class uuid;
begin
  if not app.has_role('super_admin') then
    raise exception 'Only a super admin can change the timetable' using errcode = '42501';
  end if;
  select class_id into target_class from public.sections where id = target_section;
  if target_class is null then raise exception 'No such section' using errcode = 'P0002'; end if;

  create temporary table wanted on commit drop as
    select day, period, subject, teacher, nullif(trim(room), '') as room
    from jsonb_to_recordset(lessons) as l(day smallint, period smallint, subject uuid, teacher uuid, room text);
  delete from public.timetables t where t.section_id = target_section and not exists (
    select 1 from pg_temp.wanted w where w.day = t.day_of_week and w.period = t.period_no
      and w.subject = t.subject_id and w.teacher = t.teacher_id and w.room is not distinct from t.room_no
  );
  -- What is left is unchanged, so it may keep a teacher who has left. New lessons may not get one.
  delete from pg_temp.wanted w using public.timetables t
    where t.section_id = target_section and t.day_of_week = w.day and t.period_no = w.period;
  if exists (
    select 1 from pg_temp.wanted w where not exists (
      select 1 from public.profiles p where p.id = w.teacher and p.role = 'teacher' and p.is_active
    )
  ) then
    raise exception 'Not an active teacher' using errcode = 'P0001';
  end if;
  insert into public.timetables (class_id, section_id, day_of_week, period_no, subject_id, teacher_id, room_no)
    select target_class, target_section, day, period, subject, teacher, room from pg_temp.wanted;
  drop table pg_temp.wanted;
end $$;

-- One section's or one teacher's week with names. Teachers cannot read each other's
-- profiles, so this looks the names up for them, for staff only.
create function public.timetable_week(target_section uuid, target_teacher uuid)
returns table (
  day smallint, period smallint, section_id uuid, section text, subject_id uuid, subject text,
  teacher_id uuid, teacher text, teacher_left boolean, room text
)
language sql stable security definer set search_path = ''
as $$
  select t.day_of_week, t.period_no, t.section_id, c.name || ' ' || s.section_name, t.subject_id, sub.name,
    t.teacher_id, p.full_name, not (p.is_active and p.role = 'teacher'), t.room_no
  from public.timetables t
  join public.sections s on s.id = t.section_id
  join public.classes c on c.id = t.class_id
  join public.subjects sub on sub.id = t.subject_id
  join public.profiles p on p.id = t.teacher_id
  where app.has_role('super_admin', 'accountant', 'teacher')
    and (t.section_id = target_section or t.teacher_id = target_teacher)
  order by t.day_of_week, t.period_no
$$;

-- Which teachers and rooms other sections use, as one value because it can pass 1000 rows.
create function public.timetable_taken(except_section uuid) returns jsonb
language sql stable set search_path = ''
as $$
  select coalesce(jsonb_agg(jsonb_build_object(
    'day', t.day_of_week, 'period', t.period_no, 'teacher_id', t.teacher_id, 'room', t.room_no, 'section', c.name || ' ' || s.section_name
  )), '[]')
  from public.timetables t join public.sections s on s.id = t.section_id join public.classes c on c.id = t.class_id
  where t.section_id <> except_section
$$;

revoke execute on function public.save_periods(jsonb), public.save_timetable(uuid, jsonb),
  public.timetable_week(uuid, uuid), public.timetable_taken(uuid) from public, anon;
grant execute on function public.save_periods(jsonb), public.save_timetable(uuid, jsonb),
  public.timetable_week(uuid, uuid), public.timetable_taken(uuid) to authenticated;
