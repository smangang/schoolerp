-- Accounts, roles and the helpers that every row-level security policy uses.

-- Nothing in the public schema is reachable through the API unless a migration
-- grants it. Row-level security then decides which rows.
alter default privileges in schema public revoke all on tables from anon, authenticated, service_role;
alter default privileges in schema public revoke all on sequences from anon, authenticated, service_role;
alter default privileges in schema public revoke execute on functions from anon, authenticated, service_role;
alter default privileges revoke execute on functions from public;
alter default privileges in schema public grant all on tables to service_role;
alter default privileges in schema public grant all on sequences to service_role;
alter default privileges in schema public grant execute on functions to service_role;

create schema app;
comment on schema app is 'Security helpers. Not exposed through the API.';
grant usage on schema app to anon, authenticated, service_role;

create type public.app_role as enum ('super_admin', 'accountant', 'teacher', 'parent', 'student');

create table public.profiles (
  id uuid primary key references auth.users (id) on delete cascade,
  full_name text not null check (length(trim(full_name)) between 1 and 200),
  phone text check (length(phone) <= 20),
  role public.app_role not null,
  avatar_path text,
  is_active boolean not null default true,
  created_at timestamptz not null default now()
);
create index profiles_role_idx on public.profiles (role);

-- A deactivated or missing profile has no role, so every policy below refuses it.
create function app.current_role() returns public.app_role
language sql stable security definer set search_path = ''
as $$ select role from public.profiles where id = auth.uid() and is_active $$;

create function app.has_role(variadic roles public.app_role[]) returns boolean
language sql stable security definer set search_path = ''
as $$ select coalesce(app.current_role() = any (roles), false) $$;

create function app.is_member() returns boolean
language sql stable security definer set search_path = ''
as $$ select app.current_role() is not null $$;

-- People may edit their own contact details, never their own role.
create function app.guard_profile_privileges() returns trigger
language plpgsql set search_path = ''
as $$
begin
  if (new.id, new.role, new.is_active) is distinct from (old.id, old.role, old.is_active)
     and auth.uid() is not null then
    if not app.has_role('super_admin') then
      raise exception 'Only a super admin can change roles or access' using errcode = '42501';
    end if;
    -- Keeps at least one super admin able to sign in.
    if old.id = auth.uid() then
      raise exception 'You cannot change your own role or access' using errcode = '42501';
    end if;
  end if;
  return new;
end $$;

create trigger profiles_guard_privileges before update on public.profiles
for each row execute function app.guard_profile_privileges();

alter table public.profiles enable row level security;
grant select, insert, update on public.profiles to authenticated;

create policy "own profile" on public.profiles for select to authenticated
  using (id = (select auth.uid()));
create policy "office reads all profiles" on public.profiles for select to authenticated
  using ((select app.has_role('super_admin', 'accountant')));
create policy "teachers read staff profiles" on public.profiles for select to authenticated
  using ((select app.has_role('teacher')) and role in ('super_admin', 'accountant', 'teacher'));
create policy "edit own contact details" on public.profiles for update to authenticated
  using (id = (select auth.uid()) and (select app.is_member()))
  with check (id = (select auth.uid()));
create policy "super admin adds profiles" on public.profiles for insert to authenticated
  with check ((select app.has_role('super_admin')));
create policy "super admin edits profiles" on public.profiles for update to authenticated
  using ((select app.has_role('super_admin'))) with check ((select app.has_role('super_admin')));

-- First run: the portal offers account creation only until a super admin exists.
create function public.needs_setup() returns boolean
language sql stable security definer set search_path = ''
as $$ select not exists (select 1 from public.profiles where role = 'super_admin') $$;
grant execute on function public.needs_setup() to anon, authenticated;

create function public.create_first_super_admin(user_id uuid, name text) returns void
language plpgsql security definer set search_path = ''
as $$
begin
  perform pg_advisory_xact_lock(hashtext('create_first_super_admin'));
  if not public.needs_setup() then
    raise exception 'This school already has a super admin' using errcode = '42501';
  end if;
  insert into public.profiles (id, full_name, role) values (user_id, name, 'super_admin');
end $$;
-- Default privileges leave this callable by service_role only.
