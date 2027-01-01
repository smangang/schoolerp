-- Totals for the dashboards and the reports. Each function adds up inside the database, because the portal is handed
-- at most 1000 rows at a time and a year of attendance has far more.

-- Attendance by day and by section. Teachers get the sections they teach.
create function public.attendance_report(from_day date, to_day date) returns jsonb
language sql stable security definer set search_path = '' as $$
  with seen as (
    select sec.id, c.name as class_name, sec.section_name, c.sort_order
    from public.sections sec join public.classes c on c.id = sec.class_id
    where (select app.has_role('super_admin', 'accountant')) or app.teaches(c.id, sec.id)
  ), marks as (
    select a.date, a.section_id, count(*) filter (where a.status = 'Present') as present, count(*) filter (where a.status = 'Late') as late,
      count(*) filter (where a.status = 'Absent') as absent, count(*) filter (where a.status = 'Excused') as excused
    from public.attendance a join seen on seen.id = a.section_id
    where a.date between from_day and to_day group by a.date, a.section_id
  )
  select jsonb_build_object(
    'days', coalesce((
      select jsonb_agg(jsonb_build_object('day', d.date, 'present', d.present, 'late', d.late, 'absent', d.absent, 'excused', d.excused) order by d.date)
      from (select m.date, sum(m.present) as present, sum(m.late) as late, sum(m.absent) as absent, sum(m.excused) as excused from marks m group by m.date) d
    ), '[]'),
    'sections', coalesce((
      select jsonb_agg(jsonb_build_object('name', seen.class_name || ' ' || seen.section_name, 'class_name', seen.class_name, 'days', s.days,
        'present', s.present, 'late', s.late, 'absent', s.absent, 'excused', s.excused) order by seen.sort_order, seen.class_name, seen.section_name)
      from (select m.section_id, count(*) as days, sum(m.present) as present, sum(m.late) as late, sum(m.absent) as absent, sum(m.excused) as excused from marks m group by m.section_id) s
      join seen on seen.id = s.section_id
    ), '[]')
  )
$$;

-- What came in and what went out. Cancelled receipts and removed expenses do not count.
create function public.money_report(from_day date, to_day date) returns jsonb
language sql stable set search_path = '' as $$
  with taken as (
    select r.id, r.total, r.payment_mode, (r.paid_at at time zone 'Asia/Kolkata')::date as day from public.receipts r
    where r.cancelled_at is null and r.paid_at >= from_day::timestamp at time zone 'Asia/Kolkata' and r.paid_at < (to_day + 1)::timestamp at time zone 'Asia/Kolkata'
  ), spent as (
    select e.category, e.amount, e.spent_on from public.expenses e where e.removed_at is null and e.spent_on between from_day and to_day
  ), months as (
    select to_char(m, 'YYYY-MM') as month from generate_series(date_trunc('month', from_day::timestamp), date_trunc('month', to_day::timestamp), interval '1 month') m
  ), billed as (
    select i.amount_due, i.discount, i.amount_paid, i.balance from public.fee_invoices i where i.due_date between from_day and to_day
  )
  select jsonb_build_object(
    'receipts', (select count(*) from taken),
    'months', (select jsonb_agg(jsonb_build_object('month', m.month,
      'fees', coalesce((select sum(t.total) from taken t where to_char(t.day, 'YYYY-MM') = m.month), 0),
      'spent', coalesce((select sum(s.amount) from spent s where to_char(s.spent_on, 'YYYY-MM') = m.month), 0)) order by m.month) from months m),
    'modes', coalesce((select jsonb_agg(jsonb_build_object('name', g.payment_mode, 'total', g.total) order by g.payment_mode)
      from (select t.payment_mode, sum(t.total) as total from taken t group by t.payment_mode) g), '[]'),
    'heads', coalesce((select jsonb_agg(jsonb_build_object('name', g.title, 'total', g.total) order by g.total desc, g.title) from (
      select min(i.title) as title, sum(x.amount_paid) as total from taken t join public.transactions x on x.receipt_id = t.id join public.fee_invoices i on i.id = x.invoice_id group by lower(i.title)
    ) g), '[]'),
    'categories', coalesce((select jsonb_agg(jsonb_build_object('name', g.category, 'total', g.total) order by g.total desc, g.category)
      from (select min(s.category) as category, sum(s.amount) as total from spent s group by lower(s.category)) g), '[]'),
    'billed', (select jsonb_build_object('due', coalesce(sum(b.amount_due), 0), 'discount', coalesce(sum(b.discount), 0), 'paid', coalesce(sum(b.amount_paid), 0), 'balance', coalesce(sum(b.balance), 0)) from billed b)
  ) where (select app.has_role('super_admin', 'accountant'))
$$;

-- What is owed today, by class and by how long it has been overdue.
create function public.dues_report() returns jsonb
language sql stable set search_path = '' as $$
  select jsonb_build_object(
    'classes', coalesce((
      select jsonb_agg(jsonb_build_object('name', g.name, 'students', g.students, 'balance', g.balance, 'overdue', g.overdue) order by g.sort_order, g.name) from (
        select c.name, c.sort_order, count(*) as students, sum(a.balance) as balance, sum(a.overdue) as overdue
        from public.fee_accounts a join public.classes c on c.id = a.class_id where a.balance > 0 group by c.id, c.name, c.sort_order
      ) g
    ), '[]'),
    'ages', (
      select jsonb_build_object(
        'not_due', coalesce(sum(i.balance) filter (where i.due_date >= app.school_today()), 0),
        'month', coalesce(sum(i.balance) filter (where app.school_today() - i.due_date between 1 and 30), 0),
        'quarter', coalesce(sum(i.balance) filter (where app.school_today() - i.due_date between 31 and 90), 0),
        'older', coalesce(sum(i.balance) filter (where app.school_today() - i.due_date > 90), 0))
      from public.fee_invoices i where i.balance > 0
    )
  ) where (select app.has_role('super_admin', 'accountant'))
$$;

-- The students of today, and what changed between the two days.
create function public.students_report(from_day date, to_day date) returns jsonb
language sql stable set search_path = '' as $$
  select jsonb_build_object(
    'classes', coalesce((
      select jsonb_agg(jsonb_build_object('name', g.name, 'sections', g.sections, 'boys', g.boys, 'girls', g.girls, 'other', g.other) order by g.sort_order, g.name) from (
        select c.name, c.sort_order, count(distinct s.section_id) as sections, count(*) filter (where s.gender = 'Male') as boys,
          count(*) filter (where s.gender = 'Female') as girls, count(*) filter (where s.gender = 'Other' or s.gender is null) as other
        from public.students s join public.classes c on c.id = s.class_id where s.status = 'Active' group by c.id, c.name, c.sort_order
      ) g
    ), '[]'),
    'admissions', coalesce((
      select jsonb_object_agg(g.status, g.n) from (
        select a.status, count(*) as n from public.admissions a
        where a.created_at >= from_day::timestamp at time zone 'Asia/Kolkata' and a.created_at < (to_day + 1)::timestamp at time zone 'Asia/Kolkata' group by a.status
      ) g
    ), '{}'),
    'left', (select count(*) from public.certificates t where t.type = 'TC' and t.cancelled_at is null and t.issued_date between from_day and to_day)
  ) where (select app.has_role('super_admin', 'accountant'))
$$;

-- Exams whose results were published between the two days, newest first. Teachers get the sections they teach.
-- Names of students are left out, so this can be shown at a meeting.
create function public.exam_report(from_day date, to_day date, most integer default 20) returns jsonb
language sql stable security definer set search_path = '' as $$
  with places as (
    select distinct p.exam_id, c.id as class_id, c.name as class_name, c.sort_order, sec.id as section_id, sec.section_name
    from public.exam_papers p join public.subjects sub on sub.id = p.subject_id join public.classes c on c.id = sub.class_id join public.sections sec on sec.class_id = c.id
    where (select app.has_role('super_admin', 'accountant')) or app.teaches(c.id, sec.id)
  ), chosen as (
    -- Chosen first, because adding up an exam takes far longer than finding it.
    select e.* from public.exams e
    where e.results_published and (e.published_at at time zone 'Asia/Kolkata')::date between from_day and to_day and exists (select 1 from places p where p.exam_id = e.id)
    order by e.published_at desc limit least(greatest(most, 1), 20)
  ), sheets as materialized (
    select e.id as exam_id, p.class_name, p.sort_order, p.section_name, app.exam_sheet(e.id, p.section_id) as sheet
    from chosen e join places p on p.exam_id = e.id
  ), lines as (
    select s.exam_id, s.class_name, s.sort_order, s.section_name, (l ->> 'missing')::integer as missing, (l ->> 'passed')::boolean as passed, l -> 'marks' as marks,
      (l ->> 'total')::numeric * 100 / nullif((l ->> 'maximum')::numeric, 0) as score
    from sheets s cross join lateral jsonb_array_elements(s.sheet -> 'students') l
  )
  select coalesce(jsonb_agg(x.exam order by x.published_at desc), '[]') from (
    select e.published_at, jsonb_build_object('id', e.id, 'name', e.name, 'term', e.term, 'published_at', e.published_at, 'pass_percent', e.pass_percent,
      'sections', (
        select jsonb_agg(jsonb_build_object('name', g.class_name || ' ' || g.section_name, 'class_name', g.class_name, 'students', g.students, 'complete', g.complete, 'passed', g.passed,
          'average', g.average, 'best', g.best) order by g.sort_order, g.class_name, g.section_name) from (
          select l.class_name, l.sort_order, l.section_name, count(*) as students, count(l.score) filter (where l.missing = 0) as complete,
            count(*) filter (where l.missing = 0 and l.score is not null and l.passed) as passed,
            round(avg(l.score) filter (where l.missing = 0), 1) as average, round(max(l.score) filter (where l.missing = 0), 1) as best
          from lines l where l.exam_id = e.id group by l.class_name, l.sort_order, l.section_name
        ) g
      ),
      'subjects', coalesce((
        select jsonb_agg(jsonb_build_object('name', g.name, 'average', g.average) order by g.name) from (
          select u.name || case when u.type = 'Practical' then ' (practical)' else '' end as name, round(avg(coalesce((m.value ->> 'marks')::numeric, 0) * 100 / p.max_marks), 1) as average
          from lines l cross join lateral jsonb_each(l.marks) m
          join public.exam_papers p on p.exam_id = e.id and p.subject_id = m.key::uuid join public.subjects u on u.id = p.subject_id
          where l.exam_id = e.id and m.value ->> 'status' <> 'Exempt' group by 1
        ) g
      ), '[]'),
      'grades', coalesce((
        select jsonb_agg(jsonb_build_object('name', g.grade, 'students', (
          select count(*) from lines l where l.exam_id = e.id and l.missing = 0 and l.score >= g.lowest and (g.next is null or l.score < g.next)
        )) order by g.lowest desc) from (
          select q ->> 'grade' as grade, (q ->> 'from')::numeric as lowest, lead((q ->> 'from')::numeric) over (order by (q ->> 'from')::numeric) as next
          from jsonb_array_elements(e.grades) q
        ) g
      ), '[]')
    ) as exam
    from chosen e where exists (select 1 from lines l where l.exam_id = e.id)
  ) x
$$;

revoke execute on function public.attendance_report(date, date), public.money_report(date, date), public.dues_report(), public.students_report(date, date), public.exam_report(date, date, integer) from public, anon, authenticated;
grant execute on function public.attendance_report(date, date), public.money_report(date, date), public.dues_report(), public.students_report(date, date), public.exam_report(date, date, integer) to authenticated;
