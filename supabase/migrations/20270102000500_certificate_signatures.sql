-- Signatures as pictures on certificates, and a switch for each kind. The designs get a typeface for the name and a place and size for the logo.

-- Certificates already given keep the look they were given with. Those without a design of their own had the one that came with the portal.
update public.certificates set design = coalesce(design, '{}') || '{"nameFont": "plain"}' where true;

-- Not in school-assets, which everyone can read.
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types) values ('signatures', 'signatures', false, 2097152, '{image/png}') on conflict (id) do nothing;
create policy "office reads signatures" on storage.objects for select to authenticated
  using (bucket_id = 'signatures' and (select app.has_role('super_admin', 'accountant')));
create policy "super admin adds signatures" on storage.objects for insert to authenticated
  with check (bucket_id = 'signatures' and (select app.has_role('super_admin')));

-- One for each title under a signature line, such as principal.
create table public.signatures (
  title text primary key check (title = lower(trim(title)) and length(title) between 1 and 40),
  -- Whose it is. Printed with it.
  name text check (length(trim(name)) between 1 and 120),
  path text not null check (path ~ '^[0-9a-f-]{36}/[0-9a-f-]{36}\.png$'),
  updated_at timestamptz not null default now(),
  updated_by uuid references public.profiles (id) on delete set null default auth.uid()
);
create index signatures_by_idx on public.signatures (updated_by);
alter table public.signatures enable row level security;
revoke all on public.signatures from anon, authenticated;
grant select, insert, update, delete on public.signatures to authenticated;
create policy "office reads" on public.signatures for select to authenticated using ((select app.has_role('super_admin', 'accountant')));
create policy "super admin writes" on public.signatures for all to authenticated
  using ((select app.has_role('super_admin'))) with check ((select app.has_role('super_admin')));

-- The kinds that get the signatures. No row means no.
create table public.signed_kinds (
  type public.certificate_type primary key,
  changed_at timestamptz not null default now(),
  changed_by uuid references public.profiles (id) on delete set null default auth.uid()
);
create index signed_kinds_by_idx on public.signed_kinds (changed_by);
alter table public.signed_kinds enable row level security;
revoke all on public.signed_kinds from anon, authenticated;
grant select, insert, delete on public.signed_kinds to authenticated;
create policy "office switches" on public.signed_kinds for all to authenticated
  using ((select app.has_role('super_admin', 'accountant'))) with check ((select app.has_role('super_admin', 'accountant')));

-- {"principal": {"path": ..., "name": ...}} as they were on the day, so that a new principal does not sign old certificates.
alter table public.certificates add column signatures jsonb check (jsonb_typeof(signatures) = 'object');

-- A picture stays while a certificate is printed with it.
create policy "super admin clears unused signatures" on storage.objects for delete to authenticated
  using (bucket_id = 'signatures' and (select app.has_role('super_admin'))
    and not exists (select 1 from public.certificates c where strpos(c.signatures::text, objects.name) > 0));

create function app.sign_certificate() returns trigger
language plpgsql security definer set search_path = ''
as $$
begin
  new.signatures := null;
  if exists (select 1 from public.signed_kinds k where k.type = new.type) then
    select jsonb_object_agg(s.title, jsonb_build_object('path', s.path, 'name', s.name)) into new.signatures from public.signatures s;
  end if;
  return new;
end $$;
create trigger certificates_sign before insert on public.certificates for each row execute function app.sign_certificate();
