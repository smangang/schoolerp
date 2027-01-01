-- Staff records, salaries and the monthly payroll, for everyone the school employs: with a sign-in or without.
-- HR prepares a month, the super admin approves it, and only then can salaries be marked as paid.
-- Every amount is in whole rupees. A day's pay is always a thirtieth of the monthly salary.

create function app.require_hr() returns void language plpgsql stable set search_path = ''
as $$
begin
  if not app.has_role('super_admin', 'hr') then raise exception 'Only HR and the super admin' using errcode = '42501'; end if;
end $$;
revoke execute on function app.require_hr() from public, anon;
grant execute on function app.require_hr() to authenticated;

-- HR among the staff
create or replace function public.staff_accounts()
returns table (
  id uuid, full_name text, email text, phone text, role public.app_role,
  is_active boolean, must_change_password boolean, last_sign_in_at timestamptz
)
language sql stable security definer set search_path = ''
as $$
  select p.id, p.full_name, u.email::text, p.phone, p.role, p.is_active, p.must_change_password, u.last_sign_in_at
  from public.profiles p join auth.users u on u.id = p.id
  where app.has_role('super_admin') and p.role in ('super_admin', 'accountant', 'teacher', 'hr')
  order by p.is_active desc, p.full_name
$$;
create policy "hr reads staff profiles" on public.profiles for select to authenticated
  using ((select app.has_role('hr')) and role in ('super_admin', 'accountant', 'teacher', 'hr'));

-- HR asks for leave like other staff, and reads the leave of everyone. The super admin still decides.
alter policy "staff read own leave" on public.staff_leave using (staff_id = (select auth.uid()) and (select app.has_role('teacher', 'accountant', 'hr')));
create policy "hr reads leave" on public.staff_leave for select to authenticated using ((select app.has_role('hr')));
alter table public.staff_leave drop constraint staff_leave_kind_check,
  add constraint staff_leave_kind_check check (kind in ('Casual', 'Medical', 'Earned', 'Duty', 'Unpaid', 'Other'));

create or replace function public.request_leave(request uuid, leave_kind text, first_day date, last_day date, half boolean, leave_reason text) returns void
language plpgsql security definer set search_path = ''
as $$
begin
  if not app.has_role('teacher', 'accountant', 'hr') then raise exception 'Only staff ask for leave' using errcode = '42501'; end if;
  -- Medical leave is often written down afterwards.
  if first_day not between app.school_today() - 30 and app.school_today() + 366 then
    raise exception 'These days are too far away' using errcode = '23514';
  end if;
  perform app.check_leave_free(auth.uid(), request, first_day, last_day);
  insert into public.staff_leave (id, staff_id, kind, starts, ends, half_day, reason)
    values (request, auth.uid(), leave_kind, first_day, last_day, half, leave_reason);
end $$;

create or replace function public.withdraw_leave(request uuid) returns void
language plpgsql security definer set search_path = ''
as $$
begin
  update public.staff_leave l set status = 'Withdrawn'
    where l.id = request and l.staff_id = auth.uid() and app.has_role('teacher', 'accountant', 'hr')
      and (l.status = 'Pending' or (l.status = 'Approved' and l.starts > app.school_today()));
  if not found then raise exception 'This leave can no longer be withdrawn' using errcode = 'no_data_found'; end if;
end $$;

-- ---------------------------------------------------------------- Staff records
create table public.employees (
  id uuid primary key default gen_random_uuid(),
  employee_no integer not null unique check (employee_no > 0),
  -- The sign-in, for those who have one. Drivers, cleaners and guards usually have none.
  profile_id uuid unique references public.profiles (id) on delete set null,
  full_name text not null check (length(trim(full_name)) between 1 and 200),
  kind text not null check (kind in ('Teaching', 'NonTeaching')),
  job_title text not null check (length(trim(job_title)) between 1 and 80),
  contract text not null default 'Permanent' check (contract in ('Permanent', 'Temporary', 'PartTime')),
  joined_on date not null check (joined_on >= '1950-01-01'),
  left_on date check (left_on >= joined_on),
  phone text check (length(phone) <= 20),
  address text check (length(address) <= 500),
  birth_date date,
  qualification text check (length(qualification) <= 200),
  emergency_contact text check (length(emergency_contact) <= 200),
  bank_name text check (length(bank_name) <= 80),
  bank_account text check (bank_account ~ '^[0-9]{6,20}$'),
  bank_ifsc text check (bank_ifsc ~ '^[A-Z]{4}0[A-Z0-9]{6}$'),
  pan text check (pan ~ '^[A-Z]{5}[0-9]{4}[A-Z]$'),
  uan text check (uan ~ '^[0-9]{12}$'),
  pf boolean not null default false,
  pt boolean not null default true,
  note text check (length(note) <= 1000),
  created_at timestamptz not null default now()
);

create function app.tidy_employee() returns trigger
language plpgsql security definer set search_path = ''
as $$
begin
  if tg_op = 'INSERT' then
    perform pg_advisory_xact_lock(hashtext('employee_no'));
    select coalesce(max(e.employee_no), 0) + 1 into new.employee_no from public.employees e;
  else
    new.employee_no := old.employee_no; new.id := old.id; new.created_at := old.created_at;
  end if;
  if new.profile_id is not null and not exists (select 1 from public.profiles p where p.id = new.profile_id and p.role in ('super_admin', 'accountant', 'teacher', 'hr')) then
    raise exception 'Only a staff account belongs to a staff record' using errcode = '23514';
  end if;
  return new;
end $$;
revoke execute on function app.tidy_employee() from public, anon, authenticated;
create trigger tidy_employee before insert or update on public.employees for each row execute function app.tidy_employee();

alter table public.employees enable row level security;
revoke all on public.employees from anon, authenticated;
grant select, insert, update, delete on public.employees to authenticated;
create policy "hr reads staff records" on public.employees for select to authenticated using ((select app.has_role('super_admin', 'hr')));
-- Nobody in HR keeps their own record. The super admin does.
create policy "hr adds staff records" on public.employees for insert to authenticated
  with check ((select app.has_role('super_admin')) or ((select app.has_role('hr')) and profile_id is distinct from (select auth.uid())));
create policy "hr changes staff records" on public.employees for update to authenticated
  using ((select app.has_role('super_admin')) or ((select app.has_role('hr')) and profile_id is distinct from (select auth.uid())))
  with check ((select app.has_role('super_admin')) or ((select app.has_role('hr')) and profile_id is distinct from (select auth.uid())));
-- A record with payslips or advances is kept by their foreign keys.
create policy "hr deletes unused staff records" on public.employees for delete to authenticated
  using ((select app.has_role('super_admin')) or ((select app.has_role('hr')) and profile_id is distinct from (select auth.uid())));

-- The caller's own staff record.
create function app.my_employee() returns uuid
language sql stable security definer set search_path = ''
as $$ select e.id from public.employees e where e.profile_id = auth.uid() and app.has_role('super_admin', 'accountant', 'teacher', 'hr') $$;
revoke execute on function app.my_employee() from public, anon;
grant execute on function app.my_employee() to authenticated;

-- Refuses HR for the own record, and a record that does not exist.
create function app.check_employee(employee uuid) returns void
language plpgsql security definer set search_path = ''
as $$
begin
  perform app.require_hr();
  if not exists (select 1 from public.employees e where e.id = employee) then raise exception 'No such staff record' using errcode = 'P0002'; end if;
  if not app.has_role('super_admin') and employee = app.my_employee() then raise exception 'Not for yourself' using errcode = 'PY002'; end if;
end $$;
revoke execute on function app.check_employee(uuid) from public, anon, authenticated;

-- Named amounts, such as [{"name": "House rent", "amount": 5000}].
create function app.pay_lines_ok(lines jsonb) returns boolean
language plpgsql immutable set search_path = ''
as $$
declare line jsonb;
begin
  if lines is null or jsonb_typeof(lines) <> 'array' or jsonb_array_length(lines) > 12 then return false; end if;
  for line in select * from jsonb_array_elements(lines) loop
    if jsonb_typeof(line) <> 'object' or jsonb_typeof(line -> 'name') is distinct from 'string' or jsonb_typeof(line -> 'amount') is distinct from 'number'
      or length(trim(line ->> 'name')) not between 1 and 40 or line ->> 'amount' !~ '^[1-9][0-9]{0,6}$' then return false; end if;
  end loop;
  return true;
end $$;

-- ---------------------------------------------------------------- Salaries
-- A new row for every rise. The one that began last counts.
create table public.staff_salaries (
  employee_id uuid not null references public.employees (id) on delete cascade,
  starts date not null check (extract(day from starts) = 1),
  basic integer not null check (basic between 1 and 9999999),
  da integer not null default 0 check (da between 0 and 9999999),
  allowances jsonb not null default '[]' check (app.pay_lines_ok(allowances)),
  deductions jsonb not null default '[]' check (app.pay_lines_ok(deductions)),
  set_by uuid references public.profiles (id) on delete set null,
  set_at timestamptz not null default now(),
  primary key (employee_id, starts)
);

create table public.staff_advances (
  -- Made by the browser, so that one sent twice is kept once.
  id uuid primary key,
  employee_id uuid not null references public.employees (id) on delete restrict,
  given_on date not null check (given_on >= '2000-01-01'),
  amount integer not null check (amount between 1 and 9999999),
  -- 0 pauses the deduction.
  monthly integer not null check (monthly between 0 and 9999999),
  note text check (length(note) <= 200),
  closed_at timestamptz,
  created_by uuid references public.profiles (id) on delete set null,
  created_at timestamptz not null default now()
);
create index staff_advances_employee_idx on public.staff_advances (employee_id);

create table public.payroll_settings (
  only_one boolean primary key default true check (only_one),
  pf_rate numeric(4, 2) not null default 12 check (pf_rate between 0 and 30),
  pf_employer_rate numeric(4, 2) not null default 12 check (pf_employer_rate between 0 and 30),
  -- Null: PF on all of basic and dearness allowance.
  pf_limit integer default 15000 check (pf_limit > 0),
  -- [{"from": 15000, "tax": 200, "extra": 300}], where extra is for the month below. Empty until the school fills it in for its state.
  pt_slabs jsonb not null default '[]' check (jsonb_typeof(pt_slabs) = 'array'),
  pt_extra_month smallint check (pt_extra_month between 1 and 12)
);
insert into public.payroll_settings default values;

-- ---------------------------------------------------------------- Payroll
create table public.payroll_runs (
  month date primary key check (extract(day from month) = 1),
  status text not null default 'Draft' check (status in ('Draft', 'Submitted', 'Approved')),
  prepared_by uuid references public.profiles (id) on delete set null,
  prepared_at timestamptz not null default now(),
  submitted_by uuid references public.profiles (id) on delete set null,
  submitted_at timestamptz,
  approved_by uuid references public.profiles (id) on delete set null,
  approved_at timestamptz,
  -- Why it was sent back.
  reply text check (length(reply) <= 500)
);

create table public.payroll_payments (
  id uuid primary key,
  month date not null references public.payroll_runs (month) on delete cascade,
  paid_on date not null,
  method text not null check (method in ('Cash', 'UPI', 'BankTransfer', 'Cheque')),
  reference text check (length(reference) between 1 and 60),
  total integer not null check (total > 0),
  expense_id uuid references public.expenses (id) on delete set null,
  paid_by uuid references public.profiles (id) on delete set null,
  created_at timestamptz not null default now(),
  undone_at timestamptz,
  undo_reason text check (length(undo_reason) between 1 and 200)
);
create index payroll_payments_month_idx on public.payroll_payments (month);
create index payroll_payments_expense_idx on public.payroll_payments (expense_id);

create table public.payslips (
  id uuid primary key default gen_random_uuid(),
  month date not null references public.payroll_runs (month) on delete cascade,
  employee_id uuid not null references public.employees (id) on delete restrict,
  -- The person as they were, so that an old payslip stays as it was given.
  person jsonb not null default '{}',
  -- What HR enters for the month. unpaid_days replaces the unpaid leave found in the portal.
  unpaid_days numeric(4, 1) check (unpaid_days between 0 and 31 and unpaid_days * 2 = trunc(unpaid_days * 2)),
  extras jsonb not null default '[]' check (app.pay_lines_ok(extras)),
  cuts jsonb not null default '[]' check (app.pay_lines_ok(cuts)),
  note text check (length(note) <= 200),
  -- What comes out.
  leave_days numeric(4, 1) not null default 0,
  days numeric(4, 1) not null default 0,
  earnings jsonb not null default '[]',
  deductions jsonb not null default '[]',
  gross integer not null default 0,
  pf integer not null default 0,
  pf_employer integer not null default 0,
  pt integer not null default 0,
  net integer not null default 0,
  payment_id uuid references public.payroll_payments (id) on delete set null,
  unique (month, employee_id)
);
create index payslips_employee_idx on public.payslips (employee_id, month desc);
create index payslips_payment_idx on public.payslips (payment_id);

create table public.payslip_advances (
  payslip_id uuid not null references public.payslips (id) on delete cascade,
  advance_id uuid not null references public.staff_advances (id) on delete restrict,
  amount integer not null check (amount > 0),
  primary key (payslip_id, advance_id)
);
create index payslip_advances_advance_idx on public.payslip_advances (advance_id);

-- All of it is read by HR and the super admin, and written by the functions below.
do $$
declare t text;
begin
  foreach t in array array['staff_salaries', 'staff_advances', 'payroll_settings', 'payroll_runs', 'payroll_payments', 'payslips', 'payslip_advances'] loop
    execute format('alter table public.%I enable row level security', t);
    execute format('revoke all on public.%I from anon, authenticated', t);
    execute format('grant select on public.%I to authenticated', t);
    execute format('create policy "hr reads" on public.%I for select to authenticated using ((select app.has_role(''super_admin'', ''hr'')))', t);
  end loop;
end $$;

create function app.payroll_approved(run date) returns boolean
language sql stable security definer set search_path = ''
as $$ select exists (select 1 from public.payroll_runs r where r.month = run and r.status = 'Approved') $$;
revoke execute on function app.payroll_approved(date) from public, anon;
grant execute on function app.payroll_approved(date) to authenticated;
-- Everyone on the staff reads the own payslips, once they are final.
create policy "staff read own payslips" on public.payslips for select to authenticated
  using (employee_id = (select app.my_employee()) and app.payroll_approved(month));

-- Only the own ones, also for HR and the super admin, who can read those of everyone.
create function public.my_payslips() returns setof public.payslips
language sql stable set search_path = ''
as $$ select p.* from public.payslips p where p.employee_id = (select app.my_employee()) and app.payroll_approved(p.month) $$;

create function app.last_approved_month() returns date
language sql stable security definer set search_path = ''
as $$ select max(r.month) from public.payroll_runs r where r.status = 'Approved' $$;
revoke execute on function app.last_approved_month() from public, anon, authenticated;

create function public.set_salary(employee uuid, from_month date, basic_pay integer, dearness integer, extra_pay jsonb, held_back jsonb) returns void
language plpgsql security definer set search_path = ''
as $$
begin
  perform app.check_employee(employee);
  -- A month that is approved keeps the salary it was worked out with.
  if from_month <= app.last_approved_month() then raise exception 'This month is approved already' using errcode = 'PY003'; end if;
  insert into public.staff_salaries (employee_id, starts, basic, da, allowances, deductions, set_by) values (employee, from_month, basic_pay, dearness, extra_pay, held_back, auth.uid())
    on conflict (employee_id, starts) do update set basic = excluded.basic, da = excluded.da, allowances = excluded.allowances, deductions = excluded.deductions, set_by = excluded.set_by, set_at = now();
end $$;

create function public.delete_salary(employee uuid, from_month date) returns void
language plpgsql security definer set search_path = ''
as $$
begin
  perform app.check_employee(employee);
  if from_month <= app.last_approved_month() then raise exception 'This month is approved already' using errcode = 'PY003'; end if;
  delete from public.staff_salaries s where s.employee_id = employee and s.starts = from_month;
end $$;

-- What is still to be given back. Counts every payslip, so a month in preparation has its share already.
create function app.advance_left(advance uuid, but_slip uuid default null) returns integer
language sql stable security definer set search_path = ''
as $$
  select a.amount - coalesce((select sum(p.amount) from public.payslip_advances p where p.advance_id = a.id and p.payslip_id is distinct from but_slip), 0)::integer
  from public.staff_advances a where a.id = advance
$$;
revoke execute on function app.advance_left(uuid, uuid) from public, anon, authenticated;

create function public.advance_list(employee uuid) returns jsonb
language sql stable security definer set search_path = ''
as $$
  select coalesce(jsonb_agg(jsonb_build_object('id', a.id, 'given_on', a.given_on, 'amount', a.amount, 'monthly', a.monthly, 'note', a.note, 'closed', a.closed_at is not null, 'left', app.advance_left(a.id)) order by a.given_on desc, a.created_at desc), '[]')
  from public.staff_advances a where a.employee_id = employee and app.has_role('super_admin', 'hr')
$$;

create function public.add_advance(new_id uuid, employee uuid, day date, total integer, each_month integer, remark text) returns void
language plpgsql security definer set search_path = ''
as $$
begin
  perform app.check_employee(employee);
  if day > app.school_today() then raise exception 'The date is in the future' using errcode = '23514'; end if;
  insert into public.staff_advances (id, employee_id, given_on, amount, monthly, note, created_by) values (new_id, employee, day, total, each_month, nullif(trim(remark), ''), auth.uid())
    on conflict (id) do nothing;
end $$;

-- Changes what is held back each month, or ends it. What is left is then no longer held back.
create function public.change_advance(advance uuid, each_month integer, finish boolean) returns void
language plpgsql security definer set search_path = ''
as $$
declare owner uuid;
begin
  select a.employee_id into owner from public.staff_advances a where a.id = advance;
  perform app.check_employee(owner);
  update public.staff_advances a set monthly = each_month, closed_at = case when finish then coalesce(a.closed_at, now()) end where a.id = advance;
end $$;

create function public.set_payroll_settings(employee_share numeric, employer_share numeric, wage_limit integer, slabs jsonb, extra_month smallint) returns void
language plpgsql security definer set search_path = ''
as $$
begin
  perform app.require_hr();
  if jsonb_typeof(slabs) is distinct from 'array' or jsonb_array_length(slabs) > 12 or exists (
    select 1 from jsonb_array_elements(slabs) s where jsonb_typeof(s) <> 'object' or coalesce(s ->> 'from', '') !~ '^[0-9]{1,7}$' or coalesce(s ->> 'tax', '') !~ '^[0-9]{1,5}$' or coalesce(s ->> 'extra', '0') !~ '^[0-9]{1,5}$'
  ) then raise exception 'These slabs are not right' using errcode = '23514'; end if;
  update public.payroll_settings set pf_rate = employee_share, pf_employer_rate = employer_share, pf_limit = wage_limit, pt_slabs = slabs, pt_extra_month = extra_month where only_one;
end $$;

-- Unpaid leave that was approved, in days of work, as the leave screens count it.
create function app.unpaid_leave(person uuid, first_day date, last_day date) returns numeric
language sql stable security definer set search_path = ''
as $$
  select coalesce(sum(case when l.half_day then 0.5 else 1 end), 0)
  from public.staff_leave l cross join lateral generate_series(greatest(l.starts, first_day), least(l.ends, last_day), interval '1 day') d
  where l.staff_id = person and l.status = 'Approved' and l.kind = 'Unpaid' and extract(isodow from d) <> 7
    and not exists (select 1 from public.holidays h where h.staff_off and d::date between h.starts and h.ends)
$$;
revoke execute on function app.unpaid_leave(uuid, date, date) from public, anon, authenticated;

-- Works out one payslip from the record, the salary and what HR entered for the month.
create function app.work_out(slip uuid) returns void
language plpgsql security definer set search_path = ''
as $$
declare
  p public.payslips; e public.employees; s public.staff_salaries; g public.payroll_settings; line jsonb; loan record;
  last_day date; first_in date; last_in date; employed integer; away numeric; found_leave numeric; paid numeric;
  earned jsonb := '[]'; less jsonb := '[]'; total integer := 0; held integer := 0; part integer; wage integer := 0; fund integer := 0; fund2 integer := 0; tax integer := 0;
begin
  select * into strict p from public.payslips where id = slip;
  select * into strict e from public.employees where id = p.employee_id;
  select * into strict s from public.staff_salaries x where x.employee_id = e.id and x.starts <= p.month order by x.starts desc limit 1;
  select * into strict g from public.payroll_settings;
  last_day := (p.month + interval '1 month')::date - 1;
  first_in := greatest(e.joined_on, p.month); last_in := least(coalesce(e.left_on, last_day), last_day);
  employed := last_in - first_in + 1;
  found_leave := case when e.profile_id is null then 0 else app.unpaid_leave(e.profile_id, first_in, last_in) end;
  away := least(coalesce(p.unpaid_days, found_leave), employed);
  -- A whole month is 30 days. Someone who joined or left during the month gets a thirtieth for each day.
  paid := case when away >= employed then 0 when first_in = p.month and last_in = last_day then greatest(30 - away, 0) else greatest(least(employed, 30) - away, 0) end;

  for line in select jsonb_build_object('name', 'Basic', 'full', s.basic, 'wage', true)
    union all select jsonb_build_object('name', 'Dearness allowance', 'full', s.da, 'wage', true) where s.da > 0
    union all select jsonb_build_object('name', trim(a ->> 'name'), 'full', (a ->> 'amount')::integer) from jsonb_array_elements(s.allowances) a
  loop
    part := round((line ->> 'full')::integer * paid / 30);
    earned := earned || jsonb_build_object('name', line ->> 'name', 'full', line -> 'full', 'amount', part);
    total := total + part;
    if line ? 'wage' then wage := wage + part; end if;
  end loop;
  for line in select * from jsonb_array_elements(p.extras) loop
    earned := earned || jsonb_build_object('name', trim(line ->> 'name'), 'amount', (line ->> 'amount')::integer);
    total := total + (line ->> 'amount')::integer;
  end loop;

  if e.pf then
    wage := least(wage, coalesce(g.pf_limit, wage));
    fund := round(wage * g.pf_rate / 100); fund2 := round(wage * g.pf_employer_rate / 100);
    if fund > 0 then less := less || jsonb_build_object('name', 'Provident Fund', 'amount', fund); end if;
  end if;
  if e.pt and total > 0 then
    select case when extract(month from p.month) = g.pt_extra_month then coalesce((x ->> 'extra')::integer, (x ->> 'tax')::integer) else (x ->> 'tax')::integer end into tax
      from jsonb_array_elements(g.pt_slabs) x where (x ->> 'from')::integer <= total order by (x ->> 'from')::integer desc limit 1;
    tax := coalesce(tax, 0);
    if tax > 0 then less := less || jsonb_build_object('name', 'Professional tax', 'amount', tax); end if;
  end if;
  held := fund + tax;
  for line in select * from jsonb_array_elements(s.deductions || p.cuts) loop
    less := less || jsonb_build_object('name', trim(line ->> 'name'), 'amount', (line ->> 'amount')::integer);
    held := held + (line ->> 'amount')::integer;
  end loop;
  -- Advances come last and never take more than is there.
  delete from public.payslip_advances where payslip_id = slip;
  for loan in select a.id, least(a.monthly, app.advance_left(a.id, slip)) as due from public.staff_advances a
    where a.employee_id = e.id and a.closed_at is null and a.given_on <= last_day order by a.given_on, a.created_at, a.id
  loop
    part := least(loan.due, total - held);
    if part > 0 then
      insert into public.payslip_advances (payslip_id, advance_id, amount) values (slip, loan.id, part);
      less := less || jsonb_build_object('name', 'Advance given back', 'amount', part);
      held := held + part;
    end if;
  end loop;

  update public.payslips set leave_days = found_leave, days = paid, earnings = earned, deductions = less, gross = total, pf = fund, pf_employer = fund2, pt = tax, net = total - held,
    person = jsonb_build_object('no', e.employee_no, 'name', e.full_name, 'kind', e.kind, 'job', e.job_title, 'joined_on', e.joined_on,
      'bank', e.bank_name, 'account', e.bank_account, 'ifsc', e.bank_ifsc, 'pan', e.pan, 'uan', e.uan)
    where id = slip;
end $$;
revoke execute on function app.work_out(uuid) from public, anon, authenticated;

-- Takes everyone who was employed in the month and has a salary. What HR entered for the month is kept.
create function app.fill_payroll(run date) returns void
language plpgsql security definer set search_path = ''
as $$
declare slip uuid; people uuid[];
begin
  people := array(select e.id from public.employees e where e.joined_on < run + interval '1 month' and (e.left_on is null or e.left_on >= run)
    and exists (select 1 from public.staff_salaries s where s.employee_id = e.id and s.starts <= run));
  delete from public.payslips p where p.month = run and p.employee_id <> all (people);
  insert into public.payslips (month, employee_id) select run, one from unnest(people) one on conflict (month, employee_id) do nothing;
  for slip in select p.id from public.payslips p where p.month = run loop perform app.work_out(slip); end loop;
end $$;
revoke execute on function app.fill_payroll(date) from public, anon, authenticated;

-- Locks the month and says where it stands, so that two people cannot move it at once.
create function app.payroll_status(run date) returns text
language sql volatile security definer set search_path = ''
as $$ select r.status from public.payroll_runs r where r.month = run for update $$;
revoke execute on function app.payroll_status(date) from public, anon, authenticated;

-- Starts a month, or works out a draft again from the staff records.
create function public.prepare_payroll(run date) returns void
language plpgsql security definer set search_path = ''
as $$
declare state text;
begin
  perform app.require_hr();
  perform pg_advisory_xact_lock(hashtext('payroll'));
  state := app.payroll_status(run);
  if state is null then
    if run > app.school_today() then raise exception 'This month has not begun' using errcode = 'PY004'; end if;
    -- One after the other, so that advances and salaries always follow from a finished month.
    if exists (select 1 from public.payroll_runs r where r.status <> 'Approved' or r.month > run) then raise exception 'Another month comes first' using errcode = 'PY004'; end if;
    insert into public.payroll_runs (month, prepared_by) values (run, auth.uid());
  elsif state <> 'Draft' then raise exception 'This month is not a draft' using errcode = 'PY005';
  end if;
  perform app.fill_payroll(run);
end $$;

create function public.change_payslip(slip uuid, unpaid numeric, more jsonb, less jsonb, remark text) returns void
language plpgsql security definer set search_path = ''
as $$
declare p public.payslips;
begin
  perform app.require_hr();
  select * into p from public.payslips x where x.id = slip;
  if not found then raise exception 'No such payslip' using errcode = 'P0002'; end if;
  perform app.check_employee(p.employee_id);
  if app.payroll_status(p.month) <> 'Draft' then raise exception 'This month is not a draft' using errcode = 'PY005'; end if;
  update public.payslips set unpaid_days = unpaid, extras = more, cuts = less, note = nullif(trim(remark), '') where id = slip;
  perform app.work_out(slip);
end $$;

create function public.submit_payroll(run date, seen bigint) returns void
language plpgsql security definer set search_path = ''
as $$
begin
  perform app.require_hr();
  if app.payroll_status(run) is distinct from 'Draft' then raise exception 'This month is not a draft' using errcode = 'PY005'; end if;
  perform app.fill_payroll(run);
  if not exists (select 1 from public.payslips p where p.month = run) then raise exception 'Nobody is on this payroll' using errcode = 'PY006'; end if;
  if exists (select 1 from public.payslips p where p.month = run and p.net < 0) then raise exception 'More is held back than earned' using errcode = 'PY007'; end if;
  -- A record may have changed since the page was opened.
  if seen is distinct from (select sum(p.net) from public.payslips p where p.month = run) then raise exception 'The figures have changed' using errcode = 'PY008'; end if;
  update public.payroll_runs set status = 'Submitted', submitted_by = auth.uid(), submitted_at = now(), reply = null where month = run;
end $$;

create function public.approve_payroll(run date, seen bigint) returns void
language plpgsql security definer set search_path = ''
as $$
begin
  perform app.require_super_admin();
  if app.payroll_status(run) is distinct from 'Submitted' then raise exception 'This month is not waiting for approval' using errcode = 'PY005'; end if;
  if seen is distinct from (select sum(p.net) from public.payslips p where p.month = run) then raise exception 'The figures have changed' using errcode = 'PY008'; end if;
  update public.payroll_runs set status = 'Approved', approved_by = auth.uid(), approved_at = now() where month = run;
end $$;

-- Back to a draft: HR takes back what was not decided, and the super admin sends it back or opens an approved month that nobody was paid for.
create function public.reopen_payroll(run date, answer text) returns void
language plpgsql security definer set search_path = ''
as $$
declare state text;
begin
  perform app.require_hr();
  perform pg_advisory_xact_lock(hashtext('payroll'));
  state := app.payroll_status(run);
  if state is null or state = 'Draft' then raise exception 'This month is a draft' using errcode = 'PY005'; end if;
  if state = 'Approved' then
    perform app.require_super_admin();
    if exists (select 1 from public.payslips p where p.month = run and p.payment_id is not null) or exists (select 1 from public.payroll_runs r where r.month > run) then
      raise exception 'Salaries are paid, or a later month has begun' using errcode = 'PY009';
    end if;
  end if;
  update public.payroll_runs set status = 'Draft', submitted_by = null, submitted_at = null, approved_by = null, approved_at = null, reply = nullif(trim(answer), '') where month = run;
end $$;

create function public.delete_payroll(run date) returns void
language plpgsql security definer set search_path = ''
as $$
begin
  perform app.require_hr();
  if app.payroll_status(run) is distinct from 'Draft' then raise exception 'This month is not a draft' using errcode = 'PY005'; end if;
  delete from public.payroll_runs where month = run;
end $$;

-- Marks payslips as paid and enters the total as one expense, so that the money reports count it. The expense names nobody.
create function public.pay_salaries(new_id uuid, run date, slips uuid[], day date, way text, ref text) returns void
language plpgsql security definer set search_path = ''
as $$
declare total integer; people integer; given integer; spent uuid := gen_random_uuid();
begin
  perform app.require_hr();
  if app.payroll_status(run) is distinct from 'Approved' then raise exception 'This month is not approved' using errcode = 'PY005'; end if;
  if exists (select 1 from public.payroll_payments p where p.id = new_id) then return; end if;
  if day is null or day not between run and app.school_today() then raise exception 'Check the day' using errcode = '23514'; end if;
  select sum(p.net), count(*) into total, people from public.payslips p where p.month = run and p.id = any (slips) and p.payment_id is null and p.net > 0;
  if people = 0 or people <> cardinality(slips) then raise exception 'Some of these are paid already' using errcode = 'PY010'; end if;
  -- The same lock and the same numbers as add_expense.
  perform pg_advisory_xact_lock(hashtext('add_expense'));
  select coalesce(max(x.expense_no), 0) + 1 into given from public.expenses x;
  insert into public.expenses (id, expense_no, spent_on, category, paid_to, amount, paid_by, reference, note, entered_by)
    values (spent, given, day, 'Salaries', 'Staff', total, way, nullif(trim(ref), ''), 'Payroll of ' || to_char(run, 'FMMonth YYYY') || ', ' || people || case when people = 1 then ' person' else ' people' end, auth.uid());
  insert into public.payroll_payments (id, month, paid_on, method, reference, total, expense_id, paid_by) values (new_id, run, day, way, nullif(trim(ref), ''), total, spent, auth.uid());
  update public.payslips p set payment_id = new_id where p.month = run and p.id = any (slips);
end $$;

create function public.undo_salary_payment(payment uuid, reason text) returns void
language plpgsql security definer set search_path = ''
as $$
declare spent uuid;
begin
  perform app.require_super_admin();
  if coalesce(trim(reason), '') = '' then raise exception 'A reason is needed' using errcode = '23514'; end if;
  update public.payroll_payments p set undone_at = now(), undo_reason = trim(reason) where p.id = payment and p.undone_at is null returning p.expense_id into spent;
  if not found then raise exception 'No such payment, or already undone' using errcode = 'P0002'; end if;
  update public.payslips set payment_id = null where payment_id = payment;
  update public.expenses set removed_at = now(), removed_by = auth.uid(), remove_reason = trim(reason) where id = spent and removed_at is null;
end $$;

-- An expense made by the payroll follows the payroll, or the two would tell different stories.
create function app.keep_payroll_expense() returns trigger
language plpgsql security definer set search_path = ''
as $$
begin
  if exists (select 1 from public.payroll_payments p where p.expense_id = old.id and p.undone_at is null
    and (new.removed_at is not null or new.amount <> p.total or new.spent_on <> p.paid_on or new.category <> old.category)) then
    raise exception 'This expense belongs to the payroll' using errcode = 'PY001';
  end if;
  return new;
end $$;
revoke execute on function app.keep_payroll_expense() from public, anon, authenticated;
create trigger keep_payroll_expense before update on public.expenses for each row execute function app.keep_payroll_expense();

-- Every month with its totals, as one value.
create function public.payroll_summary() returns jsonb
language sql stable set search_path = ''
as $$
  select coalesce(jsonb_agg(jsonb_build_object('month', r.month, 'status', r.status, 'reply', r.reply, 'people', t.people, 'gross', t.gross, 'net', t.net, 'pf', t.pf, 'pf_employer', t.pf_employer, 'pt', t.pt,
    'teaching', t.teaching, 'unpaid', t.unpaid) order by r.month desc), '[]')
  from public.payroll_runs r cross join lateral (
    select count(*) as people, coalesce(sum(p.gross), 0) as gross, coalesce(sum(p.net), 0) as net, coalesce(sum(p.pf), 0) as pf, coalesce(sum(p.pf_employer), 0) as pf_employer, coalesce(sum(p.pt), 0) as pt,
      coalesce(sum(p.gross) filter (where p.person ->> 'kind' = 'Teaching'), 0) as teaching, count(*) filter (where p.payment_id is null and p.net > 0) as unpaid
    from public.payslips p where p.month = r.month
  ) t where (select app.has_role('super_admin', 'hr'))
$$;

-- Staff with the salary that counts today, and sign-ins that have no record yet.
create function public.staff_list() returns jsonb
language sql stable set search_path = ''
as $$
  select jsonb_build_object(
    'staff', (select coalesce(jsonb_agg(jsonb_build_object('id', e.id, 'no', e.employee_no, 'name', e.full_name, 'kind', e.kind, 'job', e.job_title, 'contract', e.contract, 'phone', e.phone, 'joined_on', e.joined_on, 'left_on', e.left_on,
        'bank', e.bank_account is not null and e.bank_ifsc is not null, 'salary', s.total) order by e.full_name, e.employee_no), '[]')
      from public.employees e left join lateral (
        select x.basic + x.da + coalesce((select sum((a ->> 'amount')::integer) from jsonb_array_elements(x.allowances) a), 0) as total
        from public.staff_salaries x where x.employee_id = e.id order by x.starts > app.school_today(), case when x.starts > app.school_today() then x.starts end, x.starts desc limit 1) s on true),
    'accounts', (select coalesce(jsonb_agg(jsonb_build_object('id', p.id, 'name', p.full_name, 'role', p.role, 'phone', p.phone) order by p.full_name), '[]')
      from public.profiles p where p.is_active and p.role in ('super_admin', 'accountant', 'teacher', 'hr') and not exists (select 1 from public.employees e where e.profile_id = p.id)))
  where (select app.has_role('super_admin', 'hr'))
$$;

revoke execute on function public.set_salary(uuid, date, integer, integer, jsonb, jsonb), public.delete_salary(uuid, date), public.advance_list(uuid), public.add_advance(uuid, uuid, date, integer, integer, text),
  public.change_advance(uuid, integer, boolean), public.set_payroll_settings(numeric, numeric, integer, jsonb, smallint), public.prepare_payroll(date), public.change_payslip(uuid, numeric, jsonb, jsonb, text),
  public.submit_payroll(date, bigint), public.approve_payroll(date, bigint), public.reopen_payroll(date, text), public.delete_payroll(date), public.pay_salaries(uuid, date, uuid[], date, text, text),
  public.undo_salary_payment(uuid, text), public.payroll_summary(), public.staff_list(), public.my_payslips() from public, anon;
grant execute on function public.set_salary(uuid, date, integer, integer, jsonb, jsonb), public.delete_salary(uuid, date), public.advance_list(uuid), public.add_advance(uuid, uuid, date, integer, integer, text),
  public.change_advance(uuid, integer, boolean), public.set_payroll_settings(numeric, numeric, integer, jsonb, smallint), public.prepare_payroll(date), public.change_payslip(uuid, numeric, jsonb, jsonb, text),
  public.submit_payroll(date, bigint), public.approve_payroll(date, bigint), public.reopen_payroll(date, text), public.delete_payroll(date), public.pay_salaries(uuid, date, uuid[], date, text, text),
  public.undo_salary_payment(uuid, text), public.payroll_summary(), public.staff_list(), public.my_payslips() to authenticated;

-- ---------------------------------------------------------------- Demo data
-- The functions of the demo data stay as they are and are called from new ones that add the staff.
alter function public.load_demo(jsonb, jsonb) rename to load_demo_school;
alter function public.load_demo_school(jsonb, jsonb) set schema app;
alter function public.clear_demo(uuid[]) rename to clear_demo_school;
alter function public.clear_demo_school(uuid[]) set schema app;
revoke execute on function app.load_demo_school(jsonb, jsonb), app.clear_demo_school(uuid[]) from public, anon, authenticated;

create function public.load_demo(accounts jsonb, files jsonb) returns void
language plpgsql security definer set search_path = ''
as $$
declare this_month date := date_trunc('month', app.school_today())::date; last_month date; person record; made uuid;
begin
  perform app.load_demo_school(accounts, files);
  last_month := (this_month - interval '1 month')::date;
  if accounts ->> 'hr' is not null then
    insert into public.profiles (id, full_name, phone, role, must_change_password) values ((accounts ->> 'hr')::uuid, 'Hemlata Roy (demo)', '10000 00111', 'hr', false);
  end if;
  -- Invented people never mix with a payroll that the school has begun.
  if exists (select 1 from public.employees) or exists (select 1 from public.payroll_runs) then return; end if;
  for person in select * from (values
    ('teacher1', 'Asha Devi (demo)', 'Teaching', 'Senior teacher', 24000), ('teacher2', 'Brojen Singh (demo)', 'Teaching', 'Teacher', 18000), ('teacher3', 'Catherine Lhing (demo)', 'Teaching', 'Teacher', 18500),
    ('teacher4', 'Deepak Sharma (demo)', 'Teaching', 'Teacher', 17000), ('teacher5', 'Elangbam Romola (demo)', 'Teaching', 'Teacher', 16500), ('office', 'Farida Begum (demo)', 'NonTeaching', 'Accountant', 15000),
    ('hr', 'Hemlata Roy (demo)', 'NonTeaching', 'HR officer', 16000), (null, 'Gopi Das (demo)', 'NonTeaching', 'Bus driver', 11000), (null, 'Ibeton Devi (demo)', 'NonTeaching', 'Cleaner', 8000), (null, 'Jiten Singh (demo)', 'NonTeaching', 'Guard', 9000)
  ) x(account, name, kind, job, basic) loop
    insert into public.employees (profile_id, full_name, kind, job_title, joined_on, phone, bank_name, bank_account, bank_ifsc, pf)
      values ((accounts ->> person.account)::uuid, person.name, person.kind, person.job, (last_month - interval '2 years')::date, '10000 00120', 'Demo Bank', lpad((person.basic * 7)::text, 12, '0'), 'DEMO0000001', person.basic >= 15000) returning id into made;
    insert into app.demo_items values ('employees', made);
    insert into public.staff_salaries (employee_id, starts, basic, da, allowances, set_by) values (made, (last_month - interval '1 year')::date, person.basic, 0, jsonb_build_array(jsonb_build_object('name', 'House rent', 'amount', person.basic / 10)), auth.uid());
    if person.job = 'Bus driver' then
      insert into public.staff_advances (id, employee_id, given_on, amount, monthly, note, created_by) values (gen_random_uuid(), made, last_month, 6000, 1000, 'Medical (demo)', auth.uid());
    end if;
  end loop;
  -- Last month is paid, and this month waits for HR.
  perform public.prepare_payroll(last_month);
  perform public.submit_payroll(last_month, (select sum(p.net) from public.payslips p where p.month = last_month));
  perform public.approve_payroll(last_month, (select sum(p.net) from public.payslips p where p.month = last_month));
  perform public.pay_salaries(gen_random_uuid(), last_month, array(select p.id from public.payslips p where p.month = last_month), this_month - 1, 'BankTransfer', 'DEMO');
  insert into app.demo_items select 'expenses', p.expense_id from public.payroll_payments p where p.month = last_month;
  perform public.prepare_payroll(this_month);
end $$;

create function public.clear_demo(also uuid[]) returns jsonb
language plpgsql security definer set search_path = ''
as $$
declare people uuid[]; months date[]; paid record; result jsonb;
begin
  perform app.require_super_admin();
  perform pg_advisory_xact_lock(hashtext('demo'));
  people := array(select d.id::uuid from app.demo_items d where d.kind = 'employees');
  months := array(select distinct p.month from public.payslips p where p.employee_id = any (people));
  delete from public.payslips where employee_id = any (people);
  -- A payment for real staff as well keeps their part.
  for paid in select p.id, p.expense_id, (select sum(s.net)::integer from public.payslips s where s.payment_id = p.id) as rest from public.payroll_payments p where p.month = any (months) and p.undone_at is null loop
    if paid.rest is null then
      delete from public.payroll_payments where id = paid.id;
      delete from public.expenses where id = paid.expense_id;
    else
      update public.payroll_payments set total = paid.rest where id = paid.id;
      update public.expenses set amount = paid.rest where id = paid.expense_id;
    end if;
  end loop;
  delete from public.payroll_runs r where r.month = any (months) and not exists (select 1 from public.payslips p where p.month = r.month);
  delete from public.staff_advances where employee_id = any (people);
  delete from public.employees where id = any (people);
  -- Real salaries that the demo HR marked as paid stay, in the name of the super admin.
  update public.expenses e set entered_by = auth.uid() where app.is_demo('profiles', e.entered_by::text) and not app.is_demo('expenses', e.id::text)
    and exists (select 1 from public.payroll_payments p where p.expense_id = e.id);
  result := app.clear_demo_school(also);
  delete from auth.users u where u.email = 'hr@demo.invalid' and not exists (select 1 from public.profiles p where p.id = u.id);
  return result;
end $$;
revoke execute on function public.load_demo(jsonb, jsonb), public.clear_demo(uuid[]) from public, anon;
grant execute on function public.load_demo(jsonb, jsonb), public.clear_demo(uuid[]) to authenticated;
