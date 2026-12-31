-- Certificates with their own numbers, and what the school prints at the top of its papers.

alter table public.system_settings add column affiliation text check (length(affiliation) <= 200);
grant select (affiliation), update (affiliation) on public.system_settings to authenticated;

drop function public.site_info();
create function public.site_info()
returns table (
  school_name text, contact_address text, contact_phone text, contact_email text,
  principal_name text, principal_message text, principal_photo_path text, admissions_open boolean,
  school_logo_path text, affiliation text
)
language sql stable security definer set search_path = ''
as $$
  select s.school_name, s.contact_address, s.contact_phone, s.contact_email,
         s.principal_name, s.principal_message, s.principal_photo_path, s.admissions_open,
         s.school_logo_path, s.affiliation
  from public.system_settings s
$$;
grant execute on function public.site_info() to anon, authenticated;

alter table public.certificates
  -- The PDF is made from the details each time it is opened.
  drop column file_path,
  -- As printed. Later changes to the student do not change a certificate already given.
  add column details jsonb not null check (jsonb_typeof(details) = 'object'),
  add column year smallint not null,
  add column number integer not null check (number > 0),
  add column issued_by uuid references public.profiles (id) on delete restrict default auth.uid(),
  add column created_at timestamptz not null default now(),
  -- What a transfer certificate changed, to put back if it is cancelled.
  add column previous_status public.student_status,
  add column cancelled_at timestamptz,
  add column cancelled_by uuid references public.profiles (id) on delete restrict,
  add column cancel_reason text check (length(trim(cancel_reason)) between 1 and 200),
  add constraint certificates_cancel_reason check ((cancelled_at is null) = (cancel_reason is null)),
  add constraint certificates_number unique (type, year, number);
create unique index certificates_one_tc_idx on public.certificates (student_id) where type = 'TC' and cancelled_at is null;
create index certificates_created_idx on public.certificates (created_at desc);

-- Written by the functions below only, so numbers have no gaps and nothing disappears.
drop policy "office manages certificates" on public.certificates;
create policy "office reads certificates" on public.certificates for select to authenticated
  using ((select app.has_role('super_admin', 'accountant')));
revoke insert, update, delete on public.certificates from authenticated;

-- new_id is chosen by the browser, so sending the form twice makes one certificate.
create function public.issue_certificate(new_id uuid, target_student uuid, kind public.certificate_type, printed jsonb) returns uuid
language plpgsql security definer set search_path = ''
as $$
declare current_status public.student_status; this_year smallint := extract(year from app.school_today()); next integer; prefix text;
begin
  perform app.require_office();
  prefix := case kind when 'TC' then 'TC' when 'Bonafide' then 'BC' when 'Character' then 'CC' end;
  if prefix is null then raise exception 'Not made here' using errcode = '42501'; end if;
  perform pg_advisory_xact_lock(hashtext('issue_certificate'));
  if exists (select 1 from public.certificates c where c.id = new_id and c.student_id = target_student and c.type = kind and c.issued_by = auth.uid()) then
    return new_id;
  end if;
  select s.status into current_status from public.students s where s.id = target_student for update;
  if not found then raise exception 'No such student' using errcode = 'P0002'; end if;
  if (kind = 'Bonafide' and current_status <> 'Active') or (kind = 'TC' and current_status = 'TC_Issued') then
    raise exception 'Not for a student who has left' using errcode = 'P0001';
  end if;
  select coalesce(max(c.number), 0) + 1 into next from public.certificates c where c.type = kind and c.year = this_year;
  insert into public.certificates (id, student_id, type, serial_no, year, number, issued_date, details, previous_status)
    values (new_id, target_student, kind, prefix || '/' || this_year || '/' || lpad(next::text, greatest(3, length(next::text)), '0'),
      this_year, next, app.school_today(), printed, case when kind = 'TC' then current_status end);
  if kind = 'TC' then update public.students set status = 'TC_Issued' where id = target_student; end if;
  return new_id;
end $$;

create function public.cancel_certificate(target uuid, reason text) returns void
language plpgsql security definer set search_path = ''
as $$
declare cert public.certificates;
begin
  perform app.require_super_admin();
  if coalesce(trim(reason), '') = '' then raise exception 'A reason is needed' using errcode = '23514'; end if;
  update public.certificates set cancelled_at = now(), cancelled_by = auth.uid(), cancel_reason = trim(reason)
    where id = target and cancelled_at is null returning * into cert;
  if cert.id is null then raise exception 'No such certificate, or already cancelled' using errcode = 'P0002'; end if;
  if cert.type = 'TC' then
    -- Someone else may have been given the roll number since.
    update public.students s set status = cert.previous_status,
      roll_no = case when exists (
        select 1 from public.students o where o.id <> s.id and o.status = 'Active' and o.section_id = s.section_id and o.roll_no = s.roll_no
      ) then null else s.roll_no end
    where s.id = cert.student_id and s.status = 'TC_Issued';
  end if;
end $$;

revoke execute on function public.issue_certificate(uuid, uuid, public.certificate_type, jsonb), public.cancel_certificate(uuid, text) from public, anon;
grant execute on function public.issue_certificate(uuid, uuid, public.certificate_type, jsonb), public.cancel_certificate(uuid, text) to authenticated;
