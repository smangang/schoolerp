-- Invented records for trying everything out, and the way to take them all out again.
-- They live in classes of their own. Whatever load_demo adds is noted here, and clear_demo removes what is noted,
-- with everything that hangs on it, and nothing else.
create table app.demo_items (
  kind text not null,
  id text not null,
  primary key (kind, id)
);
revoke all on app.demo_items from public, anon, authenticated;
alter table app.demo_items enable row level security;

create function app.is_demo(item_kind text, item text) returns boolean
language sql stable security definer set search_path = ''
as $$ select exists (select 1 from app.demo_items d where d.kind = item_kind and d.id = item) $$;
revoke execute on function app.is_demo(text, text) from public, anon;
grant execute on function app.is_demo(text, text) to authenticated;

-- Real money (an open order) for an invented child could not be taken out again.
create function app.no_demo_payment() returns trigger
language plpgsql set search_path = ''
as $$
begin
  if app.is_demo('students', new.student_id::text) then raise exception 'No online payments for a demo student' using errcode = 'DM002'; end if;
  return new;
end $$;
alter function app.no_demo_payment() security definer;
revoke execute on function app.no_demo_payment() from public, anon, authenticated;
create trigger no_demo_payment before insert on public.online_payments for each row when (new.status = 'Open') execute function app.no_demo_payment();

-- accounts: {"teacher1": id, ..., "office": id, "parent1": id, ..., "student1": id, ...} of sign-ins without a profile.
-- files: the ids of the records that have files, and the paths of these.
create function public.load_demo(accounts jsonb, files jsonb) returns void
language plpgsql security definer set search_path = ''
as $$
declare
  me uuid := auth.uid(); this_day date := app.school_today(); first_day date; year uuid; other uuid; made uuid; lesson record; child record; bill record; n integer; i integer;
  teachers uuid[] := array(select (accounts ->> ('teacher' || g))::uuid from generate_series(1, 5) g);
  parents uuid[] := array(select (accounts ->> ('parent' || g))::uuid from generate_series(1, 4) g);
  office uuid := (accounts ->> 'office')::uuid;
  subject_names text[] := array['English', 'Mathematics', 'Science', 'Social studies', 'Hindi', 'Computer'];
  names text[] := array['Anita Devi', 'Bikash Singh', 'Chanu Linthoi', 'David Haokip', 'Esther Kim', 'Faizal Khan', 'Geeta Sharma', 'Henry Mao', 'Ibemhal Devi', 'James Kipgen',
    'Kavita Das', 'Lalit Kumar', 'Memcha Chanu', 'Naobi Singh', 'Ojit Meitei', 'Priya Gurung', 'Rahul Roy', 'Sanatomba Singh', 'Thoibi Devi', 'Uttam Nath',
    'Victor Panmei', 'Wahida Begum', 'Yaiphabi Chanu', 'Zorin Hmar', 'Arun Thapa', 'Bina Rani', 'Chaoba Singh', 'Diana Kamei', 'Eshan Ali', 'Fancy Devi',
    'Gopal Sharma', 'Hema Chanu', 'Irom Tomba', 'Jenny Vaiphei', 'Kiran Bora', 'Leima Devi', 'Mohan Singh', 'Nungshi Chanu', 'Prem Rai', 'Rita Devi'];
  sec uuid[]; klass uuid[]; lesson_no smallint[]; leave_day date; upcoming date; months date[]; given integer; questions jsonb; exam1 uuid := gen_random_uuid(); exam2 uuid := gen_random_uuid(); meeting uuid := gen_random_uuid();
begin
  perform app.require_super_admin();
  perform pg_advisory_xact_lock(hashtext('demo'));
  if exists (select 1 from app.demo_items) then raise exception 'The demo data is there already' using errcode = 'DM003'; end if;

  -- People
  insert into public.profiles (id, full_name, phone, role, must_change_password)
    select teachers[g], (array['Asha Devi', 'Brojen Singh', 'Catherine Lhing', 'Deepak Sharma', 'Elangbam Romola'])[g] || ' (demo)', '10000 0010' || g, 'teacher'::public.app_role, false from generate_series(1, 5) g
    union all select office, 'Farida Begum (demo)', '10000 00110', 'accountant', false
    union all select parents[g], (array['Ram Singh', 'Mary Haokip', 'Suresh Kumar', 'Ningol Devi'])[g] || ' (demo)', '100000000' || g, 'parent', false from generate_series(1, 4) g;
  insert into app.demo_items select 'profiles', x.value from jsonb_each_text(accounts) x;

  -- School year: the school's own, or one that goes again
  select y.id, y.start_date into year, first_day from public.academic_years y where y.is_current;
  if year is null then
    first_day := make_date(extract(year from this_day)::integer - case when extract(month from this_day) < 4 then 1 else 0 end, 4, 1);
    insert into public.academic_years (name, start_date, end_date, is_current) values ('Demo year', first_day, first_day + interval '1 year' - interval '1 day', true) returning id into year;
    insert into app.demo_items values ('academic_years', year);
  end if;
  if app.next_year() is null then
    insert into public.academic_years (name, start_date, end_date)
      select 'Demo next year', y.end_date + 1, y.end_date + interval '1 year' from public.academic_years y where y.id = year returning id into other;
    insert into app.demo_items values ('academic_years', other);
  end if;

  -- Classes. Below the school's own, so that the plan for the next school year moves no real class into them.
  select coalesce(min(c.sort_order), 1) - 4 into n from public.classes c;
  for i in 1..3 loop
    insert into public.classes (name, sort_order) values ('Demo Class ' || i, n + i) returning id into made;
    klass := klass || made;
    insert into public.subjects (class_id, name, code, teacher_id, type)
      select made, s.name, upper(left(s.name, 3)) || i, teachers[least(s.at, 5)], case when s.name = 'Computer' then 'Practical' else 'Theory' end::public.subject_type from unnest(subject_names) with ordinality s(name, at);
  end loop;
  insert into app.demo_items select 'classes', c from unnest(klass) c;
  for i in 1..4 loop
    insert into public.sections (class_id, section_name, class_teacher_id, capacity) values (klass[greatest(1, i - 1)], case i when 2 then 'B' else 'A' end, teachers[i], 30) returning id into made;
    sec := sec || made;
  end loop;

  -- Students, ten in a section. The first and the eleventh are brother and sister. Nobody can be reached by these numbers, and no message is tried.
  insert into public.students (id, full_name, admission_no, roll_no, class_id, section_id, dob, gender, blood_group, address, guardian_name, guardian_phone, guardian_email, photo_path, whatsapp_off)
    select coalesce((files -> 'students' -> (g - 1) ->> 'id')::uuid, gen_random_uuid()), names[g], 'DEMO-' || lpad(g::text, 3, '0'), (g - 1) % 10 + 1, s.class_id, s.id,
      this_day - (case s.class_id when klass[1] then 6 when klass[2] then 7 else 8 end * 365 + g * 7), case when g % 2 = 1 then 'Female' else 'Male' end::public.gender,
      (array['O+', 'A+', 'B+', 'AB+', 'O-', 'B-'])[g % 6 + 1], g || ', Demo Road, Imphal West, 795001',
      case when g in (1, 11) then 'Ram Singh (demo)' when g = 2 then 'Mary Haokip (demo)' when g = 3 then 'Suresh Kumar (demo)' when g = 4 then 'Ningol Devi (demo)' else 'Parent of ' || names[g] end,
      '1000000' || lpad((case g when 11 then 1 else case when g <= 4 then g else 200 + g end end)::text, 3, '0'), 'parent' || g || '@demo.invalid', files -> 'students' -> (g - 1) ->> 'path', true
    from generate_series(1, 40) g join public.sections s on s.id = sec[(g - 1) / 10 + 1];
  insert into app.demo_items select 'students', s.id from public.students s where s.class_id = any (klass);
  insert into public.student_parents (parent_profile_id, student_id, relationship, is_primary_contact)
    select parents[x.p], s.id, x.r, true from (values (1, 1, 'Father'), (1, 11, 'Father'), (2, 2, 'Mother'), (3, 3, 'Father'), (4, 4, 'Mother')) x(p, g, r) join public.students s on s.admission_no = 'DEMO-' || lpad(x.g::text, 3, '0');
  for i in 1..2 loop
    insert into public.profiles (id, full_name, role, must_change_password) values ((accounts ->> ('student' || i))::uuid, names[i], 'student', false);
    update public.students set profile_id = (accounts ->> ('student' || i))::uuid where admission_no = 'DEMO-00' || i;
  end loop;

  -- Period times, only if the school has none
  if not exists (select 1 from public.periods) then
    insert into public.periods select g, '09:00'::time + make_interval(mins => (g - 1) * 45 + case when g > 3 then 30 else 0 end), '09:40'::time + make_interval(mins => (g - 1) * 45 + case when g > 3 then 30 else 0 end) from generate_series(1, 6) g;
    insert into app.demo_items select 'periods', p.period_no from public.periods p;
  end if;
  select array_agg(p.period_no order by p.period_no) into lesson_no from (select period_no from public.periods order by period_no limit 6) p;
  -- Four sections and five teachers, so in every period one teacher is free.
  insert into public.timetables (class_id, section_id, day_of_week, period_no, subject_id, teacher_id, room_no)
    select s.class_id, s.id, d, lesson_no[p], u.id, teachers[t.at], 'Demo room ' || x
    from generate_series(1, 4) x join public.sections s on s.id = sec[x] cross join generate_series(1, 6) d cross join generate_series(1, cardinality(lesson_no)) p
    cross join lateral (select (p + x - 1) % 5 + 1 as at) t
    join public.subjects u on u.class_id = s.class_id and u.name = subject_names[case when t.at = 5 and d % 2 = 0 then 6 else t.at end];

  -- Holidays that do not touch the school's own
  with added as (
    insert into public.holidays (name, starts, ends, staff_off) values ('Founder''s Day (demo)', this_day + 12, this_day + 12, true), ('Short break (demo)', this_day + 25, this_day + 27, false), ('Festival (demo)', this_day - 20, this_day - 20, true)
    on conflict do nothing returning id
  ) insert into app.demo_items select 'holidays', a.id from added a;

  -- Attendance of the last 30 days. Today the last section is not marked yet.
  insert into public.attendance (student_id, date, status)
    select s.id, d::date, case when h.v < 5 then 'Absent' when h.v < 8 then 'Late' when h.v < 10 then 'Excused' else 'Present' end::public.attendance_status
    from public.students s cross join generate_series(greatest(this_day - 30, first_day)::timestamp, this_day::timestamp, interval '1 day') d
    cross join lateral (select abs(hashtext(s.admission_no || d::date)) % 100 as v) h
    where s.class_id = any (klass) and extract(isodow from d) < 7 and not app.is_holiday(d::date) and not (d::date = this_day and s.section_id = sec[4]);

  -- Leave, and a substitute for a teacher who is away
  select d::date into leave_day from generate_series(this_day::timestamp, (this_day + 20)::timestamp, interval '1 day') d where extract(isodow from d) < 7 and not app.is_holiday(d::date) order by d limit 1;
  insert into public.staff_leave (id, staff_id, kind, starts, ends, reason, status, decided_by, decided_at, reply) values
    (gen_random_uuid(), teachers[4], 'Medical', leave_day, leave_day, 'Visit to the hospital', 'Approved', me, now(), 'Get well soon.'),
    (gen_random_uuid(), teachers[2], 'Casual', leave_day + 5, leave_day + 6, 'A wedding in the family', 'Pending', null, null, null),
    (gen_random_uuid(), office, 'Earned', leave_day + 8, leave_day + 12, 'Travel', 'Declined', me, now(), 'The fees are due in that week.');
  for lesson in select * from public.timetables t where t.teacher_id = teachers[4] and t.day_of_week = extract(isodow from leave_day) order by t.period_no limit 1 loop
    insert into public.substitutions (day, section_id, period_no, subject_id, absent_id, teacher_id)
      select leave_day, lesson.section_id, lesson.period_no, lesson.subject_id, teachers[4], x from unnest(teachers) x
      where x <> teachers[4] and not exists (select 1 from public.timetables t where t.teacher_id = x and t.day_of_week = lesson.day_of_week and t.period_no = lesson.period_no) limit 1;
  end loop;

  -- Fees: what each class pays, the bills of up to four months, and payments
  insert into public.fee_structures (academic_year_id, class_id, fee_head, amount, frequency, due_day, optional)
    select year, klass[g], f.head, f.amount + f.more * g, f.often::public.fee_frequency, f.due, f.extra
    from generate_series(1, 3) g cross join (values ('Tuition', 1000, 200, 'Monthly', 10, false), ('Annual charges', 2500, 0, 'Annual', 15, false), ('School bus', 600, 0, 'Monthly', 10, true)) f(head, amount, more, often, due, extra);
  insert into public.student_fees (student_id, fee_structure_id, amount, note)
    select s.id, f.id, case when s.roll_no = 1 then 450 else f.amount end, case when s.roll_no = 1 then 'Short distance' end from public.students s join public.fee_structures f on f.class_id = s.class_id and f.academic_year_id = year and f.optional
    where s.class_id = any (klass) and s.roll_no in (1, 4, 7);
  select array_agg(m::date order by m) into months from generate_series(greatest(date_trunc('month', this_day::timestamp) - interval '3 months', date_trunc('month', first_day::timestamp)), date_trunc('month', this_day::timestamp), interval '1 month') m;
  insert into public.fee_invoices (student_id, fee_structure_id, title, frequency, month_year, amount_due, due_date, discount, note)
    select s.id, f.id, f.fee_head, f.frequency, to_char(m, 'YYYY-MM'), coalesce(own.amount, f.amount), m + f.due_day - 1,
      case when f.fee_head = 'Annual charges' and s.roll_no = 2 then 500 else 0 end, case when f.fee_head = 'Annual charges' and s.roll_no = 2 then 'Two children at the school' end
    from public.students s join public.fee_structures f on f.class_id = s.class_id and f.academic_year_id = year left join public.student_fees own on own.student_id = s.id and own.fee_structure_id = f.id
    cross join unnest(months) m where s.class_id = any (klass) and (own.student_id is not null or not f.optional) and (f.frequency = 'Monthly' or m = months[1]);
  insert into public.fee_invoices (student_id, title, amount_due, due_date) select s.id, 'School trip', 350, this_day + 10 from public.students s where s.class_id = klass[3];
  perform pg_advisory_xact_lock(hashtext('collect_fees'));
  -- Two of ten owe everything, one pays half, and a few have paid for this month too.
  for bill in
    select b.student_id, x.month, jsonb_agg(jsonb_build_object('bill', b.id, 'amount', case when s.roll_no = 4 and b.title = 'Tuition' then round(b.balance / 2) else b.balance end)) as parts, min(s.roll_no) as roll, min(s.admission_no) as no
    from public.fee_invoices b join public.students s on s.id = b.student_id cross join lateral (select to_date(b.month_year, 'YYYY-MM') as month) x
    where s.class_id = any (klass) and b.month_year is not null and s.roll_no not in (5, 9) and (x.month < months[cardinality(months)] or s.roll_no in (1, 2, 3, 6))
    group by b.student_id, x.month order by x.month, min(s.admission_no)
  loop
    made := gen_random_uuid(); n := abs(hashtext(bill.no || bill.month));
    given := app.write_receipt(made, bill.student_id, bill.parts, (case when bill.no = 'DEMO-001' and bill.month = months[cardinality(months)] then 'Razorpay' when n % 3 = 0 then 'UPI_Counter' when n % 7 = 0 then 'BankTransfer' else 'Cash' end)::public.payment_mode, case when n % 3 = 0 then 'UPI-' || n end);
    update public.receipts set paid_at = least(bill.month + make_interval(days => 2 + n % 9, hours => 5 + n % 5), now()), collected_by = office where id = made;
    if bill.no = 'DEMO-001' and bill.month = months[cardinality(months)] then
      insert into public.online_payments (student_id, parent_id, bills, amount, order_id, payment_id, status, receipt_id, paid_at)
        select bill.student_id, parents[1], bill.parts, r.total, 'demo_order', 'demo_payment', 'Paid', made, r.paid_at from public.receipts r where r.id = made;
    end if;
    if bill.no = 'DEMO-012' and bill.month = months[1] then perform public.cancel_receipt(given, 'Entered twice'); end if;
  end loop;

  -- Money spent, in the last three months
  perform pg_advisory_xact_lock(hashtext('add_expense'));
  for i in 1..12 loop
    made := case when i = 12 then (files -> 'expense' ->> 'id')::uuid else gen_random_uuid() end;
    perform public.add_expense(made, this_day - (12 - i) * 7, (array['Salaries', 'Electricity', 'Stationery', 'Repairs', 'Water', 'Cleaning'])[i % 6 + 1], (array['Staff', 'Power company', 'Book shop', 'Carpenter', 'Water supply', 'Cleaner'])[i % 6 + 1] || ' (demo)',
      case i % 6 when 0 then 18000 else 350 + i * 135 end, (array['Cash', 'UPI', 'BankTransfer', 'Cheque'])[i % 4 + 1], case when i % 4 = 3 then 'CH-' || i end, case when i % 3 = 0 then 'An example' end,
      case when i = 12 then array[files -> 'expense' ->> 'path'] else '{}' end);
    insert into app.demo_items values ('expenses', made);
  end loop;

  -- Exams: one with results, one that comes up
  upcoming := this_day + 14;
  insert into public.exams (id, academic_year_id, name, term) values (exam1, year, 'Demo half-yearly', 'Term 1'), (exam2, year, 'Demo final', 'Term 2');
  insert into app.demo_items values ('exams', exam1), ('exams', exam2);
  insert into public.exam_papers (exam_id, subject_id, max_marks, paper_date, start_time, end_time)
    select e.id, u.id, case when u.type = 'Practical' then 50 else 100 end, e.starts + array_position(subject_names, u.name), '10:00', '12:30' from public.subjects u cross join (values (exam1, this_day - 45), (exam2, upcoming)) e(id, starts) where u.class_id = any (klass);
  insert into public.exam_marks (exam_id, student_id, subject_id, status, marks_obtained)
    select p.exam_id, s.id, p.subject_id, case when s.roll_no = 8 and u.name = 'Hindi' then 'Absent' else 'Marked' end::public.mark_status,
      case when s.roll_no = 8 and u.name = 'Hindi' then null else round(p.max_marks * (case when s.roll_no = 9 then 20 else 45 end + abs(hashtext(s.admission_no || u.name)) % 50) / 100) end
    from public.exam_papers p join public.subjects u on u.id = p.subject_id join public.students s on s.class_id = u.class_id where p.exam_id = exam1;
  insert into public.exam_remarks (exam_id, student_id, body, written_by)
    select exam1, s.id, case when s.roll_no = 9 then 'Needs more practice at home.' else 'Good work. Keep it up.' end, teachers[1] from public.students s where s.section_id = sec[1];
  update public.exams set results_published = true where id = exam1;
  if not exists (select 1 from public.year_reports r where r.academic_year_id = year) then
    insert into public.year_reports (academic_year_id, pass_percent, show_rank, grades) select year, e.pass_percent, true, e.grades from public.exams e where e.id = exam1;
    insert into public.year_report_exams (exam_id, academic_year_id, weight) values (exam1, year, 40), (exam2, year, 60);
    insert into public.year_remarks (academic_year_id, student_id, body, written_by) select year, s.id, 'A cheerful and helpful child.', teachers[1] from public.students s where s.section_id = sec[1] and s.roll_no <= 3;
    insert into app.demo_items values ('year_reports', year);
  end if;

  -- Teachers' work
  insert into public.homework (id, class_id, section_id, subject_id, teacher_id, title, description, assigned_on, due_date, attachment_paths)
    select case when x.n = 1 then (files -> 'homework' ->> 'id')::uuid else gen_random_uuid() end, s.class_id, case when x.whole then null else s.id end, u.id, u.teacher_id, x.title, x.about, this_day + x.given, this_day + x.due,
      case when x.n = 1 then array[files -> 'homework' ->> 'path'] else '{}' end
    from (values (1, 1, 'English', 'Write about your house', 'One page with a drawing. Look at the picture first.', -1, 3, false), (2, 1, 'Mathematics', 'Sums on page 24', 'Numbers 1 to 10.', 0, 1, false), (3, 2, 'Science', 'Collect five leaves', 'Write the name of each tree.', -2, 4, false),
      (4, 3, 'Hindi', 'Learn the poem', null, -1, 5, true), (5, 4, 'Social studies', 'Draw a map of your village', 'Show the school and the market.', -3, 2, true), (6, 1, 'Science', 'Parts of a plant', 'Draw and label them.', -12, -8, false)) x(n, place, subject, title, about, given, due, whole)
    join public.sections s on s.id = sec[x.place] join public.subjects u on u.class_id = s.class_id and u.name = x.subject;
  questions := '[{"text": "What is 7 + 5?", "options": ["10", "11", "12", "13"], "answer": 2, "why": "7 + 3 makes 10, and 2 more make 12."}, {"text": "Which number is even?", "options": ["3", "8", "11"], "answer": 1, "why": "An even number can be shared by two."}, {"text": "How many sides has a triangle?", "options": ["3", "4"], "answer": 0, "why": ""}]';
  for i in 1..2 loop
    made := gen_random_uuid();
    insert into public.quizzes (id, class_id, section_id, subject_id, teacher_id, title, question_count, shared)
      select made, u.class_id, null, u.id, u.teacher_id, (array['Numbers and shapes', 'Numbers again (not shared yet)'])[i], 3, i = 1 from public.subjects u where u.class_id = klass[1] and u.name = 'Mathematics';
    insert into public.quiz_questions values (made, questions);
    if i = 1 then
      insert into public.quiz_attempts (id, quiz_id, student_id, answers, score, total, finished_at)
        select gen_random_uuid(), made, s.id, a.answers, app.quiz_score(questions, a.answers), 3, now() - interval '1 day' from public.students s cross join lateral (select array[2, s.roll_no % 3, 0]::smallint[] as answers) a where s.section_id = sec[1] and s.roll_no between 2 and 7;
      update public.quizzes set answered = true where id = made;
    end if;
  end loop;
  insert into public.student_remarks (id, student_id, author_id, body, shared)
    select gen_random_uuid(), s.id, teachers[1], x.body, x.shared from (values (1, 'Reads aloud with confidence.', true), (1, 'Has been tired in the mornings. Ask the parents.', false), (2, 'Helps others in the class.', true), (5, 'Often forgets the homework.', false)) x(roll, body, shared) join public.students s on s.section_id = sec[1] and s.roll_no = x.roll;

  -- Parent-teacher meeting with a few booked times
  insert into public.meetings (id, title, note, held_on, starts, ends, slot_minutes) values (meeting, 'Demo parent-teacher meeting', 'Please bring the report card.', this_day + 7, '10:00', '12:00', 10);
  insert into app.demo_items values ('meetings', meeting);
  insert into public.meeting_classes select meeting, c from unnest(klass) c;
  insert into public.meeting_bookings (meeting_id, teacher_id, starts, student_id, parent_id)
    select meeting, teachers[x.t], x.at::time, s.id, parents[x.p] from (values (1, 1, 1, '10:00'), (2, 1, 1, '10:10'), (1, 2, 2, '10:10'), (3, 3, 3, '10:30')) x(t, g, p, at) join public.students s on s.admission_no = 'DEMO-00' || x.g;

  -- Certificates
  for child in select s.*, c.name || ' ' || x.section_name as place from public.students s join public.classes c on c.id = s.class_id join public.sections x on x.id = s.section_id where s.admission_no in ('DEMO-003', 'DEMO-004', 'DEMO-040') loop
    perform public.issue_certificate(gen_random_uuid(), child.id, (case child.admission_no when 'DEMO-003' then 'Bonafide' when 'DEMO-004' then 'Character' else 'TC' end)::public.certificate_type,
      jsonb_build_object('name', child.full_name, 'admission_no', child.admission_no, 'class_name', child.place, 'guardian', child.guardian_name, 'dob', child.dob, 'year', (select y.name from public.academic_years y where y.id = year), 'studying', child.admission_no <> 'DEMO-040',
        'fields', case child.admission_no when 'DEMO-003' then '{"purpose": "opening a bank account"}'::jsonb when 'DEMO-004' then '{"conduct": "very good"}' else jsonb_build_object('last_class', child.place, 'conduct', 'Good', 'applied', this_day - 2, 'left', this_day, 'reason', 'Family moving to another place') end));
  end loop;

  -- What the list of WhatsApp messages looks like. None of these was sent.
  insert into public.outbound_queue (channel, recipient, student_id, day, kind, status, delivery, error, sent_at)
    select 'WhatsApp', '91' || s.guardian_phone, s.id, this_day - x.ago, x.kind, x.status::public.outbound_status, x.delivery, x.error, case when x.status = 'Sent' then now() - make_interval(days => x.ago) end
    from (values (1, 1, 'absence', 'Sent', 'read', null), (2, 2, 'absence', 'Sent', 'delivered', null), (5, 3, 'fees', 'Failed', null, 'An example: this number is not on WhatsApp')) x(roll, ago, kind, status, delivery, error) join public.students s on s.section_id = sec[1] and s.roll_no = x.roll;

  -- Applications
  with added as (
    insert into public.admissions (id, reference_no, applicant_name, applying_class_id, parent_name, phone, email, dob, gender, previous_school, address, status, office_note, documents_json, created_at)
      select case when x.n = 1 then (files -> 'admission' ->> 'id')::uuid else gen_random_uuid() end, 'DEMO-A' || x.n, x.name || ' (demo)', klass[x.n % 3 + 1], 'Parent of ' || x.name, '10000 0030' || x.n, 'apply' || x.n || '@demo.invalid', this_day - 2200 - x.n * 40, (case when x.n % 2 = 0 then 'Male' else 'Female' end)::public.gender, 'Little Flower School', 'Demo Lane ' || x.n, x.status::public.admission_status, x.note,
        case when x.n = 1 then files -> 'admission' -> 'documents' else '[]' end, now() - make_interval(days => x.n)
      from (values (1, 'Sonia Devi', 'Inquiry', null), (2, 'Tomba Singh', 'Inquiry', null), (3, 'Ulka Rai', 'Applied', 'Form is complete.'), (4, 'Vikram Das', 'Test_Scheduled', 'Test on Monday at 10.'), (5, 'Wangkhem Nganu', 'Approved', 'Place offered.'), (6, 'Yusuf Ali', 'Rejected', 'No seat left.')) x(n, name, status, note)
    returning id
  ) insert into app.demo_items select 'admissions', a.id from added a;

  -- Website. A banner only if the school shows none of its own.
  with added as (
    insert into public.cms_content (type, title, slug, body, media_paths, is_public, published_at, event_date)
      select x.type::public.cms_type, x.title, x.slug, x.body, case x.type when 'Gallery' then array(select jsonb_array_elements_text(files -> 'gallery')) when 'Banner' then array[files ->> 'banner'] else '{}' end, x.shown, case when x.shown then now() - make_interval(hours => x.ago) end, this_day + x.day
      from (values ('Notice', 'Demo: Winter uniform from Monday', 'demo-winter-uniform', 'All students come in the winter uniform from Monday.', true, 2, null::integer), ('Notice', 'Demo: Fees can be paid by UPI', 'demo-fees-by-upi', 'The office takes UPI, cash and bank transfer.', true, 30, null), ('Notice', 'Demo: A draft that visitors do not see', 'demo-draft', 'Not published.', false, 0, null),
        ('Event', 'Demo: Sports day', 'demo-sports-day', 'Races, tug of war and prizes. Parents are welcome.', true, 5, 18), ('Event', 'Demo: Science fair', 'demo-science-fair', 'Every class shows one experiment.', true, 6, 32),
        ('Gallery', 'Demo: Our school', 'demo-our-school', 'Pictures that show how an album looks.', true, 8, null), ('Banner', 'Demo banner', 'demo-banner', null, true, 1, null)) x(type, title, slug, body, shown, ago, day)
      where x.type <> 'Banner' or not exists (select 1 from public.cms_content c where c.type = 'Banner' and c.is_public)
    on conflict (slug) do nothing returning id
  ) insert into app.demo_items select 'cms_content', a.id from added a;

  -- Empty fields of the school details
  for lesson in select * from (values ('contact_address', 'Demo Road, Imphal West, Manipur 795001'), ('contact_phone', '10000 00000'), ('contact_email', 'office@demo.invalid'), ('affiliation', 'Demo: affiliated to CBSE, no. 0000000'), ('principal_name', 'Dr. L. Ibohal (demo)'),
    ('principal_message', 'Welcome to our school. This is an example of a message from the principal. Replace it under School, School details.'), ('school_logo_path', files ->> 'logo'), ('principal_photo_path', files ->> 'principal')) x(field, value) where x.value is not null
  loop
    execute format('update public.system_settings set %1$I = $1 where nullif(trim(%1$I), '''') is null', lesson.field) using lesson.value;
    get diagnostics n = row_count;
    if n > 0 then insert into app.demo_items values ('setting', lesson.field || '=' || lesson.value); end if;
  end loop;
  insert into app.demo_items values ('loaded', now());
  insert into app.demo_items select 'file', x from jsonb_array_elements_text(files -> 'all') x;
end $$;

-- Students added by hand to a demo class. They may be tests or real children, so the super admin has to say.
create function app.demo_guests() returns table (id uuid, name text)
language sql stable security definer set search_path = ''
as $$
  select s.id, s.full_name || ' (' || s.admission_no || ')' from public.students s
  where app.is_demo('classes', s.class_id::text) and not app.is_demo('students', s.id::text) order by 2
$$;
revoke execute on function app.demo_guests() from public, anon, authenticated;

create function public.demo_state() returns jsonb
language plpgsql stable security definer set search_path = ''
as $$
begin
  perform app.require_super_admin();
  return jsonb_build_object(
    'loaded_at', (select d.id from app.demo_items d where d.kind = 'loaded'),
    'guests', (select coalesce(jsonb_agg(to_jsonb(g)), '[]') from app.demo_guests() g),
    'accounts', (select coalesce(jsonb_agg(jsonb_build_object('id', p.id, 'name', p.full_name, 'role', p.role, 'email', u.email) order by p.role, u.email), '[]')
      from app.demo_items d join public.profiles p on p.id::text = d.id join auth.users u on u.id = p.id where d.kind = 'profiles')
  );
end $$;

-- Takes out the demo data and everything entered for it or by its people. Returns the files that nothing uses any more.
-- also: students added by hand to demo classes who are to go too. Any other such student stops the removal.
create function public.clear_demo(also uuid[]) returns jsonb
language plpgsql security definer set search_path = ''
as $$
declare kids uuid[]; klass uuid[]; people uuid[]; subs uuid[]; papers uuid[]; gone text[]; item record; one uuid; kept integer := 0;
begin
  perform app.require_super_admin();
  perform pg_advisory_xact_lock(hashtext('demo'));
  if exists (select 1 from app.demo_items) then
    -- Nobody moves a student into a demo class meanwhile.
    lock table public.students in share row exclusive mode;
    if exists (select 1 from app.demo_guests() g where g.id <> all (coalesce(also, '{}'))) then raise exception 'Students of the school are in demo classes' using errcode = 'DM001'; end if;
    select array_agg(d.id::uuid) filter (where d.kind = 'students'), array_agg(d.id::uuid) filter (where d.kind = 'classes'), array_agg(d.id::uuid) filter (where d.kind = 'profiles') into kids, klass, people from app.demo_items d;
    kids := coalesce(kids, '{}') || array(select g.id from app.demo_guests() g); klass := coalesce(klass, '{}'); people := coalesce(people, '{}');
    -- Accounts made while trying things out: of demo students, and of parents with no other child.
    people := people || array(select s.profile_id from public.students s where s.id = any (kids) and s.profile_id is not null and s.profile_id <> all (people))
      || array(select distinct l.parent_profile_id from public.student_parents l where l.student_id = any (kids) and l.parent_profile_id <> all (people)
        and not exists (select 1 from public.student_parents o where o.parent_profile_id = l.parent_profile_id and o.student_id <> all (kids)));
    subs := array(select s.id from public.subjects s where s.class_id = any (klass));
    gone := array(select d.id from app.demo_items d where d.kind = 'file')
      || array(select 'students/' || s.photo_path from public.students s where s.id = any (kids) and s.photo_path is not null)
      || array(select 'homework/' || f from public.homework h cross join unnest(h.attachment_paths) f where h.class_id = any (klass) or h.teacher_id = any (people))
      || array(select 'expenses/' || f from public.expenses e cross join unnest(e.bill_paths) f where app.is_demo('expenses', e.id::text) or e.entered_by = any (people))
      || array(select 'school-assets/' || f from public.cms_content c cross join unnest(c.media_paths) f where app.is_demo('cms_content', c.id::text))
      || array(select 'admissions/' || (f ->> 'path') from public.admissions a cross join jsonb_array_elements(a.documents_json) f where app.is_demo('admissions', a.id::text));

    -- Money
    delete from public.online_payments where student_id = any (kids);
    delete from public.transactions t using public.receipts r where r.id = t.receipt_id and r.student_id = any (kids);
    delete from public.receipts where student_id = any (kids);
    delete from public.fee_invoices where student_id = any (kids);
    delete from public.fee_structures where class_id = any (klass);
    delete from public.expenses e where app.is_demo('expenses', e.id::text) or e.entered_by = any (people);
    delete from public.certificates where student_id = any (kids);
    -- School work
    papers := array(select distinct p.exam_id from public.exam_papers p where p.subject_id = any (subs));
    delete from public.exam_marks where student_id = any (kids) or subject_id = any (subs) or exam_id in (select d.id::uuid from app.demo_items d where d.kind = 'exams');
    delete from public.exam_papers where subject_id = any (subs);
    delete from public.exams e where app.is_demo('exams', e.id::text) or (e.id = any (papers) and not exists (select 1 from public.exam_papers p where p.exam_id = e.id));
    delete from public.year_reports r where app.is_demo('year_reports', r.academic_year_id::text) and not exists (select 1 from public.year_report_exams x where x.academic_year_id = r.academic_year_id);
    delete from public.attendance where student_id = any (kids) or class_id = any (klass);
    delete from public.homework where class_id = any (klass) or teacher_id = any (people);
    delete from public.quizzes where class_id = any (klass) or teacher_id = any (people);
    delete from public.timetables where class_id = any (klass) or teacher_id = any (people);
    delete from public.student_remarks where author_id = any (people);
    papers := array(select m.meeting_id from public.meeting_classes m where m.class_id = any (klass));
    delete from public.meeting_classes where class_id = any (klass);
    delete from public.meetings m where app.is_demo('meetings', m.id::text) or (m.id = any (papers) and not exists (select 1 from public.meeting_classes c where c.meeting_id = m.id));
    -- Students and classes
    delete from public.students where id = any (kids);
    delete from public.subjects where class_id = any (klass);
    delete from public.sections where class_id = any (klass);
    delete from public.classes where id = any (klass);
    delete from public.admissions a where app.is_demo('admissions', a.id::text);
    delete from public.holidays h where app.is_demo('holidays', h.id::text);
    delete from public.cms_content c where app.is_demo('cms_content', c.id::text);
    -- What the school has taken into use stays.
    delete from public.periods p where app.is_demo('periods', p.period_no::text) and not exists (select 1 from public.timetables t where t.period_no = p.period_no);
    for item in select y.id from public.academic_years y where app.is_demo('academic_years', y.id::text) order by y.start_date desc loop
      begin
        delete from public.academic_years where id = item.id and not exists (select 1 from public.year_moves m where item.id in (m.from_year, m.to_year));
      exception when foreign_key_violation then null;
      end;
    end loop;
    for item in select split_part(d.id, '=', 1) as field, substr(d.id, strpos(d.id, '=') + 1) as value from app.demo_items d where d.kind = 'setting' loop
      execute format('update public.system_settings set %1$I = null where %1$I = $1', item.field) using item.value;
    end loop;
    -- People
    foreach one in array people loop
      begin
        delete from auth.users where id = one;
      exception when foreign_key_violation then
        -- Took a real fee or gave a real certificate, which must keep its name. The account can only not be used any more.
        kept := kept + 1;
        update public.profiles set is_active = false where id = one;
        update auth.users set email = 'old-' || one || '@demo.invalid' where id = one;
        -- The sign-in service looks for taken addresses here too.
        update auth.identities set identity_data = identity_data || jsonb_build_object('email', 'old-' || one || '@demo.invalid') where user_id = one;
        delete from auth.sessions where user_id = one;
      end;
    end loop;
    -- The API refuses to empty a table without a condition.
    delete from app.demo_items where true;
    gone := array(select distinct g from unnest(gone) g where not exists (select 1 from public.system_settings s where g in ('school-assets/' || s.school_logo_path, 'school-assets/' || s.principal_photo_path))
      and not exists (select 1 from public.cms_content c where g in (select 'school-assets/' || f from unnest(c.media_paths) f)));
  end if;
  -- Sign-ins left by a loading that broke off.
  delete from auth.users u where u.email ~ '^((teacher[1-5]|office)@demo|100000000[1-4]@mobile|demo-00[12]@student)\.invalid$' and not exists (select 1 from public.profiles p where p.id = u.id);
  return jsonb_build_object('files', to_jsonb(coalesce(gone, '{}')), 'kept', kept);
end $$;
revoke execute on function public.load_demo(jsonb, jsonb), public.demo_state(), public.clear_demo(uuid[]) from public, anon;
grant execute on function public.load_demo(jsonb, jsonb), public.demo_state(), public.clear_demo(uuid[]) to authenticated;

-- The next number follows the school's own students.
create or replace function public.latest_admission_no() returns text
language sql stable set search_path = ''
as $$
  select s.admission_no from public.students s where not app.is_demo('students', s.id::text)
  order by s.created_at desc, length(s.admission_no) desc, s.admission_no desc limit 1
$$;

-- Demo data does not tick anything off the setup checklist.
create or replace function public.setup_progress() returns jsonb
language sql stable set search_path = ''
as $$
  with used as (
    -- A class without sections is not in use.
    select c.id, c.name, c.sort_order from public.classes c where not app.is_demo('classes', c.id::text) and exists (select 1 from public.sections s where s.class_id = c.id)
  ), places as (
    select s.id, c.name || ' ' || s.section_name as name, s.class_teacher_id, c.sort_order from public.sections s join public.classes c on c.id = s.class_id where not app.is_demo('classes', c.id::text)
  ), year as (
    select y.id, y.start_date, y.end_date from public.academic_years y where y.is_current and not app.is_demo('academic_years', y.id::text)
  )
  select jsonb_build_object(
    'finished_at', g.setup_finished_at,
    'skipped', g.setup_skipped,
    'address', nullif(trim(g.contact_address), '') is not null and not app.is_demo('setting', 'contact_address=' || g.contact_address),
    'phone', nullif(trim(g.contact_phone), '') is not null and not app.is_demo('setting', 'contact_phone=' || g.contact_phone),
    'year', exists (select 1 from year),
    'sections', (select count(*) from places),
    'no_subjects', (select coalesce(jsonb_agg(u.name order by u.sort_order, u.name), '[]') from used u where not exists (select 1 from public.subjects x where x.class_id = u.id)),
    'teachers', (select count(*) from public.profiles p where p.role = 'teacher' and p.is_active and not app.is_demo('profiles', p.id::text)),
    'no_class_teacher', (select coalesce(jsonb_agg(p.name order by p.sort_order, p.name), '[]') from places p where p.class_teacher_id is null),
    'students', (select count(*) from public.students s where s.status = 'Active' and not app.is_demo('students', s.id::text)),
    'no_section', (select count(*) from public.students s where s.status = 'Active' and s.section_id is null and not app.is_demo('students', s.id::text)),
    'periods', (select count(*) from public.periods p where not app.is_demo('periods', p.period_no::text)),
    'no_lessons', (select coalesce(jsonb_agg(p.name order by p.sort_order, p.name), '[]') from places p where not exists (select 1 from public.timetables t where t.section_id = p.id)),
    'no_fees', (select coalesce(jsonb_agg(u.name order by u.sort_order, u.name), '[]') from used u
      where not exists (select 1 from public.fee_structures f join year y on y.id = f.academic_year_id where f.class_id = u.id)),
    'holidays', (select count(*) from public.holidays h join year y on h.starts <= y.end_date and h.ends >= y.start_date where not app.is_demo('holidays', h.id::text)),
    'backup', exists (select 1 from public.backup_runs b where b.file_name is not null),
    'logo', g.school_logo_path is not null and not app.is_demo('setting', 'school_logo_path=' || g.school_logo_path),
    'internet', g.online_access_enabled,
    'whatsapp', g.whatsapp_enabled,
    'online_payments', g.online_payments_enabled,
    'cloud', g.cloud_backup_since is not null
  )
  from public.system_settings g where (select app.has_role('super_admin'))
$$;
