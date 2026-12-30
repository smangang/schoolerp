-- One row of school-wide settings, including the internet gateway.

create type public.tunnel_mode as enum ('QUICK_TUNNEL', 'NAMED_TUNNEL');
create type public.tunnel_status as enum ('ONLINE', 'OFFLINE', 'PAUSED_BY_ADMIN', 'STARTING');

create table public.system_settings (
  id uuid primary key default gen_random_uuid(),
  singleton boolean not null default true unique check (singleton),
  school_name text not null default 'My School' check (length(trim(school_name)) between 1 and 200),
  school_logo_path text,
  online_access_enabled boolean not null default false,
  tunnel_mode public.tunnel_mode not null default 'QUICK_TUNNEL',
  custom_domain text check (
    length(custom_domain) <= 253
    and custom_domain ~ '^([a-z0-9]([a-z0-9-]{0,61}[a-z0-9])?\.)+[a-z][a-z0-9-]{0,61}[a-z0-9]$'
  ),
  -- Encrypted by the portal before it is saved. The check refuses a plain token.
  cloudflare_tunnel_token text check (cloudflare_tunnel_token like 'v1:%'),
  has_tunnel_token boolean not null generated always as (cloudflare_tunnel_token is not null) stored,
  active_public_url text,
  tunnel_status public.tunnel_status not null default 'PAUSED_BY_ADMIN',
  tunnel_error text,
  last_cloud_backup_at timestamptz,
  updated_by uuid references public.profiles (id) on delete set null,
  updated_at timestamptz not null default now(),
  constraint named_tunnel_is_complete check (
    tunnel_mode <> 'NAMED_TUNNEL' or (custom_domain is not null and cloudflare_tunnel_token is not null)
  )
);
insert into public.system_settings default values;

-- Security definer because the tunnel controller's role cannot see the auth schema.
create function app.track_settings_change() returns trigger
language plpgsql security definer set search_path = ''
as $$
declare
  tunnel_changed boolean :=
    (new.tunnel_mode, new.custom_domain, new.cloudflare_tunnel_token)
      is distinct from (old.tunnel_mode, old.custom_domain, old.cloudflare_tunnel_token);
begin
  -- The tunnel controller has no user id, so its reports are not credited to anyone.
  if auth.uid() is not null then
    new.updated_by := auth.uid();
    new.updated_at := now();
  end if;

  if tunnel_changed then
    new.active_public_url := null;
    new.tunnel_error := null;
  end if;
  if not new.online_access_enabled then
    new.tunnel_status := 'PAUSED_BY_ADMIN';
    new.tunnel_error := null;
  elsif tunnel_changed or not old.online_access_enabled then
    new.tunnel_status := 'STARTING';
    new.tunnel_error := null;
  end if;
  return new;
end $$;

create trigger system_settings_track_change before update on public.system_settings
for each row execute function app.track_settings_change();

alter table public.system_settings enable row level security;

-- Column grants: the token can be replaced from the portal but never read back,
-- not even by a super admin. Status columns belong to the tunnel controller.
grant select (
  id, school_name, school_logo_path, online_access_enabled, tunnel_mode, custom_domain, has_tunnel_token,
  active_public_url, tunnel_status, tunnel_error, last_cloud_backup_at, updated_by, updated_at
) on public.system_settings to authenticated;
grant update (
  school_name, school_logo_path, online_access_enabled, tunnel_mode, custom_domain, cloudflare_tunnel_token
) on public.system_settings to authenticated;

create policy "super admin reads settings" on public.system_settings for select to authenticated
  using ((select app.has_role('super_admin')));
create policy "super admin changes settings" on public.system_settings for update to authenticated
  using ((select app.has_role('super_admin'))) with check ((select app.has_role('super_admin')));

-- What anyone may know: the school's name and whether the portal is open.
create function public.gateway_state()
returns table (school_name text, online_access_enabled boolean)
language sql stable security definer set search_path = ''
as $$ select s.school_name, s.online_access_enabled from public.system_settings s $$;
grant execute on function public.gateway_state() to anon, authenticated;

-- The tunnel controller signs in as this role and can touch nothing else.
create role tunnel_controller nologin noinherit;
grant tunnel_controller to authenticator;
grant usage on schema public to tunnel_controller;
grant select (
  online_access_enabled, tunnel_mode, custom_domain, cloudflare_tunnel_token,
  active_public_url, tunnel_status, tunnel_error
) on public.system_settings to tunnel_controller;
grant update (active_public_url, tunnel_status, tunnel_error) on public.system_settings to tunnel_controller;
create policy "tunnel controller reads settings" on public.system_settings for select to tunnel_controller
  using (true);
create policy "tunnel controller reports status" on public.system_settings for update to tunnel_controller
  using (true) with check (true);
