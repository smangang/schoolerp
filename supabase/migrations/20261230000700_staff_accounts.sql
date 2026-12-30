-- Staff sign-ins: temporary passwords, and a staff list that includes sign-in emails.

alter table public.profiles add column must_change_password boolean not null default false;

-- As before, and nobody can clear their own "must change password" mark either.
-- The portal's server clears it, without a user id, after the password has changed.
create or replace function app.guard_profile_privileges() returns trigger
language plpgsql set search_path = ''
as $$
begin
  if (new.id, new.role, new.is_active, new.must_change_password)
       is distinct from (old.id, old.role, old.is_active, old.must_change_password)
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

-- Emails are kept in the auth schema, which the API does not expose.
create function public.staff_accounts()
returns table (
  id uuid, full_name text, email text, phone text, role public.app_role,
  is_active boolean, must_change_password boolean, last_sign_in_at timestamptz
)
language sql stable security definer set search_path = ''
as $$
  select p.id, p.full_name, u.email::text, p.phone, p.role, p.is_active, p.must_change_password, u.last_sign_in_at
  from public.profiles p join auth.users u on u.id = p.id
  where app.has_role('super_admin') and p.role in ('super_admin', 'accountant', 'teacher')
  order by p.is_active desc, p.full_name
$$;
grant execute on function public.staff_accounts() to authenticated;

-- Signs an account out on every device. Callable by the portal's server only.
create function public.end_sessions(user_id uuid) returns void
language sql security definer set search_path = ''
as $$ delete from auth.sessions s where s.user_id = end_sessions.user_id $$;

-- The auth server does not say why it refused a changed email. Callable by the portal's server only.
create function public.email_in_use(address text, except_user uuid) returns boolean
language sql stable security definer set search_path = ''
as $$ select exists (select 1 from auth.users u where lower(u.email) = lower(address) and u.id <> except_user) $$;
