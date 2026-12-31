-- Fees: what each class pays, bills for each student, and one numbered receipt for each payment.

-- What a class pays --------------------------------------------------------
alter table public.fee_structures
  -- Charged only to students who have a row in student_fees, such as the bus.
  add column optional boolean not null default false,
  add constraint fee_structures_head_length check (length(trim(fee_head)) between 1 and 60);
create unique index fee_structures_head_ci_idx on public.fee_structures (academic_year_id, class_id, lower(fee_head));

-- One student's own amount for a fee, instead of the amount for the class. 0 means they do not pay it.
create table public.student_fees (
  student_id uuid not null references public.students (id) on delete cascade,
  fee_structure_id uuid not null references public.fee_structures (id) on delete cascade,
  amount numeric(12, 2) not null check (amount >= 0),
  note text check (length(note) <= 200),
  primary key (student_id, fee_structure_id)
);
create index student_fees_structure_idx on public.student_fees (fee_structure_id);
alter table public.student_fees enable row level security;
grant select, insert, update, delete on public.student_fees to authenticated;
create policy "office reads" on public.student_fees for select to authenticated
  using ((select app.has_role('super_admin', 'accountant')));
create policy "super admin manages" on public.student_fees for all to authenticated
  using ((select app.has_role('super_admin'))) with check ((select app.has_role('super_admin')));

-- Bills --------------------------------------------------------------------
-- Paid or overdue follows from the balance and the due date, so it is not stored.
alter table public.fee_invoices
  drop column status,
  drop column late_fee,
  drop constraint fee_invoices_student_id_fee_structure_id_month_year_key,
  drop constraint fee_invoices_fee_structure_id_fkey,
  alter column fee_structure_id drop not null,
  alter column month_year drop not null,
  -- A copy, so a bill still reads the same after the fee is changed or removed.
  add column title text not null check (length(trim(title)) between 1 and 60),
  add column frequency public.fee_frequency,
  add column due_date date not null,
  -- Kept in step with the receipts by collect_fees and cancel_receipt.
  add column amount_paid numeric(12, 2) not null default 0 check (amount_paid >= 0),
  add column balance numeric(12, 2) not null generated always as (amount_due - discount - amount_paid) stored,
  add column note text check (length(note) <= 200),
  add column created_by uuid references public.profiles (id) on delete set null default auth.uid(),
  add column created_at timestamptz not null default now(),
  add constraint fee_invoices_fee_structure_id_fkey foreign key (fee_structure_id) references public.fee_structures (id) on delete set null,
  add constraint fee_invoices_not_overpaid check (discount + amount_paid <= amount_due);
drop type public.invoice_status;
-- By name, so a student who changes class is not billed twice for one month.
create unique index fee_invoices_once_idx on public.fee_invoices (student_id, lower(title), month_year) where month_year is not null;
create index fee_invoices_structure_idx on public.fee_invoices (fee_structure_id);

-- Receipts -----------------------------------------------------------------
-- One payment can cover several bills, so the payment details move to a receipt
-- and each row in transactions is one line of it.
create table public.receipts (
  -- Chosen by the browser, so sending the same payment twice makes one receipt.
  id uuid primary key,
  receipt_no integer not null unique check (receipt_no > 0),
  student_id uuid not null references public.students (id) on delete restrict,
  -- The class at the time.
  class_name text not null,
  total numeric(12, 2) not null check (total > 0),
  payment_mode public.payment_mode not null,
  reference text check (length(trim(reference)) between 1 and 60),
  collected_by uuid references public.profiles (id) on delete restrict default auth.uid(),
  paid_at timestamptz not null default now(),
  cancelled_at timestamptz,
  cancelled_by uuid references public.profiles (id) on delete restrict,
  cancel_reason text check (length(trim(cancel_reason)) between 1 and 200),
  check ((cancelled_at is null) = (cancel_reason is null))
);
create index receipts_student_idx on public.receipts (student_id);
create index receipts_paid_at_idx on public.receipts (paid_at);

drop policy "office records counter payments" on public.transactions;
alter table public.transactions
  drop column payment_mode,
  drop column gateway_txn_id,
  drop column receipt_no,
  drop column collected_by,
  drop column paid_at,
  add column receipt_id uuid not null references public.receipts (id) on delete restrict,
  add constraint transactions_one_line_per_bill unique (receipt_id, invoice_id);
drop sequence public.receipt_no_seq;

-- Money is only ever written by the functions below.
drop policy "office manages invoices" on public.fee_invoices;
create policy "office reads invoices" on public.fee_invoices for select to authenticated
  using ((select app.has_role('super_admin', 'accountant')));
revoke insert, update, delete on public.fee_invoices, public.transactions from authenticated;
alter table public.receipts enable row level security;
grant select on public.receipts to authenticated;
create policy "office reads receipts" on public.receipts for select to authenticated
  using ((select app.has_role('super_admin', 'accountant')));
create policy "family reads receipts" on public.receipts for select to authenticated
  using (app.is_family_of(student_id));

create function app.require_office() returns void language plpgsql stable set search_path = ''
as $$
begin
  if not app.has_role('super_admin', 'accountant') then
    raise exception 'Only the office can do this' using errcode = '42501';
  end if;
end $$;
create function app.require_super_admin() returns void language plpgsql stable set search_path = ''
as $$
begin
  if not app.has_role('super_admin') then
    raise exception 'Only a super admin can do this' using errcode = '42501';
  end if;
end $$;

-- The bills that a month of the current school year still needs. A quarter or a year is billed
-- once, dated to its first month, whichever of its months is asked for.
create function app.missing_bills(month date, target_student uuid)
returns table (student_id uuid, fee_structure_id uuid, title text, frequency public.fee_frequency, starts date, amount numeric, due_date date)
language sql stable security definer set search_path = ''
as $$
  with year as (
    select id, date_trunc('month', start_date)::date as first, end_date from public.academic_years where is_current
  ), wanted as (
    select id, first, m, ((extract(year from m) - extract(year from first)) * 12 + extract(month from m) - extract(month from first))::int as months_in
    from year, date_trunc('month', month::timestamp) as t(m) where m between first and end_date
  ), due as (
    select s.id as student, f.id as fee, trim(f.fee_head) as title, f.frequency, f.due_day, coalesce(own.amount, f.amount) as amount,
      (w.first + make_interval(months => case f.frequency when 'Monthly' then w.months_in when 'Quarterly' then w.months_in / 3 * 3 else 0 end))::date as starts
    from wanted w
    join public.fee_structures f on f.academic_year_id = w.id
    join public.students s on s.class_id = f.class_id and s.status = 'Active'
    left join public.student_fees own on own.student_id = s.id and own.fee_structure_id = f.id
    where (own.student_id is not null or not f.optional) and (target_student is null or s.id = target_student)
  )
  -- A bill made late is due today, not already overdue.
  select student, fee, title, frequency, starts, amount, greatest(starts + due_day - 1, app.school_today())
  from due d
  where amount > 0 and not exists (
    select 1 from public.fee_invoices i
    where i.student_id = d.student and lower(i.title) = lower(d.title) and i.month_year = to_char(d.starts, 'YYYY-MM')
  )
$$;

create function public.preview_bills(month date, target_student uuid)
returns table (title text, frequency public.fee_frequency, starts date, students bigint, total numeric)
language plpgsql stable security definer set search_path = ''
as $$
begin
  perform app.require_office();
  return query
    select min(b.title), b.frequency, b.starts, count(*), sum(b.amount) from app.missing_bills(month, target_student) b
    group by lower(b.title), b.frequency, b.starts order by b.frequency, 1;
end $$;

-- fees: [{"title": "Tuition", "frequency": "Monthly"}, ...] as listed by the preview.
create function public.make_bills(month date, target_student uuid, fees jsonb) returns integer
language plpgsql security definer set search_path = ''
as $$
declare made integer;
begin
  perform app.require_office();
  insert into public.fee_invoices (student_id, fee_structure_id, title, frequency, month_year, amount_due, due_date)
    select b.student_id, b.fee_structure_id, b.title, b.frequency, to_char(b.starts, 'YYYY-MM'), b.amount, b.due_date
    from app.missing_bills(month, target_student) b
    where exists (select 1 from jsonb_to_recordset(fees) as f(title text, frequency text) where lower(f.title) = lower(b.title) and f.frequency = b.frequency::text)
  on conflict do nothing;
  get diagnostics made = row_count;
  return made;
end $$;

-- A single charge outside the regular fees, such as dues from before the portal.
create function public.add_charge(target_student uuid, charge text, amount numeric, due date) returns void
language plpgsql security definer set search_path = ''
as $$
begin
  perform app.require_office();
  if not amount > 0 then raise exception 'The amount must be more than zero' using errcode = '23514'; end if;
  insert into public.fee_invoices (student_id, title, amount_due, due_date) values (target_student, trim(charge), amount, due);
end $$;

create function public.set_discount(bill uuid, amount numeric, reason text) returns void
language plpgsql security definer set search_path = ''
as $$
begin
  perform app.require_super_admin();
  update public.fee_invoices set discount = amount, note = nullif(trim(reason), '') where id = bill;
  if not found then raise exception 'No such bill' using errcode = 'P0002'; end if;
end $$;

-- A bill that any receipt mentions, even a cancelled one, stays.
create function public.remove_bill(bill uuid) returns void
language plpgsql security definer set search_path = ''
as $$
begin
  perform app.require_super_admin();
  delete from public.fee_invoices where id = bill;
  if not found then raise exception 'No such bill' using errcode = 'P0002'; end if;
end $$;

-- payments: [{"bill": id, "amount": 500}, ...]. Returns the receipt number.
create function public.collect_fees(new_receipt uuid, target_student uuid, payments jsonb, mode public.payment_mode, ref text) returns integer
language plpgsql security definer set search_path = ''
as $$
declare given integer; paid integer;
begin
  perform app.require_office();
  if mode = 'Razorpay' then raise exception 'Online payments are not taken at the counter' using errcode = '42501'; end if;
  -- One at a time, so the numbers have no gaps.
  perform pg_advisory_xact_lock(hashtext('collect_fees'));
  select r.receipt_no into given from public.receipts r
    where r.id = new_receipt and r.student_id = target_student and r.collected_by = auth.uid();
  if found then return given; end if;

  select coalesce(max(receipt_no), 0) + 1 into given from public.receipts;
  insert into public.receipts (id, receipt_no, student_id, class_name, total, payment_mode, reference)
    select new_receipt, given, s.id, concat_ws(' ', c.name, sec.section_name),
      (select sum(p.amount) from jsonb_to_recordset(payments) as p(amount numeric(12, 2))), mode, nullif(trim(ref), '')
    from public.students s join public.classes c on c.id = s.class_id left join public.sections sec on sec.id = s.section_id
    where s.id = target_student;
  insert into public.transactions (receipt_id, invoice_id, amount_paid)
    select new_receipt, p.bill, p.amount from jsonb_to_recordset(payments) as p(bill uuid, amount numeric(12, 2));
  -- The table refuses more than the balance.
  update public.fee_invoices i set amount_paid = i.amount_paid + t.amount_paid
    from public.transactions t where t.receipt_id = new_receipt and t.invoice_id = i.id and i.student_id = target_student;
  get diagnostics paid = row_count;
  if paid <> jsonb_array_length(payments) then raise exception 'A bill of someone else' using errcode = 'P0002'; end if;
  return given;
end $$;

-- A receipt is never edited or deleted. Cancelling keeps it and puts the bills back.
create function public.cancel_receipt(number integer, reason text) returns void
language plpgsql security definer set search_path = ''
as $$
declare target uuid;
begin
  perform app.require_super_admin();
  if coalesce(trim(reason), '') = '' then raise exception 'A reason is needed' using errcode = '23514'; end if;
  update public.receipts set cancelled_at = now(), cancelled_by = auth.uid(), cancel_reason = trim(reason)
    where receipt_no = number and cancelled_at is null returning id into target;
  if target is null then raise exception 'No such receipt, or already cancelled' using errcode = 'P0002'; end if;
  update public.fee_invoices i set amount_paid = i.amount_paid - t.amount_paid
    from public.transactions t where t.receipt_id = target and t.invoice_id = i.id;
end $$;

-- Reports ------------------------------------------------------------------
-- What each student owes. Runs as the caller, and is empty for anyone but the office.
create view public.fee_accounts with (security_invoker = true) as
  select s.id, s.full_name, s.admission_no, s.guardian_name, s.guardian_phone, s.status, s.class_id, s.section_id,
    c.sort_order, concat_ws(' ', c.name, sec.section_name) as class_name,
    coalesce(b.balance, 0) as balance, coalesce(b.overdue, 0) as overdue, b.overdue_since
  from public.students s
  join public.classes c on c.id = s.class_id
  left join public.sections sec on sec.id = s.section_id
  left join (
    select i.student_id, sum(i.balance) as balance,
      sum(i.balance) filter (where i.due_date < app.school_today()) as overdue,
      min(i.due_date) filter (where i.due_date < app.school_today()) as overdue_since
    from public.fee_invoices i where i.balance > 0 group by i.student_id
  ) b on b.student_id = s.id
  where (select app.has_role('super_admin', 'accountant'));
grant select on public.fee_accounts to authenticated;

create function public.fee_totals() returns table (balance numeric, overdue numeric, students bigint)
language sql stable set search_path = ''
as $$
  select coalesce(sum(a.balance), 0), coalesce(sum(a.overdue), 0), count(*) filter (where a.balance > 0) from public.fee_accounts a
$$;

-- Money taken between two days, as one value because it can pass 1000 rows.
create function public.fee_collection(from_day date, to_day date) returns jsonb
language sql stable set search_path = ''
as $$
  with taken as (
    select * from public.receipts r
    where r.paid_at >= from_day::timestamp at time zone 'Asia/Kolkata' and r.paid_at < (to_day + 1)::timestamp at time zone 'Asia/Kolkata'
  )
  select jsonb_build_object(
    'receipts', coalesce((
      select jsonb_agg(jsonb_build_object(
        'receipt_no', t.receipt_no, 'student', s.full_name, 'class_name', t.class_name, 'total', t.total, 'mode', t.payment_mode,
        'reference', t.reference, 'collected_by', p.full_name, 'paid_at', t.paid_at, 'cancelled', t.cancelled_at is not null
      ) order by t.receipt_no) from taken t join public.students s on s.id = t.student_id left join public.profiles p on p.id = t.collected_by
    ), '[]'),
    'fees', coalesce((
      select jsonb_agg(jsonb_build_object('title', h.title, 'total', h.total) order by h.total desc, h.title) from (
        select min(i.title) as title, sum(x.amount_paid) as total from taken t
        join public.transactions x on x.receipt_id = t.id join public.fee_invoices i on i.id = x.invoice_id
        where t.cancelled_at is null group by lower(i.title)
      ) h
    ), '[]')
  )
$$;

revoke execute on function app.missing_bills(date, uuid) from public, anon, authenticated;
revoke execute on function app.require_office(), app.require_super_admin() from public, anon;
revoke execute on function public.preview_bills(date, uuid), public.make_bills(date, uuid, jsonb), public.add_charge(uuid, text, numeric, date),
  public.set_discount(uuid, numeric, text), public.remove_bill(uuid), public.collect_fees(uuid, uuid, jsonb, public.payment_mode, text),
  public.cancel_receipt(integer, text), public.fee_totals(), public.fee_collection(date, date) from public, anon;
grant execute on function public.preview_bills(date, uuid), public.make_bills(date, uuid, jsonb), public.add_charge(uuid, text, numeric, date),
  public.set_discount(uuid, numeric, text), public.remove_bill(uuid), public.collect_fees(uuid, uuid, jsonb, public.payment_mode, text),
  public.cancel_receipt(integer, text), public.fee_totals(), public.fee_collection(date, date) to authenticated;
