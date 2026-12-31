-- Accounts for parents, made by the office, and what the parent screens read.

-- As before, and the office can also say that a parent must choose a new password.
create or replace function app.guard_profile_privileges() returns trigger
language plpgsql set search_path = ''
as $$
begin
  if (new.id, new.role, new.is_active, new.must_change_password)
       is distinct from (old.id, old.role, old.is_active, old.must_change_password)
     and auth.uid() is not null then
    if not app.has_role('super_admin') and not (
      app.has_role('accountant') and old.role = 'parent' and new.must_change_password
      and (new.id, new.role, new.is_active) is not distinct from (old.id, old.role, old.is_active)
    ) then
      raise exception 'Only a super admin can change roles or access' using errcode = '42501';
    end if;
    -- Keeps at least one super admin able to sign in.
    if old.id = auth.uid() then
      raise exception 'You cannot change your own role or access' using errcode = '42501';
    end if;
  end if;
  return new;
end $$;

alter table public.student_parents add constraint student_parents_relationship check (relationship in ('Father', 'Mother', 'Guardian'));

-- Sign-in names are kept in the auth schema, which the API does not expose.
create function public.parent_accounts(target_student uuid)
returns table (id uuid, full_name text, email text, relationship text, must_change_password boolean, last_sign_in_at timestamptz, other_children text[])
language sql stable security definer set search_path = ''
as $$
  select p.id, p.full_name, u.email::text, l.relationship, p.must_change_password, u.last_sign_in_at,
    array(select s.full_name from public.student_parents o join public.students s on s.id = o.student_id
      where o.parent_profile_id = p.id and o.student_id <> target_student order by s.full_name)
  from public.student_parents l join public.profiles p on p.id = l.parent_profile_id join auth.users u on u.id = p.id
  where l.student_id = target_student and p.role = 'parent' and app.has_role('super_admin', 'accountant')
  order by l.is_primary_contact desc, p.full_name
$$;

-- The parent who already signs in with this name, for brothers and sisters.
create function public.find_parent(address text) returns table (id uuid, full_name text, children text[])
language sql stable security definer set search_path = ''
as $$
  select p.id, p.full_name,
    array(select s.full_name from public.student_parents o join public.students s on s.id = o.student_id where o.parent_profile_id = p.id order by s.full_name)
  from auth.users u join public.profiles p on p.id = u.id
  where lower(u.email) = lower(address) and p.role = 'parent' and app.has_role('super_admin', 'accountant')
$$;

-- Links a parent to a student. With a name, it first makes the profile for a sign-in the portal's server has just created.
create function public.add_parent(account uuid, target_student uuid, relation text, new_name text default null, new_phone text default null) returns void
language plpgsql security definer set search_path = ''
as $$
begin
  perform app.require_office();
  if new_name is not null then
    insert into public.profiles (id, full_name, phone, role, must_change_password) values (account, new_name, new_phone, 'parent', true);
  elsif not exists (select 1 from public.profiles p where p.id = account and p.role = 'parent') then
    raise exception 'No such parent' using errcode = 'no_data_found';
  end if;
  insert into public.student_parents (parent_profile_id, student_id, relationship, is_primary_contact)
  values (account, target_student, relation, not exists (select 1 from public.student_parents l where l.student_id = target_student and l.is_primary_contact))
  on conflict (parent_profile_id, student_id) do update set relationship = excluded.relationship;
end $$;

-- Called before a temporary password is set.
create function public.expect_new_password(account uuid) returns void
language plpgsql security definer set search_path = ''
as $$
begin
  perform app.require_office();
  update public.profiles p set must_change_password = true where p.id = account and p.role = 'parent';
  if not found then raise exception 'No such parent' using errcode = 'no_data_found'; end if;
end $$;

-- True when the parent has no child left, so that the portal's server can delete the sign-in.
create function public.remove_parent(account uuid, target_student uuid) returns boolean
language plpgsql security definer set search_path = ''
as $$
begin
  perform app.require_office();
  delete from public.student_parents l using public.profiles p
    where l.parent_profile_id = account and l.student_id = target_student and p.id = account and p.role = 'parent';
  if not found then raise exception 'No such parent' using errcode = 'no_data_found'; end if;
  -- Another parent becomes the one the school contacts first.
  update public.student_parents l set is_primary_contact = true
    where l.student_id = target_student
      and l.parent_profile_id = (select o.parent_profile_id from public.student_parents o where o.student_id = target_student order by o.parent_profile_id limit 1)
      and not exists (select 1 from public.student_parents o where o.student_id = target_student and o.is_primary_contact);
  return not exists (select 1 from public.student_parents l where l.parent_profile_id = account);
end $$;

-- The week of one child's section. Parents cannot read teachers' profiles, only the names here.
create function public.family_timetable(target_student uuid)
returns table (
  day smallint, period smallint, section_id uuid, section text, subject_id uuid, subject text,
  teacher_id uuid, teacher text, teacher_left boolean, room text
)
language sql stable security definer set search_path = ''
as $$
  select t.day_of_week, t.period_no, t.section_id, c.name || ' ' || s.section_name, t.subject_id, sub.name, t.teacher_id, p.full_name, false, t.room_no
  from public.students st
  join public.timetables t on t.section_id = st.section_id
  join public.sections s on s.id = t.section_id
  join public.classes c on c.id = t.class_id
  join public.subjects sub on sub.id = t.subject_id
  join public.profiles p on p.id = t.teacher_id
  where st.id = target_student and app.is_family_of(target_student)
  order by t.day_of_week, t.period_no
$$;

-- Results ------------------------------------------------------------------

-- The body of exam_results without the check of who asks, so that a parent's result is worked out in the same way.
create function app.exam_sheet(target_exam uuid, target_section uuid) returns jsonb
language sql stable security definer set search_path = ''
as $$
  with place as (
    select sec.id as section_id, sec.class_id, e.pass_percent, y.start_date,
      least(y.end_date, coalesce((e.published_at at time zone 'Asia/Kolkata')::date, app.school_today())) as last_day
    from public.sections sec
    join public.exams e on e.id = target_exam
    join public.academic_years y on y.id = e.academic_year_id
    where sec.id = target_section
  ), papers as (
    select p.subject_id, p.max_marks, p.paper_date, p.start_time, sub.name, sub.type
    from public.exam_papers p join public.subjects sub on sub.id = p.subject_id join place on place.class_id = sub.class_id
    where p.exam_id = target_exam
  ), scores as (
    select e.student_id, e.section_id,
      coalesce(sum(m.marks_obtained), 0) as total,
      coalesce(sum(p.max_marks) filter (where m.status <> 'Exempt'), 0) as maximum,
      count(*) filter (where m.status is null)::integer as missing,
      coalesce(bool_and(m.status = 'Marked' and m.marks_obtained * 100 >= place.pass_percent * p.max_marks) filter (where m.status <> 'Exempt'), false) as passed,
      coalesce(jsonb_object_agg(p.subject_id, jsonb_build_object('status', m.status, 'marks', m.marks_obtained)) filter (where m.status is not null), '{}') as marks
    from place cross join lateral app.exam_entrants(target_exam, place.class_id) e
    cross join papers p
    left join public.exam_marks m on m.exam_id = target_exam and m.subject_id = p.subject_id and m.student_id = e.student_id
    group by e.student_id, e.section_id
  ), ranked as (
    select s.*, count(*) over ()::integer as class_size,
      case when s.missing = 0 and s.passed then rank() over (partition by s.missing = 0 and s.passed order by s.total / nullif(s.maximum, 0) desc) end as rank
    from scores s
  )
  select jsonb_build_object(
    'papers', (
      select coalesce(jsonb_agg(jsonb_build_object('subject_id', p.subject_id, 'name', p.name, 'type', p.type, 'max_marks', p.max_marks)
        order by p.paper_date nulls last, p.start_time nulls last, p.name, p.type), '[]') from papers p
    ),
    'students', (
      select coalesce(jsonb_agg(jsonb_build_object(
        'id', s.id, 'full_name', s.full_name, 'admission_no', s.admission_no, 'roll_no', s.roll_no, 'dob', s.dob, 'guardian_name', s.guardian_name,
        'marks', r.marks, 'total', r.total, 'maximum', r.maximum, 'missing', r.missing, 'passed', r.passed, 'rank', r.rank, 'class_size', r.class_size,
        'came', a.came, 'days', a.days
      ) order by s.roll_no nulls last, s.full_name, s.id), '[]')
      from ranked r join public.students s on s.id = r.student_id
      cross join lateral (
        select count(*) filter (where t.status in ('Present', 'Late'))::integer as came, count(*)::integer as days
        from public.attendance t where t.student_id = s.id and t.date between place.start_date and place.last_day
      ) a
      where r.section_id = place.section_id
    )
  )
  from place
$$;

create or replace function public.exam_results(target_exam uuid, target_section uuid) returns jsonb
language sql stable security definer set search_path = ''
as $$
  select app.exam_sheet(target_exam, target_section)
  from public.sections sec
  where sec.id = target_section and (
    app.has_role('super_admin') or (app.has_role('accountant') and app.results_published(target_exam)) or app.teaches(sec.class_id, sec.id)
  )
$$;

-- One child's published result, with nothing about the others except the size of the class.
create function public.child_result(target_exam uuid, target_student uuid) returns jsonb
language sql stable security definer set search_path = ''
as $$
  select jsonb_build_object('section', c.name || ' ' || sec.section_name, 'papers', sheet -> 'papers',
    'student', case when e.show_rank then line else line || '{"rank": null}' end)
  from public.exams e
  join lateral (
    select sub.class_id from public.exam_marks m join public.subjects sub on sub.id = m.subject_id
    where m.exam_id = e.id and m.student_id = target_student limit 1
  ) sat on true
  join lateral app.exam_entrants(e.id, sat.class_id) entrant on entrant.student_id = target_student
  join public.sections sec on sec.id = entrant.section_id
  join public.classes c on c.id = sec.class_id
  cross join lateral app.exam_sheet(e.id, sec.id) sheet
  cross join lateral jsonb_array_elements(sheet -> 'students') line
  where e.id = target_exam and e.results_published and app.is_family_of(target_student) and line ->> 'id' = target_student::text
$$;

revoke execute on function app.exam_sheet(uuid, uuid), public.parent_accounts(uuid), public.find_parent(text), public.add_parent(uuid, uuid, text, text, text),
  public.expect_new_password(uuid), public.remove_parent(uuid, uuid), public.family_timetable(uuid), public.child_result(uuid, uuid) from public, anon, authenticated;
grant execute on function public.parent_accounts(uuid), public.find_parent(text), public.add_parent(uuid, uuid, text, text, text),
  public.expect_new_password(uuid), public.remove_parent(uuid, uuid), public.family_timetable(uuid), public.child_result(uuid, uuid) to authenticated;
