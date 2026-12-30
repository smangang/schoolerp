-- Admissions, fees, website content, certificates and the outbound queue.

create type public.admission_status as enum ('Inquiry', 'Applied', 'Test_Scheduled', 'Approved', 'Rejected');
create type public.fee_frequency as enum ('Monthly', 'Quarterly', 'Annual');
create type public.invoice_status as enum ('Paid', 'Partial', 'Unpaid', 'Overdue');
create type public.payment_mode as enum ('Cash', 'UPI_Counter', 'Razorpay', 'BankTransfer');
create type public.cms_type as enum ('Notice', 'Event', 'Gallery', 'Banner');
create type public.certificate_type as enum ('TC', 'Bonafide', 'Character', 'AdmitCard');
create type public.outbound_channel as enum ('WhatsApp', 'Email', 'Backup');
create type public.outbound_status as enum ('Queued', 'Sent', 'Failed');

create table public.admissions (
  id uuid primary key default gen_random_uuid(),
  applicant_name text not null check (length(trim(applicant_name)) between 1 and 200),
  applying_class_id uuid references public.classes (id) on delete set null,
  parent_name text not null check (length(trim(parent_name)) between 1 and 200),
  phone text not null check (phone ~ '^[0-9+() -]{6,20}$'),
  email text check (length(email) <= 254),
  documents_json jsonb not null default '[]' check (jsonb_typeof(documents_json) = 'array'),
  status public.admission_status not null default 'Inquiry',
  created_at timestamptz not null default now()
);
create index admissions_status_idx on public.admissions (status, created_at desc);

create table public.fee_structures (
  id uuid primary key default gen_random_uuid(),
  academic_year_id uuid not null references public.academic_years (id) on delete restrict,
  class_id uuid not null references public.classes (id) on delete restrict,
  fee_head text not null,
  amount numeric(12, 2) not null check (amount >= 0),
  frequency public.fee_frequency not null,
  due_day smallint not null check (due_day between 1 and 28),
  unique (academic_year_id, class_id, fee_head)
);

create table public.fee_invoices (
  id uuid primary key default gen_random_uuid(),
  student_id uuid not null references public.students (id) on delete restrict,
  fee_structure_id uuid not null references public.fee_structures (id) on delete restrict,
  month_year text not null check (month_year ~ '^\d{4}-(0[1-9]|1[0-2])$'),
  amount_due numeric(12, 2) not null check (amount_due >= 0),
  late_fee numeric(12, 2) not null default 0 check (late_fee >= 0),
  discount numeric(12, 2) not null default 0 check (discount >= 0),
  status public.invoice_status not null default 'Unpaid',
  check (discount <= amount_due + late_fee),
  unique (student_id, fee_structure_id, month_year)
);
create index fee_invoices_status_idx on public.fee_invoices (status);

create sequence public.receipt_no_seq;
create table public.transactions (
  id uuid primary key default gen_random_uuid(),
  invoice_id uuid not null references public.fee_invoices (id) on delete restrict,
  amount_paid numeric(12, 2) not null check (amount_paid > 0),
  payment_mode public.payment_mode not null,
  -- Unique, so a repeated gateway webhook cannot record a payment twice.
  gateway_txn_id text unique,
  receipt_no text not null unique default 'R' || lpad(nextval('public.receipt_no_seq')::text, 7, '0'),
  collected_by uuid references public.profiles (id) on delete restrict default auth.uid(),
  paid_at timestamptz not null default now()
);
create index transactions_invoice_idx on public.transactions (invoice_id);
create index transactions_paid_at_idx on public.transactions (paid_at);

create table public.cms_content (
  id uuid primary key default gen_random_uuid(),
  type public.cms_type not null,
  title text not null,
  slug text not null unique check (slug ~ '^[a-z0-9]+(-[a-z0-9]+)*$'),
  body text,
  media_paths text[] not null default '{}',
  is_public boolean not null default false,
  published_at timestamptz
);
create index cms_content_public_idx on public.cms_content (type, published_at desc) where is_public;

create table public.certificates (
  id uuid primary key default gen_random_uuid(),
  student_id uuid not null references public.students (id) on delete restrict,
  type public.certificate_type not null,
  serial_no text not null unique,
  issued_date date not null default current_date,
  file_path text
);
create index certificates_student_idx on public.certificates (student_id);

create table public.outbound_queue (
  id uuid primary key default gen_random_uuid(),
  channel public.outbound_channel not null,
  recipient text not null,
  payload_json jsonb not null default '{}',
  status public.outbound_status not null default 'Queued',
  retry_count smallint not null default 0 check (retry_count >= 0),
  created_at timestamptz not null default now()
);
create index outbound_queue_pending_idx on public.outbound_queue (created_at) where status = 'Queued';

alter table public.admissions enable row level security;
alter table public.fee_structures enable row level security;
alter table public.fee_invoices enable row level security;
alter table public.transactions enable row level security;
alter table public.cms_content enable row level security;
alter table public.certificates enable row level security;
alter table public.outbound_queue enable row level security;

-- Visitors may send an inquiry but cannot read any, set its status or attach files.
grant insert (applicant_name, applying_class_id, parent_name, phone, email) on public.admissions to anon, authenticated;
grant select, update, delete on public.admissions to authenticated;
create policy "anyone sends an inquiry" on public.admissions for insert to anon, authenticated
  with check (status = 'Inquiry');
create policy "office reads admissions" on public.admissions for select to authenticated
  using ((select app.has_role('super_admin', 'accountant')));
create policy "office processes admissions" on public.admissions for update to authenticated
  using ((select app.has_role('super_admin', 'accountant'))) with check ((select app.has_role('super_admin', 'accountant')));
create policy "super admin deletes admissions" on public.admissions for delete to authenticated
  using ((select app.has_role('super_admin')));

grant select, insert, update, delete on public.fee_structures, public.fee_invoices to authenticated;
create policy "members read fee structures" on public.fee_structures for select to authenticated
  using ((select app.is_member()));
create policy "super admin manages fee structures" on public.fee_structures for all to authenticated
  using ((select app.has_role('super_admin'))) with check ((select app.has_role('super_admin')));
create policy "office manages invoices" on public.fee_invoices for all to authenticated
  using ((select app.has_role('super_admin', 'accountant'))) with check ((select app.has_role('super_admin', 'accountant')));
create policy "family reads invoices" on public.fee_invoices for select to authenticated
  using (app.is_family_of(student_id));

-- Payments are append-only: nobody can edit or delete one through the portal.
grant select, insert on public.transactions to authenticated;
grant usage on sequence public.receipt_no_seq to authenticated;
create policy "office reads payments" on public.transactions for select to authenticated
  using ((select app.has_role('super_admin', 'accountant')));
create policy "office records counter payments" on public.transactions for insert to authenticated
  with check (
    (select app.has_role('super_admin', 'accountant'))
    and collected_by = (select auth.uid()) and payment_mode <> 'Razorpay'
  );
create policy "family reads payments" on public.transactions for select to authenticated
  using (exists (select 1 from public.fee_invoices i where i.id = invoice_id and app.is_family_of(i.student_id)));

grant select on public.cms_content to anon;
grant select, insert, update, delete on public.cms_content to authenticated;
create policy "anyone reads published content" on public.cms_content for select to anon, authenticated
  using (is_public and published_at <= now());
create policy "super admin manages content" on public.cms_content for all to authenticated
  using ((select app.has_role('super_admin'))) with check ((select app.has_role('super_admin')));

grant select, insert, update, delete on public.certificates to authenticated;
create policy "office manages certificates" on public.certificates for all to authenticated
  using ((select app.has_role('super_admin', 'accountant'))) with check ((select app.has_role('super_admin', 'accountant')));
create policy "family reads certificates" on public.certificates for select to authenticated
  using (app.is_family_of(student_id));

-- Written by the server only.
grant select on public.outbound_queue to authenticated;
create policy "super admin reads queue" on public.outbound_queue for select to authenticated
  using ((select app.has_role('super_admin')));
