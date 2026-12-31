-- Online fee payment with Razorpay. The portal decides the amount and makes the order. Only the
-- portal's own service, after asking Razorpay, records that an order was paid.

-- Settings -----------------------------------------------------------------
alter table public.system_settings
  add column online_payments_enabled boolean not null default false,
  add column razorpay_key_id text check (razorpay_key_id ~ '^rzp_(test|live)_[A-Za-z0-9]{6,40}$'),
  -- Encrypted by the portal, like the tunnel token. The checks refuse plain values.
  add column razorpay_key_secret text check (razorpay_key_secret like 'v1:%'),
  add column razorpay_webhook_secret text check (razorpay_webhook_secret like 'v1:%'),
  add column has_razorpay_webhook boolean not null generated always as (razorpay_webhook_secret is not null) stored,
  -- Test payments move no money, so parents never see them and they never make a receipt.
  add constraint online_payments_need_live_keys check (
    not online_payments_enabled or (razorpay_key_id is not null and razorpay_key_id like 'rzp\_live\_%' and razorpay_key_secret is not null)
  );
grant select (online_payments_enabled, razorpay_key_id, has_razorpay_webhook) on public.system_settings to authenticated;
grant update (online_payments_enabled, razorpay_key_id, razorpay_key_secret, razorpay_webhook_secret) on public.system_settings to authenticated;

-- Whether parents can pay online now.
create function public.online_payment_open() returns boolean
language sql stable security definer set search_path = ''
as $$ select s.online_payments_enabled and s.online_access_enabled from public.system_settings s $$;

-- Payments -----------------------------------------------------------------
create table public.online_payments (
  id uuid primary key default gen_random_uuid(),
  student_id uuid not null references public.students (id) on delete restrict,
  parent_id uuid references public.profiles (id) on delete set null default auth.uid(),
  -- What the parent chose to pay: [{"bill": id, "amount": 500}, ...]
  bills jsonb not null check (jsonb_typeof(bills) = 'array'),
  -- Razorpay takes no less than one rupee.
  amount numeric(12, 2) not null check (amount >= 1),
  -- Razorpay's names for the order and for the payment that settled it.
  order_id text unique,
  payment_id text unique,
  -- Closed means nobody paid within a week. A payment that still arrives is recorded all the same.
  status text not null default 'Open' check (status in ('Open', 'Paid', 'Closed')),
  -- Empty when the bills had been paid some other way by then.
  receipt_id uuid unique references public.receipts (id) on delete restrict,
  refunded numeric(12, 2) not null default 0 check (refunded >= 0),
  created_at timestamptz not null default now(),
  checked_at timestamptz not null default now(),
  paid_at timestamptz,
  check ((status = 'Paid') = (payment_id is not null and paid_at is not null))
);
create index online_payments_student_idx on public.online_payments (student_id);
create index online_payments_parent_idx on public.online_payments (parent_id);
create index online_payments_open_idx on public.online_payments (checked_at) where status = 'Open';
alter table public.online_payments enable row level security;
grant select on public.online_payments to authenticated;
create policy "office reads online payments" on public.online_payments for select to authenticated
  using ((select app.has_role('super_admin', 'accountant')));
create policy "parents read online payments" on public.online_payments for select to authenticated
  using ((select app.has_role('parent')) and app.is_family_of(student_id));

-- Runs as the caller, so the same people see it. to_refund is money the school holds without a valid receipt.
create view public.online_payment_list with (security_invoker = true) as
  select p.id, p.student_id, s.full_name, s.admission_no, p.amount, p.payment_id, p.paid_at, p.refunded,
    r.receipt_no, r.cancelled_at is not null as receipt_cancelled,
    greatest(p.amount - p.refunded - case when r.id is null or r.cancelled_at is not null then 0 else r.total end, 0) as to_refund
  from public.online_payments p
  join public.students s on s.id = p.student_id
  left join public.receipts r on r.id = p.receipt_id
  where p.status = 'Paid';
grant select on public.online_payment_list to authenticated, service_role;

-- Receipts, at the counter and online --------------------------------------
create function app.write_receipt(new_receipt uuid, target_student uuid, payments jsonb, mode public.payment_mode, ref text) returns integer
language plpgsql security definer set search_path = ''
as $$
declare given integer; paid integer;
begin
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

create or replace function public.collect_fees(new_receipt uuid, target_student uuid, payments jsonb, mode public.payment_mode, ref text) returns integer
language plpgsql security definer set search_path = ''
as $$
declare given integer;
begin
  perform app.require_office();
  if mode = 'Razorpay' then raise exception 'Online payments are not taken at the counter' using errcode = '42501'; end if;
  -- One at a time, so the numbers have no gaps.
  perform pg_advisory_xact_lock(hashtext('collect_fees'));
  select r.receipt_no into given from public.receipts r
    where r.id = new_receipt and r.student_id = target_student and r.collected_by = auth.uid();
  if found then return given; end if;
  return app.write_receipt(new_receipt, target_student, payments, mode, ref);
end $$;

-- Paying online ------------------------------------------------------------
-- expected is the total the parent saw. The same choice again gives the same order, which Razorpay
-- lets nobody pay twice.
create function public.start_online_payment(target_student uuid, chosen uuid[], expected numeric) returns table (payment uuid, order_ref text)
language plpgsql security definer set search_path = ''
as $$
declare parts jsonb; total numeric; n bigint;
begin
  if not app.has_role('parent') or not app.is_family_of(target_student) or not public.online_payment_open() then
    raise exception 'Online payment is not open to this person' using errcode = '42501';
  end if;
  perform pg_advisory_xact_lock(hashtext('online ' || target_student));
  select jsonb_agg(jsonb_build_object('bill', i.id, 'amount', i.balance) order by i.id), sum(i.balance), count(*) into parts, total, n
    from public.fee_invoices i where i.id = any(chosen) and i.student_id = target_student and i.balance > 0;
  if n = 0 or n <> (select count(distinct c) from unnest(chosen) c) or total is distinct from expected then
    raise exception 'The bills have changed' using errcode = 'P0002';
  end if;
  return query select p.id, p.order_id from public.online_payments p
    where p.student_id = target_student and p.status = 'Open' and p.bills = parts and p.order_id is not null and p.created_at > now() - interval '1 day'
    order by p.created_at desc limit 1;
  if found then return; end if;
  return query insert into public.online_payments as p (student_id, bills, amount) values (target_student, parts, total) returning p.id, p.order_id;
end $$;

-- Only for the portal's service, after Razorpay said that the order is paid. Safe to repeat.
-- What the bills no longer need, because they were paid at the counter meanwhile, is left to give back.
create function public.record_online_payment(order_ref text, payment_ref text, paid numeric) returns integer
language plpgsql security definer set search_path = ''
as $$
declare p public.online_payments; parts jsonb; given integer; new_receipt uuid;
begin
  perform pg_advisory_xact_lock(hashtext('collect_fees'));
  select * into p from public.online_payments o where o.order_id = order_ref for update;
  if not found then raise exception 'No such order' using errcode = 'P0002'; end if;
  if p.status = 'Paid' then
    return (select r.receipt_no from public.receipts r where r.id = p.receipt_id);
  end if;
  if paid is null or paid < p.amount then raise exception 'Order % was paid with a different amount', order_ref; end if;
  -- Locked, so that a discount given at this moment waits.
  perform 1 from public.fee_invoices i where i.student_id = p.student_id for update;
  select jsonb_agg(jsonb_build_object('bill', i.id, 'amount', least(x.amount, i.balance))) into parts
    from jsonb_to_recordset(p.bills) as x(bill uuid, amount numeric(12, 2))
    join public.fee_invoices i on i.id = x.bill and i.student_id = p.student_id and i.balance > 0;
  if parts is not null then
    new_receipt := gen_random_uuid();
    given := app.write_receipt(new_receipt, p.student_id, parts, 'Razorpay', payment_ref);
  end if;
  update public.online_payments o set status = 'Paid', payment_id = payment_ref, paid_at = now(), receipt_id = new_receipt where o.id = p.id;
  return given;
end $$;

-- The unpaid orders to ask Razorpay about now: every minute at first, then less and less often.
create function public.claim_online_checks() returns setof text
language plpgsql security definer set search_path = ''
as $$
begin
  -- Razorpay never answered for these, so no parent was asked to pay.
  delete from public.online_payments o where o.order_id is null and o.created_at < now() - interval '1 hour';
  return query update public.online_payments o set checked_at = now()
    where o.id in (
      select d.id from public.online_payments d
      where d.status = 'Open' and d.order_id is not null and d.checked_at < now() - greatest(interval '45 seconds', (now() - d.created_at) / 10)
      order by d.checked_at limit 30
    ) returning o.order_id;
end $$;

revoke execute on function app.write_receipt(uuid, uuid, jsonb, public.payment_mode, text) from public, anon, authenticated;
revoke execute on function public.online_payment_open(), public.start_online_payment(uuid, uuid[], numeric),
  public.record_online_payment(text, text, numeric), public.claim_online_checks() from public, anon, authenticated;
grant execute on function public.online_payment_open(), public.start_online_payment(uuid, uuid[], numeric) to authenticated;
grant execute on function public.online_payment_open(), public.record_online_payment(text, text, numeric), public.claim_online_checks() to service_role;
