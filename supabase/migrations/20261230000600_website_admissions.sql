-- Public website details, event dates and the full online admission form.

alter table public.system_settings
  add column contact_address text check (length(contact_address) <= 500),
  add column contact_phone text check (length(contact_phone) <= 60),
  add column contact_email text check (length(contact_email) <= 254),
  add column principal_name text check (length(principal_name) <= 200),
  add column principal_message text check (length(principal_message) <= 5000),
  add column principal_photo_path text,
  add column admissions_open boolean not null default true;

grant select (
  contact_address, contact_phone, contact_email, principal_name, principal_message, principal_photo_path, admissions_open
), update (
  contact_address, contact_phone, contact_email, principal_name, principal_message, principal_photo_path, admissions_open
) on public.system_settings to authenticated;

-- What the public website shows. Nothing about the gateway beyond gateway_state().
create function public.site_info()
returns table (
  school_name text, contact_address text, contact_phone text, contact_email text,
  principal_name text, principal_message text, principal_photo_path text, admissions_open boolean
)
language sql stable security definer set search_path = ''
as $$
  select s.school_name, s.contact_address, s.contact_phone, s.contact_email,
         s.principal_name, s.principal_message, s.principal_photo_path, s.admissions_open
  from public.system_settings s
$$;
grant execute on function public.site_info() to anon, authenticated;

alter table public.cms_content
  add column event_date date,
  add column created_at timestamptz not null default now(),
  add constraint cms_title_length check (length(trim(title)) between 1 and 200),
  add constraint cms_body_length check (length(body) <= 20000);
-- Published content always has the date it is sorted by.
alter table public.cms_content
  add constraint cms_public_has_date check (not is_public or published_at is not null),
  add constraint cms_event_has_date check (type <> 'Event' or event_date is not null);

create sequence public.admission_ref_seq;
alter table public.admissions
  add column reference_no text not null unique default 'A' || lpad(nextval('public.admission_ref_seq')::text, 5, '0'),
  add column dob date,
  add column gender public.gender,
  add column previous_school text check (length(previous_school) <= 200),
  add column address text check (length(address) <= 500),
  add column office_note text check (length(office_note) <= 2000);
create index admissions_created_idx on public.admissions (created_at desc);

-- The portal's own form now saves every inquiry, so that its limits on size and
-- number cannot be skipped by writing to the API directly.
drop policy "anyone sends an inquiry" on public.admissions;
revoke insert on public.admissions from anon, authenticated;
revoke insert (applicant_name, applying_class_id, parent_name, phone, email) on public.admissions from anon, authenticated;

-- The office moves an application along but does not rewrite what the family sent.
revoke update on public.admissions from authenticated;
grant update (status, office_note) on public.admissions to authenticated;

-- The classes a K-12 school starts with. Skipped if the school has added its own.
insert into public.classes (name, sort_order)
select 'Class ' || n, n from generate_series(1, 12) n
where not exists (select 1 from public.classes);
