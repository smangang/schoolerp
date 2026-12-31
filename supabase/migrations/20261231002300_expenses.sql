-- What the school spends, next to the fees it takes in.
create table public.expenses (
  -- Chosen by the browser, so sending the same expense twice makes one.
  id uuid primary key,
  expense_no integer not null unique check (expense_no > 0),
  spent_on date not null check (spent_on >= '2000-01-01'),
  category text not null check (length(category) between 1 and 40),
  paid_to text not null check (length(paid_to) between 1 and 120),
  amount numeric(12, 2) not null check (amount > 0),
  -- Not payment_mode, which has no cheque and is about how parents pay.
  paid_by text not null check (paid_by in ('Cash', 'UPI', 'BankTransfer', 'Cheque')),
  reference text check (length(reference) between 1 and 60),
  note text check (length(note) between 1 and 500),
  bill_paths text[] not null default '{}' check (cardinality(bill_paths) <= 5),
  entered_by uuid not null references public.profiles (id) on delete restrict default auth.uid(),
  created_at timestamptz not null default now(),
  changed_by uuid references public.profiles (id) on delete restrict,
  changed_at timestamptz,
  removed_by uuid references public.profiles (id) on delete restrict,
  removed_at timestamptz,
  remove_reason text check (length(remove_reason) between 1 and 200),
  check ((removed_at is null) = (remove_reason is null))
);
create index expenses_spent_on_idx on public.expenses (spent_on);

create function app.tidy_expense() returns trigger
language plpgsql set search_path = ''
as $$
declare known text;
begin
  new.category := trim(new.category);
  new.paid_to := trim(new.paid_to);
  new.reference := nullif(trim(new.reference), '');
  new.note := nullif(trim(new.note), '');
  -- "repairs" joins "Repairs", so that one kind of expense has one total.
  select e.category into known from public.expenses e where lower(e.category) = lower(new.category) and e.id <> new.id order by e.expense_no limit 1;
  new.category := coalesce(known, new.category);
  if new.spent_on > app.school_today() then
    raise exception 'The date is in the future' using errcode = '23514';
  end if;
  if exists (select 1 from unnest(new.bill_paths) p where p is null or p !~ ('^' || new.id || '/[0-9a-f-]{36}\.(jpg|png|webp|pdf)$')) then
    raise exception 'A bill of another expense' using errcode = '23514';
  end if;
  return new;
end $$;
revoke execute on function app.tidy_expense() from public, anon, authenticated;
create trigger tidy_expense before insert or update on public.expenses for each row execute function app.tidy_expense();

-- The office reads. Everything is written by the functions below.
alter table public.expenses enable row level security;
revoke all on public.expenses from anon, authenticated;
grant select on public.expenses to authenticated;
create policy "office reads expenses" on public.expenses for select to authenticated
  using ((select app.has_role('super_admin', 'accountant')));

-- Returns the expense number.
create function public.add_expense(new_id uuid, day date, kind text, payee text, total numeric, method text, ref text, remark text, bills text[]) returns integer
language plpgsql security definer set search_path = ''
as $$
declare given integer;
begin
  perform app.require_office();
  -- One at a time, so the numbers have no gaps.
  perform pg_advisory_xact_lock(hashtext('add_expense'));
  select expense_no into given from public.expenses where id = new_id and entered_by = auth.uid();
  if found then return given; end if;
  select coalesce(max(expense_no), 0) + 1 into given from public.expenses;
  insert into public.expenses (id, expense_no, spent_on, category, paid_to, amount, paid_by, reference, note, bill_paths)
    values (new_id, given, day, kind, payee, total, method, ref, remark, coalesce(bills, '{}'));
  return given;
end $$;

-- The accountant can correct a slip on the day of entering it. After that only the super admin can.
create function public.change_expense(number integer, day date, kind text, payee text, total numeric, method text, ref text, remark text, bills text[]) returns void
language plpgsql security definer set search_path = ''
as $$
begin
  perform app.require_office();
  update public.expenses e set spent_on = day, category = kind, paid_to = payee, amount = total, paid_by = method, reference = ref, note = remark,
      bill_paths = coalesce(bills, '{}'), changed_by = auth.uid(), changed_at = now()
    where e.expense_no = number and e.removed_at is null
      and (app.has_role('super_admin') or (e.entered_by = auth.uid() and (e.created_at at time zone 'Asia/Kolkata')::date = app.school_today()));
  if not found then raise exception 'This expense can no longer be changed' using errcode = '42501'; end if;
end $$;

-- Like a receipt, an expense is never deleted. Removing keeps it on record and out of the totals.
create function public.remove_expense(number integer, reason text) returns void
language plpgsql security definer set search_path = ''
as $$
begin
  perform app.require_super_admin();
  if coalesce(trim(reason), '') = '' then raise exception 'A reason is needed' using errcode = '23514'; end if;
  update public.expenses set removed_at = now(), removed_by = auth.uid(), remove_reason = trim(reason) where expense_no = number and removed_at is null;
  if not found then raise exception 'No such expense, or already removed' using errcode = 'P0002'; end if;
end $$;

-- Expenses between two days, as one value because it can pass 1000 rows. Runs as the caller.
create function public.expense_list(from_day date, to_day date) returns jsonb
language sql stable set search_path = ''
as $$
  select coalesce(jsonb_agg(jsonb_build_object(
    'expense_no', e.expense_no, 'spent_on', e.spent_on, 'category', e.category, 'paid_to', e.paid_to, 'amount', e.amount, 'paid_by', e.paid_by,
    'reference', e.reference, 'note', e.note, 'bills', cardinality(e.bill_paths), 'removed', e.removed_at is not null
  ) order by e.spent_on desc, e.expense_no desc), '[]')
  from public.expenses e where e.spent_on between from_day and to_day
$$;

-- Fees taken and money spent in every month from one day's month to another's.
create function public.money_by_month(from_day date, to_day date) returns table (month text, fees numeric, spent numeric)
language sql stable set search_path = ''
as $$
  with months as (
    select m::date as first_day, (m + interval '1 month')::date as next_month
    from generate_series(date_trunc('month', from_day::timestamp), date_trunc('month', to_day::timestamp), interval '1 month') m
  )
  select to_char(m.first_day, 'YYYY-MM'),
    coalesce((select sum(r.total) from public.receipts r where r.cancelled_at is null
      and r.paid_at >= m.first_day::timestamp at time zone 'Asia/Kolkata' and r.paid_at < m.next_month::timestamp at time zone 'Asia/Kolkata'), 0),
    coalesce((select sum(e.amount) from public.expenses e where e.removed_at is null and e.spent_on >= m.first_day and e.spent_on < m.next_month), 0)
  from months m
  where (select app.has_role('super_admin', 'accountant'))
  order by m.first_day
$$;

create function public.expense_categories() returns setof text
language sql stable set search_path = ''
as $$ select distinct e.category from public.expenses e where e.removed_at is null order by 1 $$;

revoke execute on function public.add_expense(uuid, date, text, text, numeric, text, text, text, text[]),
  public.change_expense(integer, date, text, text, numeric, text, text, text, text[]), public.remove_expense(integer, text),
  public.expense_list(date, date), public.money_by_month(date, date), public.expense_categories() from public, anon;
grant execute on function public.add_expense(uuid, date, text, text, numeric, text, text, text, text[]),
  public.change_expense(integer, date, text, text, numeric, text, text, text, text[]), public.remove_expense(integer, text),
  public.expense_list(date, date), public.money_by_month(date, date), public.expense_categories() to authenticated;

-- Photos and PDFs of the bills. A file is stored first and then named in the expense.
insert into storage.buckets (id, name, public, file_size_limit) values ('expenses', 'expenses', false, 10485760) on conflict (id) do nothing;
create policy "office reads bills" on storage.objects for select to authenticated
  using (bucket_id = 'expenses' and (select app.has_role('super_admin', 'accountant')));
create policy "office adds bills" on storage.objects for insert to authenticated
  with check (bucket_id = 'expenses' and (select app.has_role('super_admin', 'accountant')));
-- Only a file that no expense names can go, so a bill cannot vanish from an entry that is closed.
create policy "office clears unused bills" on storage.objects for delete to authenticated
  using (bucket_id = 'expenses' and (select app.has_role('super_admin', 'accountant'))
    and not exists (select 1 from public.expenses e where objects.name = any (e.bill_paths)));
