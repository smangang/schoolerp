-- Accounts for students, who sign in with their admission number. students.profile_id says whose account it is.

-- As before, for students as well as parents.
create or replace function app.guard_profile_privileges() returns trigger
language plpgsql set search_path = ''
as $$
begin
  if (new.id, new.role, new.is_active, new.must_change_password)
       is distinct from (old.id, old.role, old.is_active, old.must_change_password)
     and auth.uid() is not null then
    if not app.has_role('super_admin') and not (
      app.has_role('accountant') and old.role in ('parent', 'student') and new.must_change_password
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

create or replace function public.expect_new_password(account uuid) returns void
language plpgsql security definer set search_path = ''
as $$
begin
  perform app.require_office();
  update public.profiles p set must_change_password = true where p.id = account and p.role in ('parent', 'student');
  if not found then raise exception 'No such parent or student' using errcode = 'no_data_found'; end if;
end $$;

-- One student, or everyone studying in a section. Without an account the last two columns are empty.
create function public.student_accounts(target_section uuid default null, target_student uuid default null)
returns table (id uuid, full_name text, admission_no text, account uuid, last_sign_in_at timestamptz)
language sql stable security definer set search_path = ''
as $$
  select s.id, s.full_name, s.admission_no, p.id, u.last_sign_in_at
  from public.students s
  left join public.profiles p on p.id = s.profile_id and p.role = 'student'
  left join auth.users u on u.id = p.id
  where app.has_role('super_admin', 'accountant') and (s.id = target_student or (s.section_id = target_section and s.status = 'Active'))
  order by s.roll_no nulls last, s.full_name, s.id
$$;

-- Makes the profile for a sign-in the portal's server has just created.
create function public.add_student_account(account uuid, target_student uuid) returns void
language plpgsql security definer set search_path = ''
as $$
begin
  perform app.require_office();
  insert into public.profiles (id, full_name, role, must_change_password)
    select account, s.full_name, 'student', true from public.students s where s.id = target_student;
  update public.students s set profile_id = account where s.id = target_student and s.profile_id is null and s.status = 'Active';
  if not found then raise exception 'No such student, or there is an account already' using errcode = 'no_data_found'; end if;
end $$;

-- Closes the account and returns its id, so that the portal's server can delete the sign-in.
create function public.remove_student_account(target_student uuid) returns uuid
language plpgsql security definer set search_path = ''
as $$
declare old_account uuid;
begin
  perform app.require_office();
  select p.id into old_account from public.students s join public.profiles p on p.id = s.profile_id and p.role = 'student' where s.id = target_student;
  if old_account is null then raise exception 'No such account' using errcode = 'no_data_found'; end if;
  update public.students s set profile_id = null where s.id = target_student;
  return old_account;
end $$;

-- A corrected name reaches the account too.
create function app.copy_student_name() returns trigger
language plpgsql security definer set search_path = ''
as $$
begin
  update public.profiles p set full_name = new.full_name where p.id = new.profile_id and p.role = 'student';
  return null;
end $$;
create trigger students_copy_name after update of full_name on public.students
  for each row when (new.profile_id is not null and new.full_name is distinct from old.full_name) execute function app.copy_student_name();

revoke execute on function app.copy_student_name(), public.student_accounts(uuid, uuid), public.add_student_account(uuid, uuid), public.remove_student_account(uuid) from public, anon;
grant execute on function public.student_accounts(uuid, uuid), public.add_student_account(uuid, uuid), public.remove_student_account(uuid) to authenticated;
