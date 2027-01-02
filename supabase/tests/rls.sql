-- Signs in as each role and checks what it can and cannot do. Rolls everything back.
-- Run: docker compose exec -T supabase-db psql -U postgres -v ON_ERROR_STOP=1 < supabase/tests/rls.sql
\set QUIET on
\pset tuples_only on
begin;
set local client_min_messages = notice;
alter default privileges grant execute on functions to public;
grant tunnel_controller to postgres;

-- Start from the first-run settings, whatever this school currently uses.
update system_settings set online_access_enabled = false, tunnel_mode = 'QUICK_TUNNEL', custom_domain = null, cloudflare_tunnel_token = null;

create function pg_temp.act_as(who text, api_role text default 'authenticated') returns void language plpgsql as $$
begin
  perform set_config('role', api_role, true);
  perform set_config('request.jwt.claims', case when who is null then '{}' else json_build_object('sub', who, 'role', api_role)::text end, true);
end $$;
create function pg_temp.check_count(label text, query text, expected bigint) returns void language plpgsql as $$
declare actual bigint;
begin
  execute 'select count(*) from (' || query || ') q' into actual;
  if actual <> expected then raise exception 'FAIL %: expected %, got %', label, expected, actual; end if;
  raise notice 'ok   %', label;
end $$;
-- Passes when the statement errors or touches no rows.
create function pg_temp.check_refused(label text, statement text) returns void language plpgsql as $$
declare touched bigint;
begin
  begin
    execute statement;
    get diagnostics touched = row_count;
  exception when insufficient_privilege or check_violation then
    raise notice 'ok   % (refused)', label; return;
  end;
  if touched > 0 then raise exception 'FAIL %: was allowed', label; end if;
  raise notice 'ok   % (no rows)', label;
end $$;
create function pg_temp.check_allowed(label text, statement text) returns void language plpgsql as $$
declare touched bigint;
begin
  execute statement;
  get diagnostics touched = row_count;
  if touched = 0 then raise exception 'FAIL %: changed nothing', label; end if;
  raise notice 'ok   %', label;
end $$;

-- Passes when a rule about the data refuses the statement.
create function pg_temp.check_clash(label text, statement text) returns void language plpgsql as $$
begin
  begin
    execute statement;
  exception when unique_violation or foreign_key_violation or raise_exception then
    raise notice 'ok   % (refused)', label; return;
  end;
  raise exception 'FAIL %: was allowed', label;
end $$;

-- Passes when the function says there is no such record.
create function pg_temp.check_missing(label text, statement text) returns void language plpgsql as $$
begin
  begin
    execute statement;
  exception when no_data_found then
    raise notice 'ok   % (refused)', label; return;
  end;
  raise exception 'FAIL %: was allowed', label;
end $$;

-- People: 1 admin, 2 accountant, 3 teacher of 1-A, 4 teacher of 2-A, 5 parent, 6 student, 7 deactivated admin,
-- 8 and 9 sign-ins without a profile yet
insert into auth.users (id, email)
  select ('00000000-0000-0000-0000-00000000000' || n)::uuid, 'u' || n || '@test.local' from generate_series(1, 9) n;
insert into profiles (id, full_name, role, is_active) values
  ('00000000-0000-0000-0000-000000000001', 'Admin', 'super_admin', true),
  ('00000000-0000-0000-0000-000000000002', 'Clerk', 'accountant', true),
  ('00000000-0000-0000-0000-000000000003', 'Teacher One', 'teacher', true),
  ('00000000-0000-0000-0000-000000000004', 'Teacher Two', 'teacher', true),
  ('00000000-0000-0000-0000-000000000005', 'Parent', 'parent', true),
  ('00000000-0000-0000-0000-000000000006', 'Student', 'student', true),
  ('00000000-0000-0000-0000-000000000007', 'Former admin', 'super_admin', false);
insert into academic_years (id, name, start_date, end_date) values ('10000000-0000-0000-0000-000000000001', 'T', '2026-04-01', '2027-03-31');
insert into classes (id, name) values ('20000000-0000-0000-0000-000000000001', 'T1'), ('20000000-0000-0000-0000-000000000002', 'T2');
insert into sections (id, class_id, section_name, class_teacher_id) values
  ('30000000-0000-0000-0000-000000000001', '20000000-0000-0000-0000-000000000001', 'A', '00000000-0000-0000-0000-000000000003'),
  ('30000000-0000-0000-0000-000000000002', '20000000-0000-0000-0000-000000000002', 'A', '00000000-0000-0000-0000-000000000004');
insert into subjects (id, name, code, class_id, teacher_id) values
  ('40000000-0000-0000-0000-000000000001', 'Maths', 'M', '20000000-0000-0000-0000-000000000001', '00000000-0000-0000-0000-000000000003');
insert into students (id, profile_id, full_name, admission_no, class_id, section_id) values
  ('50000000-0000-0000-0000-000000000001', '00000000-0000-0000-0000-000000000006', 'Child', 'T-1', '20000000-0000-0000-0000-000000000001', '30000000-0000-0000-0000-000000000001'),
  ('50000000-0000-0000-0000-000000000002', null, 'Other child', 'T-2', '20000000-0000-0000-0000-000000000002', '30000000-0000-0000-0000-000000000002');
insert into student_parents values ('00000000-0000-0000-0000-000000000005', '50000000-0000-0000-0000-000000000001', 'Mother', true);
insert into exams (id, academic_year_id, name, term) values ('60000000-0000-0000-0000-000000000001', '10000000-0000-0000-0000-000000000001', 'Unit test', '1');
insert into exam_papers (exam_id, subject_id, max_marks) values ('60000000-0000-0000-0000-000000000001', '40000000-0000-0000-0000-000000000001', 50);
insert into fee_structures (id, academic_year_id, class_id, fee_head, amount, frequency, due_day) values
  ('70000000-0000-0000-0000-000000000001', '10000000-0000-0000-0000-000000000001', '20000000-0000-0000-0000-000000000001', 'Tuition', 500, 'Monthly', 10);
insert into fee_invoices (id, student_id, fee_structure_id, title, frequency, month_year, amount_due, due_date) values
  ('80000000-0000-0000-0000-000000000001', '50000000-0000-0000-0000-000000000001', '70000000-0000-0000-0000-000000000001', 'Tuition', 'Monthly', '2026-12', 500, '2026-12-10');
insert into admissions (id, applicant_name, parent_name, phone) values ('90000000-0000-0000-0000-000000000001', 'A', 'B', '9876543210');
insert into cms_content (type, title, slug, is_public, published_at) values
  ('Notice', 'Live', 't-live', true, now()), ('Notice', 'Draft', 't-draft', false, null), ('Notice', 'Later', 't-later', true, now() + interval '1 day');

\echo Backup schedule
delete from backup_runs;
select pg_temp.check_count('first backup is due at once', $$select 1 where app.claim_backup('2027-01-05 08:00+05:30') is not null$$, 1);
select pg_temp.check_count('not twice at a time', $$select 1 where app.claim_backup('2027-01-05 08:01+05:30') is null$$, 1);
update backup_runs set finished_at = '2027-01-05 08:02+05:30', file_name = 'x';
select pg_temp.check_count('nothing due before 3 pm', $$select 1 where app.claim_backup('2027-01-05 14:59+05:30') is null$$, 1);
select pg_temp.check_count('due at 3 pm', $$select 1 where app.claim_backup('2027-01-05 15:00+05:30') is not null$$, 1);
update backup_runs set finished_at = '2027-01-05 15:01+05:30', error = 'x' where finished_at is null;
select pg_temp.check_count('waits after a failure', $$select 1 where app.claim_backup('2027-01-05 15:20+05:30') is null$$, 1);
select pg_temp.check_count('then tries again', $$select 1 where app.claim_backup('2027-01-05 15:32+05:30') is not null$$, 1);
update backup_runs set finished_at = '2027-01-05 15:33+05:30', file_name = 'x' where finished_at is null;
select pg_temp.check_count('next morning is not due', $$select 1 where app.claim_backup('2027-01-06 08:00+05:30') is null$$, 1);
select pg_temp.check_count('catches up after days off', $$select 1 where app.claim_backup('2027-01-09 08:00+05:30') is not null$$, 1);
delete from backup_runs;

-- First on purpose: Postgres caches name lookups per session, so a later check
-- would pass even if this role could not run the trigger by itself.
\echo Tunnel controller on a fresh connection
select pg_temp.act_as(null, 'tunnel_controller');
select pg_temp.check_allowed('controller reports status', $$update system_settings set tunnel_error = null where true$$);

\echo Visitor
select pg_temp.act_as(null, 'anon');
select pg_temp.check_count('gateway_state is public', 'select * from gateway_state()', 1);
select pg_temp.check_refused('visitor reads settings', 'select * from system_settings');
select pg_temp.check_refused('visitor reads students', 'select * from students');
select pg_temp.check_refused('visitor reads admissions', 'select * from admissions');
select pg_temp.check_count('visitor sees published notices only', $$select * from cms_content where slug like 't-%'$$, 1);
select pg_temp.check_refused('visitor skips the admission form', $$insert into admissions (applicant_name, parent_name, phone) values ('A', 'B', '9876543210')$$);
select pg_temp.check_count('visitor reads website details', 'select * from site_info()', 1);
select pg_temp.check_refused('visitor adds a class', $$select save_class(null, 'x', null)$$);
select pg_temp.check_refused('visitor looks up students', $$select student_import_lookup(array['T-1'])$$);
select pg_temp.check_refused('visitor asks for the latest number', 'select latest_admission_no()');
select pg_temp.check_refused('visitor reads attendance', 'select * from attendance_overview(current_date)');
select pg_temp.check_refused('visitor asks for a backup', 'select request_backup()');
select pg_temp.check_refused('visitor reads a timetable', $$select * from timetable_week('30000000-0000-0000-0000-000000000001', null)$$);
select pg_temp.check_refused('visitor reads dues', 'select * from fee_accounts');
select pg_temp.check_refused('visitor reads the collection', 'select fee_collection(current_date, current_date)');
select pg_temp.check_refused('visitor makes bills', $$select make_bills('2026-12-01', null, '[]')$$);
select pg_temp.check_refused('visitor makes a certificate', $$select issue_certificate('b0000000-0000-0000-0000-000000000001', '50000000-0000-0000-0000-000000000001', 'Bonafide', '{"name":"Child"}')$$);
select pg_temp.check_refused('visitor reads meetings', $$select family_meetings('50000000-0000-0000-0000-000000000001')$$);
select pg_temp.check_refused('visitor asks for leave', $$select request_leave('f1000000-0000-0000-0000-000000000004', 'Casual', app.school_today() + 1, app.school_today() + 2, false, 'Wedding')$$);
select pg_temp.check_refused('visitor reads remarks', $$select * from family_remarks('50000000-0000-0000-0000-000000000001')$$);
select pg_temp.check_refused('visitor reads a quiz', $$select quiz_paper('d0000000-0000-0000-0000-000000000001')$$);
select pg_temp.check_refused('visitor lists staff', 'select * from staff_accounts()');
select pg_temp.check_refused('visitor makes a super admin', $$select create_first_super_admin('00000000-0000-0000-0000-000000000006', 'x')$$);

\echo Super admin
select pg_temp.act_as('00000000-0000-0000-0000-000000000001');
select pg_temp.check_count('admin reads settings', 'select school_name, has_tunnel_token from system_settings', 1);
select pg_temp.check_refused('admin reads the tunnel token', 'select cloudflare_tunnel_token from system_settings');
select pg_temp.check_refused('admin saves a token that is not encrypted', $$update system_settings set cloudflare_tunnel_token = 'eyJhIjoi'$$);
select pg_temp.check_refused('admin picks custom domain mode with no domain', $$update system_settings set tunnel_mode = 'NAMED_TUNNEL'$$);
select pg_temp.check_refused('admin forges tunnel status', $$update system_settings set tunnel_status = 'ONLINE'$$);
select pg_temp.check_refused('admin locks themself out', $$update profiles set is_active = false where id = '00000000-0000-0000-0000-000000000001'$$);
select save_class(null, ' T Nursery ', null);
select pg_temp.check_count('new class goes first', $$select 1 from classes where name = 'T Nursery' and sort_order = (select min(sort_order) from classes)$$, 1);
select save_class((select id from classes where name = 'T Nursery'), 'T LKG', '20000000-0000-0000-0000-000000000001');
select pg_temp.check_count('moved class follows the one chosen', $$select 1 from classes a join classes b on b.sort_order = a.sort_order + 1 where a.name = 'T1' and b.name = 'T LKG'$$, 1);
select pg_temp.check_count('no two classes share a place', 'select sort_order from classes group by 1 having count(*) > 1', 0);
select set_current_year('10000000-0000-0000-0000-000000000001');
select pg_temp.check_count('one current school year', $$select 1 from academic_years where is_current$$, 1);
select pg_temp.check_refused('admin writes the periods past the timings', $$insert into periods values (3, '12:00', '12:30')$$);
select save_timings('[{"name":"Summer","from_month":3,"from_day":1,"day_start":"08:00","day_end":"11:00","periods":[{"start":"09:00","end":"09:40"},{"start":"09:40","end":"10:20"}]},{"name":"Winter","from_month":11,"from_day":1,"day_start":"10:00","day_end":"12:00","periods":[{"start":"10:00","end":"10:30"},{"start":"10:40","end":"11:10"}]}]');
select pg_temp.check_count('winter runs over the new year', $$select 1 from (values (date '2027-02-28'), (date '2027-11-01'), (date '2028-01-01'), (date '2028-02-29')) d(day) where (select start_time from periods_on(d.day) where period_no = 2) = '10:40'$$, 4);
select pg_temp.check_count('summer runs between its dates', $$select 1 from (values (date '2027-03-01'), (date '2027-10-31')) d(day) where (select start_time from periods_on(d.day) where period_no = 2) = '09:40'$$, 2);
select pg_temp.check_refused('admin saves overlapping periods', $$select save_timings('[{"name":"All year","from_month":1,"from_day":1,"day_start":"08:00","day_end":"11:00","periods":[{"start":"09:00","end":"09:40"},{"start":"09:30","end":"10:20"}]}]')$$);
select pg_temp.check_refused('admin saves sets with unlike periods', $$select save_timings('[{"name":"A","from_month":1,"from_day":1,"day_start":"08:00","day_end":"11:00","periods":[{"start":"09:00","end":"09:40"}]},{"name":"B","from_month":2,"from_day":1,"day_start":"08:00","day_end":"11:00","periods":[{"start":"09:00","end":"09:40"},{"start":"09:40","end":"10:20"}]}]')$$);
select pg_temp.check_refused('admin saves no timings', $$select save_timings('[]')$$);
insert into subjects (id, name, code, class_id) values ('40000000-0000-0000-0000-000000000002', 'Maths', 'M', '20000000-0000-0000-0000-000000000002');
select save_timetable('30000000-0000-0000-0000-000000000001', '[{"day":1,"period":1,"subject":"40000000-0000-0000-0000-000000000001","teacher":"00000000-0000-0000-0000-000000000003","room":"Lab 1"}]');
select save_timetable('30000000-0000-0000-0000-000000000001', '[{"day":1,"period":1,"subject":"40000000-0000-0000-0000-000000000001","teacher":"00000000-0000-0000-0000-000000000003","room":"Lab 1"}]');
select pg_temp.check_count('saving twice keeps one lesson', $$select 1 from timetables where section_id = '30000000-0000-0000-0000-000000000001'$$, 1);
select pg_temp.check_clash('teacher in two places', $$select save_timetable('30000000-0000-0000-0000-000000000002', '[{"day":1,"period":1,"subject":"40000000-0000-0000-0000-000000000002","teacher":"00000000-0000-0000-0000-000000000003","room":null}]')$$);
select pg_temp.check_clash('room used twice', $$select save_timetable('30000000-0000-0000-0000-000000000002', '[{"day":1,"period":1,"subject":"40000000-0000-0000-0000-000000000002","teacher":"00000000-0000-0000-0000-000000000004","room":"lab 1"}]')$$);
select save_timetable('30000000-0000-0000-0000-000000000002', '[{"day":1,"period":1,"subject":"40000000-0000-0000-0000-000000000002","teacher":"00000000-0000-0000-0000-000000000004","room":null}]');
select pg_temp.check_clash('a clerk as teacher', $$select save_timetable('30000000-0000-0000-0000-000000000002', '[{"day":1,"period":1,"subject":"40000000-0000-0000-0000-000000000002","teacher":"00000000-0000-0000-0000-000000000002","room":null}]')$$);
select pg_temp.check_clash('a subject of another class', $$select save_timetable('30000000-0000-0000-0000-000000000002', '[{"day":1,"period":1,"subject":"40000000-0000-0000-0000-000000000001","teacher":"00000000-0000-0000-0000-000000000004","room":null}]')$$);
select pg_temp.check_clash('removing a period with lessons', $$select save_timetable('30000000-0000-0000-0000-000000000002', '[{"day":1,"period":2,"subject":"40000000-0000-0000-0000-000000000002","teacher":"00000000-0000-0000-0000-000000000004","room":null}]');
  select save_timings('[{"name":"All year","from_month":1,"from_day":1,"day_start":"08:00","day_end":"11:00","periods":[{"start":"09:00","end":"09:40"}]}]')$$);
select pg_temp.check_count('a refused save changes nothing', $$select 1 from timetables where section_id = '30000000-0000-0000-0000-000000000002' and teacher_id = '00000000-0000-0000-0000-000000000004'$$, 1);
select pg_temp.check_count('admin lists staff, not families', $$select * from staff_accounts() where email like '%@test.local'$$, 5);
select pg_temp.check_refused('admin probes emails through the API', $$select email_in_use('a@b.c', '00000000-0000-0000-0000-000000000003')$$);
select pg_temp.check_refused('admin ends sessions through the API', $$select end_sessions('00000000-0000-0000-0000-000000000003')$$);
select pg_temp.check_allowed('admin marks a temporary password', $$update profiles set must_change_password = true where id = '00000000-0000-0000-0000-000000000003'$$);
select pg_temp.check_allowed('admin turns access on', 'update system_settings set online_access_enabled = true');
select request_backup();
select request_backup();
select pg_temp.check_count('asking twice makes one backup', 'select * from backup_runs where finished_at is null', 1);
select pg_temp.check_refused('admin claims a backup through the API', 'select app.claim_backup()');
select pg_temp.check_refused('admin edits backup history', 'update backup_runs set error = null');
select pg_temp.check_count('status becomes STARTING, change is credited', $$select id from system_settings where tunnel_status = 'STARTING' and updated_by = '00000000-0000-0000-0000-000000000001'$$, 1);

\echo Tunnel controller
select pg_temp.act_as(null, 'tunnel_controller');
select pg_temp.check_allowed('controller reports a URL', $$update system_settings set tunnel_status = 'ONLINE', active_public_url = 'https://a-b.trycloudflare.com' where online_access_enabled$$);
select pg_temp.check_refused('controller turns access on', 'update system_settings set online_access_enabled = true');
select pg_temp.check_refused('controller reads students', 'select * from students');
select pg_temp.act_as('00000000-0000-0000-0000-000000000001');
select pg_temp.check_allowed('admin turns access off', 'update system_settings set online_access_enabled = false');
select pg_temp.act_as(null, 'tunnel_controller');
select pg_temp.check_allowed('a late ONLINE report arrives', $$update system_settings set tunnel_status = 'ONLINE' where true$$);
select pg_temp.check_count('paused stays paused', $$select 1 from system_settings where tunnel_status = 'PAUSED_BY_ADMIN'$$, 1);

\echo Accountant
select pg_temp.act_as('00000000-0000-0000-0000-000000000002');
select pg_temp.check_count('clerk cannot see settings', 'select id from system_settings', 0);
select pg_temp.check_refused('clerk turns access on', 'update system_settings set online_access_enabled = true');
select pg_temp.check_count('clerk sees all students', $$select * from students where admission_no like 'T-%'$$, 2);
select pg_temp.check_count('clerk takes a cash payment', $$select 1 where collect_fees('a0000000-0000-0000-0000-000000000001', '50000000-0000-0000-0000-000000000001', '[{"bill":"80000000-0000-0000-0000-000000000001","amount":200}]', 'Cash', null) > 0$$, 1);
select collect_fees('a0000000-0000-0000-0000-000000000001', '50000000-0000-0000-0000-000000000001', '[{"bill":"80000000-0000-0000-0000-000000000001","amount":200}]', 'Cash', null);
select pg_temp.check_count('sent twice, taken once', $$select 1 from fee_invoices where id = '80000000-0000-0000-0000-000000000001' and amount_paid = 200 and balance = 300$$, 1);
select pg_temp.check_refused('clerk takes more than is owed', $$select collect_fees('a0000000-0000-0000-0000-000000000002', '50000000-0000-0000-0000-000000000001', '[{"bill":"80000000-0000-0000-0000-000000000001","amount":300.01}]', 'Cash', null)$$);
select pg_temp.check_refused('clerk takes a negative amount', $$select collect_fees('a0000000-0000-0000-0000-000000000002', '50000000-0000-0000-0000-000000000001', '[{"bill":"80000000-0000-0000-0000-000000000001","amount":-5}]', 'Cash', null)$$);
select pg_temp.check_clash('one bill twice on a receipt', $$select collect_fees('a0000000-0000-0000-0000-000000000002', '50000000-0000-0000-0000-000000000001', '[{"bill":"80000000-0000-0000-0000-000000000001","amount":5},{"bill":"80000000-0000-0000-0000-000000000001","amount":5}]', 'Cash', null)$$);
select pg_temp.check_missing('bill of another student', $$select collect_fees('a0000000-0000-0000-0000-000000000002', '50000000-0000-0000-0000-000000000002', '[{"bill":"80000000-0000-0000-0000-000000000001","amount":5}]', 'Cash', null)$$);
select pg_temp.check_refused('clerk fakes an online payment', $$select collect_fees('a0000000-0000-0000-0000-000000000002', '50000000-0000-0000-0000-000000000001', '[{"bill":"80000000-0000-0000-0000-000000000001","amount":5}]', 'Razorpay', 'x')$$);
select pg_temp.check_count('refused payments leave no receipt', $$select 1 from receipts where student_id = '50000000-0000-0000-0000-000000000001'$$, 1);
select pg_temp.check_count('dues show the balance', $$select 1 from fee_accounts where admission_no = 'T-1' and balance = 300$$, 1);
select pg_temp.check_allowed('clerk makes a certificate', $$select issue_certificate('b0000000-0000-0000-0000-000000000001', '50000000-0000-0000-0000-000000000001', 'Bonafide', '{"name":"Child"}')$$);
select issue_certificate('b0000000-0000-0000-0000-000000000001', '50000000-0000-0000-0000-000000000001', 'Bonafide', '{"name":"Child"}');
select pg_temp.check_count('sent twice, made once', $$select 1 from certificates where student_id = '50000000-0000-0000-0000-000000000001'$$, 1);
select issue_certificate('b0000000-0000-0000-0000-000000000002', '50000000-0000-0000-0000-000000000001', 'Bonafide', '{"name":"Child"}');
select pg_temp.check_count('certificate numbers follow on', $$select 1 from certificates a join certificates b on b.number = a.number + 1 and b.year = a.year and b.type = a.type where a.id = 'b0000000-0000-0000-0000-000000000001' and b.id = 'b0000000-0000-0000-0000-000000000002'$$, 1);
select pg_temp.check_refused('clerk makes an admit card here', $$select issue_certificate('b0000000-0000-0000-0000-000000000003', '50000000-0000-0000-0000-000000000001', 'AdmitCard', '{"name":"Child"}')$$);
select pg_temp.check_refused('clerk edits a certificate', $$update certificates set serial_no = 'x'$$);
select pg_temp.check_refused('clerk deletes a certificate', 'delete from certificates');
select pg_temp.check_refused('clerk writes a certificate directly', $$insert into certificates (student_id, type, serial_no, details, year, number) values ('50000000-0000-0000-0000-000000000001', 'TC', 'x', '{}', 2026, 1)$$);
select pg_temp.check_refused('clerk cancels a certificate', $$select cancel_certificate('b0000000-0000-0000-0000-000000000001', 'x')$$);
select pg_temp.check_refused('clerk edits a payment', 'update transactions set amount_paid = 1');
select pg_temp.check_refused('clerk deletes a payment', 'delete from transactions');
select pg_temp.check_refused('clerk edits a receipt', 'update receipts set total = 1');
select pg_temp.check_refused('clerk deletes a receipt', 'delete from receipts');
select pg_temp.check_refused('clerk cancels a receipt', $$select cancel_receipt((select max(receipt_no) from receipts), 'x')$$);
select pg_temp.check_refused('clerk rewrites a bill', 'update fee_invoices set amount_due = 1');
select pg_temp.check_refused('clerk gives a discount', $$select set_discount('80000000-0000-0000-0000-000000000001', 5, 'x')$$);
select pg_temp.check_refused('clerk removes a bill', $$select remove_bill('80000000-0000-0000-0000-000000000001')$$);
select pg_temp.check_refused('clerk sets a student''s own fee', $$insert into student_fees values ('50000000-0000-0000-0000-000000000001', '70000000-0000-0000-0000-000000000001', 0)$$);
select pg_temp.check_count('nobody is billed twice', $$select 1 where make_bills('2026-12-01', '50000000-0000-0000-0000-000000000001', '[{"title":"Tuition","frequency":"Monthly"}]') = 0$$, 1);
select pg_temp.check_count('clerk makes next month''s bill', $$select 1 where make_bills('2027-01-15', '50000000-0000-0000-0000-000000000001', '[{"title":"tuition","frequency":"Monthly"}]') = 1$$, 1);
select pg_temp.check_count('no bills outside the school year', $$select * from preview_bills('2027-04-01', null)$$, 0);
select pg_temp.check_allowed('clerk adds a charge', $$select add_charge('50000000-0000-0000-0000-000000000002', 'Old dues', 100, '2026-12-01')$$);
select pg_temp.check_refused('clerk promotes themself', $$update profiles set role = 'super_admin' where id = '00000000-0000-0000-0000-000000000002'$$);
select pg_temp.check_refused('clerk changes fee structure', 'update fee_structures set amount = 1');
select pg_temp.check_allowed('clerk adds a student', $$insert into students (full_name, admission_no, class_id, guardian_phone) values ('N', 'T-3', '20000000-0000-0000-0000-000000000002', '98765 43210')$$);
select pg_temp.check_allowed('clerk edits a student', $$update students set guardian_name = 'G' where admission_no = 'T-3'$$);
select pg_temp.check_refused('clerk deletes a student', $$delete from students where admission_no = 'T-3'$$);
select pg_temp.check_missing('clerk makes a second account for a student', $$select add_student_account('00000000-0000-0000-0000-000000000009', '50000000-0000-0000-0000-000000000001')$$);
select pg_temp.check_allowed('clerk makes a student account', $$select add_student_account('00000000-0000-0000-0000-000000000009', '50000000-0000-0000-0000-000000000002')$$);
select pg_temp.check_count('clerk reads the accounts of a section', $$select 1 from student_accounts('30000000-0000-0000-0000-000000000002') where account = '00000000-0000-0000-0000-000000000009'$$, 1);
select pg_temp.check_allowed('clerk asks a student for a new password', $$select expect_new_password('00000000-0000-0000-0000-000000000009')$$);
update students set full_name = 'Renamed' where id = '50000000-0000-0000-0000-000000000002';
select pg_temp.check_count('a new name reaches the account', $$select 1 from profiles where id = '00000000-0000-0000-0000-000000000009' and full_name = 'Renamed'$$, 1);
update students set full_name = 'Other child' where id = '50000000-0000-0000-0000-000000000002';
select pg_temp.check_count('removing a student account', $$select 1 where remove_student_account('50000000-0000-0000-0000-000000000002') = '00000000-0000-0000-0000-000000000009'$$, 1);
select pg_temp.check_missing('removing it twice', $$select remove_student_account('50000000-0000-0000-0000-000000000002')$$);
update students set profile_id = '00000000-0000-0000-0000-000000000001' where id = '50000000-0000-0000-0000-000000000002';
select pg_temp.check_count('a staff account is never a student''s', $$select 1 from student_accounts(null, '50000000-0000-0000-0000-000000000002') where account is null$$, 1);
select pg_temp.check_missing('so it cannot be removed as one', $$select remove_student_account('50000000-0000-0000-0000-000000000002')$$);
update students set profile_id = null where id = '50000000-0000-0000-0000-000000000002';
select pg_temp.check_count('import finds numbers already used', $$select 1 where student_import_lookup(array['t-1', 'T-9']) -> 'existing' = '["t-1"]'$$, 1);
select pg_temp.check_refused('clerk adds a class', $$select save_class(null, 'x', null)$$);
select pg_temp.check_refused('clerk asks for a backup', 'select request_backup()');
select pg_temp.check_refused('clerk changes the timetable', $$select save_timetable('30000000-0000-0000-0000-000000000001', '[]')$$);
select pg_temp.check_refused('clerk changes the timings', $$select save_timings('[{"name":"All year","from_month":1,"from_day":1,"day_start":"08:00","day_end":"11:00","periods":[{"start":"09:00","end":"09:40"}]}]')$$);
select pg_temp.check_refused('clerk writes the timings directly', $$update school_timings set name = 'x'$$);
select pg_temp.check_count('clerk reads a timetable', $$select * from timetable_week('30000000-0000-0000-0000-000000000001', null) where teacher = 'Teacher One'$$, 1);
select pg_temp.check_count('clerk cannot see backups', 'select * from backup_runs', 0);
select pg_temp.check_refused('clerk changes the school year', $$select set_current_year('10000000-0000-0000-0000-000000000001')$$);
select pg_temp.check_refused('clerk assigns a teacher', 'update sections set class_teacher_id = null');
select pg_temp.check_count('clerk cannot list staff emails', 'select * from staff_accounts()', 0);
select pg_temp.check_refused('clerk adds an account', $$insert into profiles (id, full_name, role) values ('00000000-0000-0000-0000-000000000009', 'x', 'super_admin')$$);
select pg_temp.check_missing('clerk makes a teacher a parent', $$select add_parent('00000000-0000-0000-0000-000000000003', '50000000-0000-0000-0000-000000000002', 'Father')$$);
select pg_temp.check_allowed('clerk makes a parent account', $$select add_parent('00000000-0000-0000-0000-000000000008', '50000000-0000-0000-0000-000000000002', 'Father', 'New Parent', '9876543210')$$);
select pg_temp.check_allowed('clerk links a brother or sister', $$select add_parent('00000000-0000-0000-0000-000000000005', '50000000-0000-0000-0000-000000000002', 'Guardian')$$);
select pg_temp.check_count('the first parent stays the main contact', $$select 1 from student_parents where student_id = '50000000-0000-0000-0000-000000000002' and is_primary_contact and parent_profile_id = '00000000-0000-0000-0000-000000000008'$$, 1);
select pg_temp.check_count('clerk lists the parents of a student', $$select 1 from parent_accounts('50000000-0000-0000-0000-000000000002') where email = 'u8@test.local' or other_children = '{Child}'$$, 2);
select pg_temp.check_count('clerk finds parents and nobody else', $$select 1 from find_parent('U8@test.local') union all select 1 from find_parent('u3@test.local')$$, 1);
select pg_temp.check_count('clerk reads the parents of a section', $$select 1 from jsonb_array_elements(class_parents('30000000-0000-0000-0000-000000000002')) s where s ->> 'full_name' = 'Other child' and jsonb_array_length(s -> 'accounts') = 2$$, 1);
select pg_temp.check_count('clerk looks up many numbers', $$select 1 from find_parents('{u8@test.local,u3@test.local,x}')$$, 1);
select pg_temp.check_allowed('clerk asks a parent for a new password', $$select expect_new_password('00000000-0000-0000-0000-000000000005')$$);
select pg_temp.check_missing('clerk asks a teacher for a new password', $$select expect_new_password('00000000-0000-0000-0000-000000000003')$$);
select pg_temp.check_refused('clerk changes a parent''s role', $$update profiles set role = 'super_admin' where id = '00000000-0000-0000-0000-000000000005'$$);
select pg_temp.check_count('removing a parent''s only child', $$select 1 where remove_parent('00000000-0000-0000-0000-000000000008', '50000000-0000-0000-0000-000000000002')$$, 1);
select pg_temp.check_count('the next parent becomes the main contact', $$select 1 from student_parents where student_id = '50000000-0000-0000-0000-000000000002' and is_primary_contact and parent_profile_id = '00000000-0000-0000-0000-000000000005'$$, 1);
select pg_temp.check_count('removing one child of two', $$select 1 where not remove_parent('00000000-0000-0000-0000-000000000005', '50000000-0000-0000-0000-000000000002')$$, 1);
select pg_temp.check_missing('removing a parent twice', $$select remove_parent('00000000-0000-0000-0000-000000000005', '50000000-0000-0000-0000-000000000002')$$);
select pg_temp.check_allowed('clerk moves an application along', $$update admissions set status = 'Applied', office_note = 'Called' where id = '90000000-0000-0000-0000-000000000001'$$);
select pg_temp.check_refused('clerk rewrites an application', $$update admissions set phone = '1111111111'$$);
select pg_temp.check_refused('clerk deletes an application', 'delete from admissions');
select pg_temp.check_refused('clerk publishes a notice', $$insert into cms_content (type, title, slug) values ('Notice', 'x', 't-x')$$);
select pg_temp.check_refused('clerk edits website details', 'update system_settings set admissions_open = false');

\echo Teacher
select pg_temp.act_as('00000000-0000-0000-0000-000000000003');
select pg_temp.check_count('teacher sees own class only', $$select * from students where admission_no like 'T-%'$$, 1);
select pg_temp.check_refused('teacher keeps a temporary password', $$update profiles set must_change_password = false where id = '00000000-0000-0000-0000-000000000003'$$);
select pg_temp.check_count('teacher marks attendance', $$select 1 where save_attendance('30000000-0000-0000-0000-000000000001', app.school_today(), '{"50000000-0000-0000-0000-000000000001": "Absent"}') = 1$$, 1);
select pg_temp.check_count('mark records section and teacher', $$select 1 from attendance where status = 'Absent' and section_id = '30000000-0000-0000-0000-000000000001' and marked_by = '00000000-0000-0000-0000-000000000003'$$, 1);
select pg_temp.check_count('teacher corrects a mark', $$select 1 where save_attendance('30000000-0000-0000-0000-000000000001', app.school_today(), '{"50000000-0000-0000-0000-000000000001": "Late"}') = 1$$, 1);
select pg_temp.check_count('correction kept, still one row', $$select 1 from attendance where status = 'Late'$$, 1);
select pg_temp.check_count('teacher cannot slip in another section''s student', $$select 1 where save_attendance('30000000-0000-0000-0000-000000000002', app.school_today(), '{"50000000-0000-0000-0000-000000000002": "Absent"}') = 0$$, 1);
select pg_temp.check_refused('teacher marks another class', $$insert into attendance (student_id) values ('50000000-0000-0000-0000-000000000002')$$);
select pg_temp.check_refused('teacher marks tomorrow', $$insert into attendance (student_id, date) values ('50000000-0000-0000-0000-000000000001', app.school_today() + 1)$$);
select pg_temp.check_refused('teacher marks an old day', $$insert into attendance (student_id, date) values ('50000000-0000-0000-0000-000000000001', app.school_today() - 8)$$);
select pg_temp.check_refused('teacher marks in someone else''s name', $$insert into attendance (student_id, date, marked_by) values ('50000000-0000-0000-0000-000000000001', app.school_today() - 1, '00000000-0000-0000-0000-000000000004')$$);
select pg_temp.check_refused('teacher moves a mark to another day', 'update attendance set date = date - 1');
select pg_temp.check_refused('teacher deletes a mark', 'delete from attendance');
select pg_temp.check_count('teacher overview shows own sections', $$select * from attendance_overview(app.school_today()) where class_name in ('T1', 'T2')$$, 1);
select pg_temp.check_count('teacher saves marks', $$select 1 where save_marks('60000000-0000-0000-0000-000000000001', '40000000-0000-0000-0000-000000000001', '30000000-0000-0000-0000-000000000001', '{"50000000-0000-0000-0000-000000000001":{"status":"Marked","marks":40}}') > 0$$, 1);
select pg_temp.check_count('the mark is kept', $$select 1 from exam_marks where marks_obtained = 40 and max_marks = 50 and section_id = '30000000-0000-0000-0000-000000000001' and entered_by = auth.uid()$$, 1);
select pg_temp.check_refused('marks above the maximum', $$select save_marks('60000000-0000-0000-0000-000000000001', '40000000-0000-0000-0000-000000000001', '30000000-0000-0000-0000-000000000001', '{"50000000-0000-0000-0000-000000000001":{"status":"Marked","marks":51}}')$$);
select pg_temp.check_count('teacher sees results of own section', $$select 1 where exam_results('60000000-0000-0000-0000-000000000001', '30000000-0000-0000-0000-000000000001') -> 'students' -> 0 ->> 'rank' = '1'$$, 1);
select pg_temp.check_count('teacher sees no other section', $$select 1 where exam_results('60000000-0000-0000-0000-000000000001', '30000000-0000-0000-0000-000000000002') is not null$$, 0);
select pg_temp.check_refused('teacher publishes results', 'update exams set results_published = true');
select pg_temp.check_refused('teacher changes a paper', 'update exam_papers set max_marks = 100');
select pg_temp.check_refused('teacher makes an exam', $$insert into exams (academic_year_id, name, term) values ('10000000-0000-0000-0000-000000000001', 'x', 'x')$$);
select pg_temp.check_allowed('teacher sets homework', $$insert into homework (id, class_id, section_id, subject_id, title) values ('c0000000-0000-0000-0000-000000000001', '20000000-0000-0000-0000-000000000001', '30000000-0000-0000-0000-000000000001', '40000000-0000-0000-0000-000000000001', 'Sums')$$);
select pg_temp.check_allowed('subject teacher sets it for the whole class', $$insert into homework (id, class_id, section_id, subject_id, title) values ('c0000000-0000-0000-0000-000000000002', '20000000-0000-0000-0000-000000000001', null, '40000000-0000-0000-0000-000000000001', 'Sums')$$);
select pg_temp.check_refused('teacher signs homework as someone else', $$insert into homework (class_id, subject_id, title, teacher_id) values ('20000000-0000-0000-0000-000000000001', '40000000-0000-0000-0000-000000000001', 'x', '00000000-0000-0000-0000-000000000004')$$);
select pg_temp.check_allowed('teacher adds a file', $$insert into storage.objects (bucket_id, name) values ('homework', 'c0000000-0000-0000-0000-000000000001/a.jpg')$$);
select pg_temp.check_allowed('teacher shares a quiz', $$select save_quiz('d0000000-0000-0000-0000-000000000001', 'Sums', '[{"text":"2+2","options":["3","4"],"answer":1,"why":""},{"text":"3+3","options":["6","7","8"],"answer":0,"why":"Double 3"}]', '40000000-0000-0000-0000-000000000001', '30000000-0000-0000-0000-000000000001', true)$$);
select pg_temp.check_allowed('teacher shares a remark', $$insert into student_remarks (id, student_id, body, shared) values ('f0000000-0000-0000-0000-000000000001', '50000000-0000-0000-0000-000000000001', 'Helps others', true)$$);
select pg_temp.check_allowed('teacher keeps one for the school', $$insert into student_remarks (id, student_id, body, shared) values ('f0000000-0000-0000-0000-000000000002', '50000000-0000-0000-0000-000000000001', 'Helps others', false)$$);
select pg_temp.check_refused('teacher writes about another class', $$insert into student_remarks (id, student_id, body, shared) values ('f0000000-0000-0000-0000-000000000003', '50000000-0000-0000-0000-000000000002', 'Helps others', true)$$);
select pg_temp.check_refused('teacher signs a remark as someone else', $$insert into student_remarks (id, student_id, body, author_id) values ('f0000000-0000-0000-0000-000000000003', '50000000-0000-0000-0000-000000000001', 'x', '00000000-0000-0000-0000-000000000004')$$);
select pg_temp.check_refused('teacher rewrites a remark', $$update student_remarks set body = 'x'$$);
select pg_temp.check_count('class teacher writes for the report card', $$select 1 where save_exam_remarks('60000000-0000-0000-0000-000000000001', '30000000-0000-0000-0000-000000000001', '{"50000000-0000-0000-0000-000000000001": "Works hard"}') = 1$$, 1);
select pg_temp.check_refused('a remark too long for the card', $$select 1 where save_exam_remarks('60000000-0000-0000-0000-000000000001', '30000000-0000-0000-0000-000000000001', '{"50000000-0000-0000-0000-000000000001": "xxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxx"}') = 1$$);
select pg_temp.check_count('no remark for another section', $$select 1 where save_exam_remarks('60000000-0000-0000-0000-000000000001', '30000000-0000-0000-0000-000000000001', '{"50000000-0000-0000-0000-000000000002": "Works hard"}') = 1$$, 0);
select pg_temp.check_count('it is in the results', $$select 1 where exam_results('60000000-0000-0000-0000-000000000001', '30000000-0000-0000-0000-000000000001') -> 'students' -> 0 ->> 'remark' = 'Works hard'$$, 1);
select pg_temp.check_refused('teacher writes past the function', $$delete from exam_remarks$$);
select pg_temp.check_allowed('teacher keeps a draft for the class', $$select save_quiz('d0000000-0000-0000-0000-000000000002', 'Sums', '[{"text":"2+2","options":["3","4"],"answer":1,"why":""},{"text":"3+3","options":["6","7","8"],"answer":0,"why":"Double 3"}]', '40000000-0000-0000-0000-000000000001')$$);
select pg_temp.check_refused('a quiz without a right answer', $$select save_quiz('d0000000-0000-0000-0000-000000000003', 'Sums', '[{"text":"2+2","options":["3","4"],"answer":2,"why":""},{"text":"3+3","options":["6","7","8"],"answer":0,"why":"Double 3"}]', '40000000-0000-0000-0000-000000000001', '30000000-0000-0000-0000-000000000001', true)$$);
select pg_temp.check_refused('a quiz with one option', $$select save_quiz('d0000000-0000-0000-0000-000000000003', 'Sums', '[{"text":"x","options":["a"],"answer":0,"why":""}]', '40000000-0000-0000-0000-000000000001', '30000000-0000-0000-0000-000000000001', true)$$);
select pg_temp.check_refused('teacher writes past save_quiz', $$update quizzes set title = 'x'$$);
select pg_temp.check_refused('teacher writes questions directly', $$update quiz_questions set questions = '[]'$$);
select pg_temp.check_missing('changing a quiz that is gone', $$select save_quiz('d0000000-0000-0000-0000-000000000009', 'Sums', '[{"text":"2+2","options":["3","4"],"answer":1,"why":""},{"text":"3+3","options":["6","7","8"],"answer":0,"why":"Double 3"}]')$$);
select pg_temp.check_count('teacher cannot see fees', 'select * from fee_invoices', 0);
select pg_temp.check_count('teacher cannot see certificates', 'select * from certificates', 0);
select pg_temp.check_refused('teacher makes a certificate', $$select issue_certificate('b0000000-0000-0000-0000-000000000004', '50000000-0000-0000-0000-000000000001', 'Bonafide', '{"name":"Child"}')$$);
select pg_temp.check_count('teacher cannot see dues', 'select * from fee_accounts', 0);
select pg_temp.check_refused('teacher takes a payment', $$select collect_fees('a0000000-0000-0000-0000-000000000003', '50000000-0000-0000-0000-000000000001', '[{"bill":"80000000-0000-0000-0000-000000000001","amount":5}]', 'Cash', null)$$);
select pg_temp.check_count('teacher cannot see admissions', 'select * from admissions', 0);
select pg_temp.check_refused('teacher edits a student', $$update students set guardian_phone = null$$);
select pg_temp.check_count('teacher sees names in any timetable', $$select * from timetable_week('30000000-0000-0000-0000-000000000002', null) where teacher = 'Teacher Two'$$, 1);
select pg_temp.check_refused('teacher changes the timetable', $$select save_timetable('30000000-0000-0000-0000-000000000001', '[]')$$);
select pg_temp.check_refused('teacher deletes a lesson', 'delete from timetables');
select pg_temp.check_count('teacher lookup shows own students only', $$select 1 where student_import_lookup(array['T-1', 'T-2']) -> 'existing' = '["t-1"]'$$, 1);
select pg_temp.check_count('teacher sees parent of own student', $$select * from profiles where role = 'parent'$$, 1);
select pg_temp.check_count('teacher cannot read sign-in numbers', $$select 1 where class_parents('30000000-0000-0000-0000-000000000001') <> '[]' or exists (select 1 from find_parents('{u5@test.local}'))$$, 0);
select pg_temp.act_as('00000000-0000-0000-0000-000000000004');
select pg_temp.check_count('other teacher does not', $$select * from profiles where role = 'parent'$$, 0);
select pg_temp.check_refused('other teacher changes marks', 'update exam_marks set marks_obtained = 0');
select pg_temp.check_count('other teacher sees no homework', 'select * from homework', 0);
select pg_temp.check_refused('other teacher sets homework there', $$insert into homework (id, class_id, section_id, subject_id, title) values ('c0000000-0000-0000-0000-000000000003', '20000000-0000-0000-0000-000000000001', '30000000-0000-0000-0000-000000000001', '40000000-0000-0000-0000-000000000001', 'Sums')$$);
select pg_temp.check_refused('other teacher changes homework', $$update homework set title = 'x'$$);
select pg_temp.check_count('other teacher sees no homework files', $$select * from storage.objects where bucket_id = 'homework'$$, 0);
select pg_temp.check_refused('other teacher adds a file', $$insert into storage.objects (bucket_id, name) values ('homework', 'c0000000-0000-0000-0000-000000000001/b.jpg')$$);
select pg_temp.check_count('other teacher sees no quizzes', $$select 1 from quizzes union all select 1 from quiz_questions$$, 0);
select pg_temp.check_count('other teacher sees no remarks', $$select * from student_remarks$$, 0);
select pg_temp.check_refused('other teacher writes one', $$insert into student_remarks (id, student_id, body, shared) values ('f0000000-0000-0000-0000-000000000004', '50000000-0000-0000-0000-000000000001', 'Helps others', true)$$);
select pg_temp.check_refused('other teacher deletes one', $$delete from student_remarks$$);
select pg_temp.check_refused('other teacher writes on report cards', $$select 1 where save_exam_remarks('60000000-0000-0000-0000-000000000001', '30000000-0000-0000-0000-000000000001', '{"50000000-0000-0000-0000-000000000001": "Works hard"}') = 1$$);
select pg_temp.check_refused('other teacher sets a quiz there', $$select save_quiz('d0000000-0000-0000-0000-000000000004', 'Sums', '[{"text":"2+2","options":["3","4"],"answer":1,"why":""},{"text":"3+3","options":["6","7","8"],"answer":0,"why":"Double 3"}]', '40000000-0000-0000-0000-000000000001', '30000000-0000-0000-0000-000000000001', true)$$);
select pg_temp.check_refused('other teacher changes a quiz', $$select save_quiz('d0000000-0000-0000-0000-000000000001', 'Sums', '[{"text":"2+2","options":["3","4"],"answer":1,"why":""},{"text":"3+3","options":["6","7","8"],"answer":0,"why":"Double 3"}]')$$);
select pg_temp.check_refused('other teacher hides a quiz', $$update quizzes set shared = false$$);
select pg_temp.check_refused('other teacher deletes a quiz', $$delete from quizzes$$);
select pg_temp.check_count('other teacher sees no quiz results', $$select 1 where quiz_results('d0000000-0000-0000-0000-000000000001') is not null$$, 0);
select pg_temp.check_refused('other teacher clears marks', 'delete from exam_marks');
select pg_temp.check_count('other teacher gets an empty sheet', $$select * from marks_sheet('60000000-0000-0000-0000-000000000001', '40000000-0000-0000-0000-000000000001', '30000000-0000-0000-0000-000000000001')$$, 0);
select pg_temp.check_count('other teacher sees no results', $$select 1 where exam_results('60000000-0000-0000-0000-000000000001', '30000000-0000-0000-0000-000000000001') is not null$$, 0);
select pg_temp.check_count('other teacher sees no progress', $$select * from jsonb_array_elements(exam_progress('60000000-0000-0000-0000-000000000001'))$$, 0);
select pg_temp.check_refused('other teacher changes attendance', $$update attendance set status = 'Present'$$);
select pg_temp.act_as('00000000-0000-0000-0000-000000000002');
select pg_temp.check_count('clerk reads attendance', $$select * from attendance_overview(app.school_today()) where class_name = 'T1' and late = 1$$, 1);
select pg_temp.check_count('clerk sees no marks before publishing', $$select 1 from exam_marks union all select 1 where exam_results('60000000-0000-0000-0000-000000000001', '30000000-0000-0000-0000-000000000001') is not null$$, 0);
select pg_temp.check_count('clerk sees no homework', 'select * from homework', 0);
select pg_temp.check_count('clerk sees no quizzes', $$select 1 from quizzes union all select 1 from quiz_questions$$, 0);
select pg_temp.check_count('clerk sees no remarks', $$select * from student_remarks$$, 0);
select pg_temp.check_refused('clerk writes a remark', $$insert into student_remarks (id, student_id, body, shared) values ('f0000000-0000-0000-0000-000000000004', '50000000-0000-0000-0000-000000000001', 'Helps others', true)$$);
select pg_temp.check_refused('clerk changes attendance', $$update attendance set status = 'Present'$$);
select pg_temp.check_refused('clerk marks attendance', $$insert into attendance (student_id, date) values ('50000000-0000-0000-0000-000000000001', app.school_today() - 1)$$);

\echo Parent and student
select pg_temp.act_as('00000000-0000-0000-0000-000000000005');
select pg_temp.check_count('parent sees own child only', 'select * from students', 1);
select pg_temp.check_count('parent sees own class timetable only', 'select * from timetables', 1);
select pg_temp.check_count('parent cannot use the staff timetable', $$select * from timetable_week('30000000-0000-0000-0000-000000000001', null)$$, 0);
select pg_temp.check_count('parent sees the week of own child only', $$select 1 from family_timetable('50000000-0000-0000-0000-000000000001') union all select 1 from family_timetable('50000000-0000-0000-0000-000000000002')$$, 1);
select pg_temp.check_count('parent cannot look up parents', $$select 1 from parent_accounts('50000000-0000-0000-0000-000000000001') union all select 1 from find_parent('u5@test.local')$$, 0);
select pg_temp.check_count('parent cannot look up student accounts', $$select 1 from student_accounts('30000000-0000-0000-0000-000000000001', '50000000-0000-0000-0000-000000000001')$$, 0);
select pg_temp.check_refused('parent makes a student account', $$select add_student_account('00000000-0000-0000-0000-000000000009', '50000000-0000-0000-0000-000000000001')$$);
select pg_temp.check_count('parent cannot read a section''s parents', $$select 1 where class_parents('30000000-0000-0000-0000-000000000001') <> '[]' or exists (select 1 from find_parents('{u5@test.local}')) or lasting_address() is not null$$, 0);
select pg_temp.check_refused('parent adds a child', $$select add_parent('00000000-0000-0000-0000-000000000005', '50000000-0000-0000-0000-000000000002', 'Father')$$);
select pg_temp.check_refused('parent adds a child directly', $$insert into student_parents values ('00000000-0000-0000-0000-000000000005', '50000000-0000-0000-0000-000000000002', 'Father', false)$$);
select pg_temp.check_refused('parent removes a parent', $$select remove_parent('00000000-0000-0000-0000-000000000005', '50000000-0000-0000-0000-000000000001')$$);
select pg_temp.check_refused('parent clears the password mark', $$update profiles set must_change_password = false where id = '00000000-0000-0000-0000-000000000005'$$);
select pg_temp.check_count('parent sees child attendance', 'select * from attendance', 1);
select pg_temp.check_refused('parent changes attendance', $$update attendance set status = 'Present'$$);
select pg_temp.check_refused('parent marks attendance', $$insert into attendance (student_id, date) values ('50000000-0000-0000-0000-000000000001', app.school_today() - 1)$$);
select pg_temp.check_count('parent sees invoice', 'select * from fee_invoices', 2);
select pg_temp.check_count('parent sees receipt', 'select * from receipts r join transactions t on t.receipt_id = r.id', 1);
select pg_temp.check_count('parent sees homework and its file', $$select 1 from homework where class_id = '20000000-0000-0000-0000-000000000001' union all select 1 from storage.objects where bucket_id = 'homework'$$, 3);
select pg_temp.check_refused('parent sets homework', $$insert into homework (id, class_id, section_id, subject_id, title) values ('c0000000-0000-0000-0000-000000000004', '20000000-0000-0000-0000-000000000001', '30000000-0000-0000-0000-000000000001', '40000000-0000-0000-0000-000000000001', 'Sums')$$);
select pg_temp.check_refused('parent adds a file', $$insert into storage.objects (bucket_id, name) values ('homework', 'c0000000-0000-0000-0000-000000000001/c.jpg')$$);
select pg_temp.check_count('parent sees shared quizzes, not the answers', $$select 1 from quizzes union all select 1 from quiz_questions$$, 1);
select pg_temp.check_count('parent reads shared remarks only', $$select 1 from family_remarks('50000000-0000-0000-0000-000000000001') where author = 'Teacher One'$$, 1);
select pg_temp.check_count('parent reads no other childs', $$select 1 from family_remarks('50000000-0000-0000-0000-000000000002') union all select 1 from student_remarks$$, 0);
select pg_temp.check_refused('parent writes a remark', $$insert into student_remarks (id, student_id, body, shared) values ('f0000000-0000-0000-0000-000000000004', '50000000-0000-0000-0000-000000000001', 'Helps others', true)$$);
select pg_temp.check_refused('parent writes on the report card', $$select 1 where save_exam_remarks('60000000-0000-0000-0000-000000000001', '30000000-0000-0000-0000-000000000001', '{"50000000-0000-0000-0000-000000000001": "Works hard"}') = 1$$);
select pg_temp.check_count('parent is given no paper', $$select 1 where quiz_paper('d0000000-0000-0000-0000-000000000001') is not null$$, 0);
select pg_temp.check_missing('parent answers a quiz', $$select finish_quiz('e0000000-0000-0000-0000-000000000001', 'd0000000-0000-0000-0000-000000000001', 1, '{1,0}')$$);
select pg_temp.check_count('marks hidden before publishing', 'select * from exam_marks', 0);
select pg_temp.check_count('result hidden before publishing', $$select 1 where child_result('60000000-0000-0000-0000-000000000001', '50000000-0000-0000-0000-000000000001') is not null$$, 0);
select pg_temp.check_refused('parent works out a whole section', $$select app.exam_sheet('60000000-0000-0000-0000-000000000001', '30000000-0000-0000-0000-000000000001')$$);
select pg_temp.check_count('parent cannot use the results screen', $$select 1 where exam_results('60000000-0000-0000-0000-000000000001', '30000000-0000-0000-0000-000000000001') is not null or exam_progress('60000000-0000-0000-0000-000000000001') <> '[]'$$, 0);
select pg_temp.check_refused('parent marks invoice paid', $$update fee_invoices set amount_paid = amount_due$$);
select pg_temp.check_refused('parent records a payment', $$select collect_fees('a0000000-0000-0000-0000-000000000003', '50000000-0000-0000-0000-000000000001', '[{"bill":"80000000-0000-0000-0000-000000000001","amount":5}]', 'Cash', null)$$);
select pg_temp.act_as('00000000-0000-0000-0000-000000000001');
select issue_certificate('b0000000-0000-0000-0000-000000000005', '50000000-0000-0000-0000-000000000001', 'TC', '{"name":"Child"}');
select pg_temp.check_count('a transfer certificate marks the student as left', $$select 1 from students where id = '50000000-0000-0000-0000-000000000001' and status = 'TC_Issued'$$, 1);
select pg_temp.check_clash('a second transfer certificate', $$select issue_certificate('b0000000-0000-0000-0000-000000000006', '50000000-0000-0000-0000-000000000001', 'TC', '{"name":"Child"}')$$);
select pg_temp.check_clash('a bonafide certificate after leaving', $$select issue_certificate('b0000000-0000-0000-0000-000000000006', '50000000-0000-0000-0000-000000000001', 'Bonafide', '{"name":"Child"}')$$);
select pg_temp.check_allowed('admin cancels it', $$select cancel_certificate('b0000000-0000-0000-0000-000000000005', 'Family stayed')$$);
select pg_temp.check_count('the student is back', $$select 1 from students where id = '50000000-0000-0000-0000-000000000001' and status = 'Active'$$, 1);
select pg_temp.check_missing('cancelling a certificate twice', $$select cancel_certificate('b0000000-0000-0000-0000-000000000005', 'x')$$);
select pg_temp.check_refused('admin discounts below what is paid', $$select set_discount('80000000-0000-0000-0000-000000000001', 301, 'x')$$);
select pg_temp.check_allowed('admin gives a discount', $$select set_discount('80000000-0000-0000-0000-000000000001', 300, 'Sibling')$$);
select pg_temp.check_clash('removing a bill with a receipt', $$select remove_bill('80000000-0000-0000-0000-000000000001')$$);
select pg_temp.check_allowed('admin cancels a receipt', $$select cancel_receipt((select receipt_no from receipts where id = 'a0000000-0000-0000-0000-000000000001'), 'Wrong student')$$);
select pg_temp.check_missing('cancelling twice', $$select cancel_receipt((select receipt_no from receipts where id = 'a0000000-0000-0000-0000-000000000001'), 'x')$$);
select pg_temp.check_count('the bill is owed again', $$select 1 from fee_invoices where id = '80000000-0000-0000-0000-000000000001' and amount_paid = 0 and balance = 200$$, 1);
insert into fee_structures (id, academic_year_id, class_id, fee_head, amount, frequency, due_day, optional) values
  ('70000000-0000-0000-0000-000000000002', '10000000-0000-0000-0000-000000000001', '20000000-0000-0000-0000-000000000001', 'Exam', 50, 'Quarterly', 10, false),
  ('70000000-0000-0000-0000-000000000003', '10000000-0000-0000-0000-000000000001', '20000000-0000-0000-0000-000000000001', 'Bus', 300, 'Monthly', 10, true);
select pg_temp.check_count('a quarter starts with the school year', $$select 1 from preview_bills('2027-02-01', null) where title = 'Exam' and starts = '2027-01-01'$$, 1);
select pg_temp.check_count('a chosen fee is not for everyone', $$select 1 from preview_bills('2027-02-01', null) where title = 'Bus'$$, 0);
insert into student_fees values ('50000000-0000-0000-0000-000000000001', '70000000-0000-0000-0000-000000000003', 250), ('50000000-0000-0000-0000-000000000001', '70000000-0000-0000-0000-000000000001', 0);
select pg_temp.check_count('a student''s own amount is used', $$select 1 from preview_bills('2027-02-01', '50000000-0000-0000-0000-000000000001') where title = 'Bus' and total = 250$$, 1);
select pg_temp.check_count('zero means no bill', $$select 1 from preview_bills('2027-02-01', null) where title = 'Tuition'$$, 0);
select pg_temp.check_count('receipts and bills agree', $$select 1 from fee_invoices i where amount_paid <> coalesce((select sum(t.amount_paid) from transactions t join receipts r on r.id = t.receipt_id where t.invoice_id = i.id and r.cancelled_at is null), 0)$$, 0);
-- Three more in the class: one better, one equal to the first child and one who fails.
insert into students (id, full_name, admission_no, class_id, section_id) select ('50000000-0000-0000-0000-00000000001' || n)::uuid, 'S' || n, 'T-1' || n, '20000000-0000-0000-0000-000000000001', '30000000-0000-0000-0000-000000000001' from generate_series(1, 4) n;
select pg_temp.check_count('admin saves marks', $$select 1 where save_marks('60000000-0000-0000-0000-000000000001', '40000000-0000-0000-0000-000000000001', '30000000-0000-0000-0000-000000000001', '{"50000000-0000-0000-0000-000000000011":{"status":"Marked","marks":45.5},"50000000-0000-0000-0000-000000000012":{"status":"Marked","marks":40},"50000000-0000-0000-0000-000000000013":{"status":"Marked","marks":16},"50000000-0000-0000-0000-000000000014":{"status":"Absent"}}') = 4$$, 1);
select pg_temp.check_count('ranks are shared and only for those who passed', $$select 1 where (select jsonb_object_agg(s ->> 'admission_no', s -> 'rank') from jsonb_array_elements(exam_results('60000000-0000-0000-0000-000000000001', '30000000-0000-0000-0000-000000000001') -> 'students') s) = '{"T-1":2,"T-11":1,"T-12":2,"T-13":null,"T-14":null}'$$, 1);
select pg_temp.check_refused('a maximum below a mark', 'update exam_papers set max_marks = 45');
select pg_temp.check_allowed('a new maximum', 'update exam_papers set max_marks = 60');
select pg_temp.check_count('reaches the marks', 'select * from exam_marks where max_marks <> 60', 0);
select pg_temp.check_clash('removing a paper with marks', $$select save_papers('60000000-0000-0000-0000-000000000001', '20000000-0000-0000-0000-000000000001', '[]')$$);
select pg_temp.check_count('clearing a mark', $$select 1 where save_marks('60000000-0000-0000-0000-000000000001', '40000000-0000-0000-0000-000000000001', '30000000-0000-0000-0000-000000000001', '{"50000000-0000-0000-0000-000000000014":null}') = 1$$, 1);
select pg_temp.check_count('leaves it missing', $$select 1 where exam_progress('60000000-0000-0000-0000-000000000001') -> 0 -> 'papers' -> 0 ->> 'missing' = '1'$$, 1);
select pg_temp.check_allowed('admin publishes results', 'update exams set results_published = true');
select pg_temp.check_refused('admin edits published marks', 'update exam_marks set marks_obtained = 1');
select pg_temp.check_refused('admin edits a published paper', 'update exam_papers set max_marks = 70');
select pg_temp.check_clash('admin saves published marks', $$select save_marks('60000000-0000-0000-0000-000000000001', '40000000-0000-0000-0000-000000000001', '30000000-0000-0000-0000-000000000001', '{}')$$);
update students set class_id = '20000000-0000-0000-0000-000000000002', section_id = '30000000-0000-0000-0000-000000000002' where id = '50000000-0000-0000-0000-000000000012';
select pg_temp.check_count('results keep a student who moved up', $$select 1 from jsonb_array_elements(exam_results('60000000-0000-0000-0000-000000000001', '30000000-0000-0000-0000-000000000001') -> 'students') s where s ->> 'admission_no' = 'T-12'$$, 1);
select pg_temp.act_as('00000000-0000-0000-0000-000000000005');
select pg_temp.check_count('parent sees own child''s result as the school does', $$select 1 from child_result('60000000-0000-0000-0000-000000000001', '50000000-0000-0000-0000-000000000001') r where r -> 'student' ->> 'rank' = '2' and r -> 'student' ->> 'admission_no' = 'T-1' and r ->> 'section' = 'T1 A'$$, 1);
select pg_temp.check_count('parent asks for another child''s result', $$select 1 where child_result('60000000-0000-0000-0000-000000000001', '50000000-0000-0000-0000-000000000011') is not null$$, 0);
reset role;
update exams set show_rank = false;
select pg_temp.act_as('00000000-0000-0000-0000-000000000005');
select pg_temp.check_count('a hidden rank is not sent', $$select 1 from child_result('60000000-0000-0000-0000-000000000001', '50000000-0000-0000-0000-000000000001') r where r -> 'student' -> 'rank' = 'null'$$, 1);
select pg_temp.act_as('00000000-0000-0000-0000-000000000001');
select pg_temp.check_allowed('admin marks an old day', $$insert into attendance (student_id, date) values ('50000000-0000-0000-0000-000000000001', app.school_today() - 60)$$);
select pg_temp.check_refused('admin marks tomorrow', $$insert into attendance (student_id, date) values ('50000000-0000-0000-0000-000000000001', app.school_today() + 1)$$);
select pg_temp.act_as('00000000-0000-0000-0000-000000000006');
select pg_temp.check_count('student sees published marks', 'select * from exam_marks', 1);
reset role;
select pg_temp.check_count('there are fees to hide', $$select 1 where exists (select 1 from fee_invoices where student_id = '50000000-0000-0000-0000-000000000001') and exists (select 1 from receipts) and exists (select 1 from transactions) and exists (select 1 from fee_structures)$$, 1);
select pg_temp.act_as('00000000-0000-0000-0000-000000000006');
select pg_temp.check_count('student sees no fees', 'select 1 from fee_invoices union all select 1 from receipts union all select 1 from transactions union all select 1 from fee_structures union all select 1 from student_fees union all select 1 from fee_accounts', 0);
select pg_temp.check_count('the fee reports are empty for a student', $$select 1 where fee_collection(current_date - 400, current_date + 400) = '{"receipts": [], "fees": []}' and (select balance = 0 and students = 0 from fee_totals())$$, 1);
select pg_temp.check_count('student sees only own profile', 'select * from profiles', 1);
select pg_temp.check_count('student sees only own record', 'select * from students', 1);
select pg_temp.check_count('student reads shared remarks only', $$select 1 from family_remarks('50000000-0000-0000-0000-000000000001')$$, 1);
select pg_temp.check_count('student sees the published remark', $$select 1 where child_result('60000000-0000-0000-0000-000000000001', '50000000-0000-0000-0000-000000000001') -> 'student' ->> 'remark' = 'Works hard'$$, 1);
select pg_temp.check_count('student sees own result and week', $$select 1 from family_timetable('50000000-0000-0000-0000-000000000001') union all select 1 where child_result('60000000-0000-0000-0000-000000000001', '50000000-0000-0000-0000-000000000001') is not null$$, 2);
select pg_temp.check_count('student cannot see a classmate''s result', $$select 1 where child_result('60000000-0000-0000-0000-000000000001', '50000000-0000-0000-0000-000000000011') is not null$$, 0);
select pg_temp.check_refused('student edits own record', $$update students set dob = '2015-01-01'$$);
select pg_temp.check_refused('student removes an account', $$select remove_student_account('50000000-0000-0000-0000-000000000001')$$);
select pg_temp.act_as('00000000-0000-0000-0000-000000000003');
select pg_temp.check_clash('teacher saves published marks', $$select save_marks('60000000-0000-0000-0000-000000000001', '40000000-0000-0000-0000-000000000001', '30000000-0000-0000-0000-000000000001', '{}')$$);
select pg_temp.check_clash('teacher changes a published remark', $$select 1 where save_exam_remarks('60000000-0000-0000-0000-000000000001', '30000000-0000-0000-0000-000000000001', '{"50000000-0000-0000-0000-000000000001": null}') = 1$$);
select pg_temp.check_allowed('teacher deletes own remark', $$delete from student_remarks where id = 'f0000000-0000-0000-0000-000000000001'$$);
select pg_temp.check_refused('teacher clears published marks', 'delete from exam_marks');
select pg_temp.check_refused('teacher edits published marks', 'update exam_marks set marks_obtained = 50');

\echo Practice quizzes
select pg_temp.act_as('00000000-0000-0000-0000-000000000006');
select pg_temp.check_count('student sees shared quizzes, not the answers', $$select 1 from quizzes union all select 1 from quiz_questions$$, 1);
select pg_temp.check_count('the paper has no answers', $$select 1 where quiz_paper('d0000000-0000-0000-0000-000000000001') -> 'questions' -> 0 = '{"text":"2+2","options":["3","4"]}' and quiz_paper('d0000000-0000-0000-0000-000000000001')::text !~ 'answer|why'$$, 1);
select pg_temp.check_missing('student answers a draft', $$select finish_quiz('e0000000-0000-0000-0000-000000000001', 'd0000000-0000-0000-0000-000000000002', 1, '{1,0}')$$);
select pg_temp.check_refused('too few answers', $$select finish_quiz('e0000000-0000-0000-0000-000000000001', 'd0000000-0000-0000-0000-000000000001', 1, '{1}')$$);
select pg_temp.check_refused('an option that is not there', $$select finish_quiz('e0000000-0000-0000-0000-000000000001', 'd0000000-0000-0000-0000-000000000001', 1, '{2,0}')$$);
select pg_temp.check_allowed('student answers', $$select finish_quiz('e0000000-0000-0000-0000-000000000001', 'd0000000-0000-0000-0000-000000000001', 1, '{1,NULL}')$$);
select pg_temp.check_allowed('the same answers sent again', $$select finish_quiz('e0000000-0000-0000-0000-000000000001', 'd0000000-0000-0000-0000-000000000001', 1, '{1,NULL}')$$);
select pg_temp.check_allowed('a second try', $$select finish_quiz('e0000000-0000-0000-0000-000000000002', 'd0000000-0000-0000-0000-000000000001', 1, '{1,1}')$$);
select pg_temp.check_count('marked once each', $$select 1 from quiz_attempts where score = 1 and total = 2$$, 2);
select pg_temp.check_count('the review shows the answers', $$select 1 where quiz_review('e0000000-0000-0000-0000-000000000001') -> 'questions' -> 1 ->> 'why' = 'Double 3'$$, 1);
select pg_temp.check_refused('student changes a score', $$update quiz_attempts set score = 2$$);
select pg_temp.check_refused('student adds an attempt', $$insert into quiz_attempts values ('e0000000-0000-0000-0000-000000000005', 'd0000000-0000-0000-0000-000000000001', '50000000-0000-0000-0000-000000000001', '{1,0}', 2, 2)$$);
select pg_temp.check_refused('student writes a quiz', $$select save_quiz('d0000000-0000-0000-0000-000000000005', 'Sums', '[{"text":"2+2","options":["3","4"],"answer":1,"why":""},{"text":"3+3","options":["6","7","8"],"answer":0,"why":"Double 3"}]', '40000000-0000-0000-0000-000000000001', '30000000-0000-0000-0000-000000000001', true)$$);
select pg_temp.check_refused('student shares a draft', $$update quizzes set shared = true$$);
select pg_temp.check_refused('student deletes a quiz', $$delete from quizzes$$);
select pg_temp.check_count('student sees no quiz results', $$select 1 where quiz_results('d0000000-0000-0000-0000-000000000001') is not null$$, 0);
select pg_temp.act_as('00000000-0000-0000-0000-000000000005');
select pg_temp.check_count('parent sees the review of own child', $$select 1 where quiz_review('e0000000-0000-0000-0000-000000000001') ->> 'score' = '1'$$, 1);
select pg_temp.act_as('00000000-0000-0000-0000-000000000003');
select pg_temp.check_count('teacher sees who tried', $$select 1 from jsonb_array_elements(quiz_results('d0000000-0000-0000-0000-000000000001') -> 'students') s where s ->> 'tries' = '2' and s ->> 'first' = '1'$$, 1);
select pg_temp.check_count('and which questions were right', $$select 1 where quiz_results('d0000000-0000-0000-0000-000000000001') -> 'right' = '[1, 0]'$$, 1);
do $$ begin
  begin perform save_quiz('d0000000-0000-0000-0000-000000000001', 'Sums', '[{"text":"2+2","options":["3","4"],"answer":1,"why":""}]'); exception when sqlstate 'QZ001' then raise notice 'ok   an answered quiz keeps its questions (refused)'; return; end;
  raise exception 'FAIL an answered quiz lost a question';
end $$;
select pg_temp.check_allowed('teacher corrects an answer', $$select save_quiz('d0000000-0000-0000-0000-000000000001', 'Sums', '[{"text":"2+2","options":["3","4"],"answer":1,"why":""},{"text":"3+3","options":["6","7","8"],"answer":1,"why":"Double 3"}]')$$);
select pg_temp.check_count('teacher sees no quizzes of colleagues', $$select * from quizzes$$, 2);
select pg_temp.check_allowed('teacher hides the quiz', $$update quizzes set shared = false where id = 'd0000000-0000-0000-0000-000000000001'$$);
select pg_temp.act_as('00000000-0000-0000-0000-000000000006');
select pg_temp.check_count('scores follow the correction', $$select 1 from quiz_attempts where score = 2$$, 1);
select pg_temp.check_count('a hidden quiz is closed', $$select 1 from quizzes union all select 1 where quiz_paper('d0000000-0000-0000-0000-000000000001') is not null or quiz_review('e0000000-0000-0000-0000-000000000001') is not null$$, 0);
select pg_temp.check_missing('and takes no answers', $$select finish_quiz('e0000000-0000-0000-0000-000000000003', 'd0000000-0000-0000-0000-000000000001', 1, '{1,0}')$$);
reset role;
update subjects set teacher_id = null where id = '40000000-0000-0000-0000-000000000001'; delete from timetables where subject_id = '40000000-0000-0000-0000-000000000001';
select pg_temp.act_as('00000000-0000-0000-0000-000000000003');
select pg_temp.check_count('a former teacher sees no results', $$select 1 where quiz_results('d0000000-0000-0000-0000-000000000001') is not null$$, 0);
select pg_temp.check_refused('a former teacher sets a quiz', $$select save_quiz('d0000000-0000-0000-0000-000000000006', 'Sums', '[{"text":"2+2","options":["3","4"],"answer":1,"why":""},{"text":"3+3","options":["6","7","8"],"answer":0,"why":"Double 3"}]', '40000000-0000-0000-0000-000000000001', '30000000-0000-0000-0000-000000000001', true)$$);
select pg_temp.act_as('00000000-0000-0000-0000-000000000001');
select pg_temp.check_count('admin sees results', $$select 1 where quiz_results('d0000000-0000-0000-0000-000000000001') is not null$$, 1);
select pg_temp.check_allowed('admin deletes quizzes', $$delete from quizzes$$);
select pg_temp.check_count('admin reads and deletes remarks', $$select * from student_remarks$$, 1);
select pg_temp.check_allowed('admin deletes a remark', $$delete from student_remarks$$);

\echo Leave
select pg_temp.act_as('00000000-0000-0000-0000-000000000003');
select pg_temp.check_allowed('teacher asks for leave', $$select request_leave('f1000000-0000-0000-0000-000000000001', 'Casual', app.school_today() + 1, app.school_today() + 2, false, 'Wedding')$$);
do $$ begin
  begin perform request_leave('f1000000-0000-0000-0000-000000000002', 'Casual', app.school_today() + 2, app.school_today() + 5, false, 'Wedding'); exception when sqlstate 'LV001' then raise notice 'ok   the same days twice (refused)'; return; end;
  raise exception 'FAIL the same days twice: was allowed';
end $$;
select pg_temp.check_refused('half of two days', $$select request_leave('f1000000-0000-0000-0000-000000000002', 'Casual', app.school_today() + 8, app.school_today() + 9, true, 'Wedding')$$);
select pg_temp.check_refused('an unknown kind', $$select request_leave('f1000000-0000-0000-0000-000000000002', 'Party', app.school_today() + 8, app.school_today() + 9, false, 'Wedding')$$);
select pg_temp.check_refused('leave long ago', $$select request_leave('f1000000-0000-0000-0000-000000000002', 'Casual', app.school_today() + -31, app.school_today() + -31, false, 'Wedding')$$);
select pg_temp.check_allowed('teacher asks for more', $$select request_leave('f1000000-0000-0000-0000-000000000002', 'Casual', app.school_today() + 8, app.school_today() + 8, false, 'Wedding')$$);
select pg_temp.check_refused('teacher approves own leave', $$select decide_leave('f1000000-0000-0000-0000-000000000001', true)$$);
select pg_temp.check_refused('teacher changes a request', $$update staff_leave set status = 'Approved'$$);
select pg_temp.check_refused('teacher adds past the function', $$insert into staff_leave (id, staff_id, kind, starts, ends, reason) values ('f1000000-0000-0000-0000-000000000009', '00000000-0000-0000-0000-000000000003', 'Casual', current_date, current_date, 'x')$$);
select pg_temp.act_as('00000000-0000-0000-0000-000000000004');
select pg_temp.check_count('other teacher sees no leave', $$select * from staff_leave$$, 0);
select pg_temp.check_missing('other teacher withdraws it', $$select withdraw_leave('f1000000-0000-0000-0000-000000000001')$$);
select pg_temp.act_as('00000000-0000-0000-0000-000000000002');
select pg_temp.check_count('clerk sees no leave of others', $$select * from staff_leave$$, 0);
select pg_temp.check_allowed('clerk asks for leave', $$select request_leave('f1000000-0000-0000-0000-000000000003', 'Casual', app.school_today() + 1, app.school_today() + 2, false, 'Wedding')$$);
select pg_temp.check_refused('clerk decides', $$select decide_leave('f1000000-0000-0000-0000-000000000001', true)$$);
select pg_temp.act_as('00000000-0000-0000-0000-000000000005');
select pg_temp.check_count('parent sees no leave', $$select * from staff_leave$$, 0);
select pg_temp.check_refused('parent asks for leave', $$select request_leave('f1000000-0000-0000-0000-000000000004', 'Casual', app.school_today() + 1, app.school_today() + 2, false, 'Wedding')$$);
select pg_temp.act_as('00000000-0000-0000-0000-000000000006');
select pg_temp.check_count('student sees no leave', $$select * from staff_leave$$, 0);
select pg_temp.check_refused('student asks for leave', $$select request_leave('f1000000-0000-0000-0000-000000000004', 'Casual', app.school_today() + 1, app.school_today() + 2, false, 'Wedding')$$);
select pg_temp.act_as('00000000-0000-0000-0000-000000000001');
select pg_temp.check_count('admin sees all requests', $$select * from staff_leave$$, 3);
select pg_temp.check_refused('admin asks for leave', $$select request_leave('f1000000-0000-0000-0000-000000000004', 'Casual', app.school_today() + 1, app.school_today() + 2, false, 'Wedding')$$);
select pg_temp.check_allowed('admin approves', $$select decide_leave('f1000000-0000-0000-0000-000000000001', true, ' ')$$);
select pg_temp.check_allowed('admin declines', $$select decide_leave('f1000000-0000-0000-0000-000000000002', false, 'Exam day')$$);
select pg_temp.check_count('decisions are kept', $$select 1 from staff_leave where (status = 'Approved' and reply is null or status = 'Declined' and reply = 'Exam day') and decided_by = auth.uid()$$, 2);
select pg_temp.act_as('00000000-0000-0000-0000-000000000003');
select pg_temp.check_missing('teacher withdraws a declined request', $$select withdraw_leave('f1000000-0000-0000-0000-000000000002')$$);
select pg_temp.check_allowed('declined days are free again', $$select request_leave('f1000000-0000-0000-0000-000000000005', 'Casual', app.school_today() + 8, app.school_today() + 8, false, 'Wedding')$$);
select pg_temp.act_as('00000000-0000-0000-0000-000000000001');
do $$ begin
  begin perform decide_leave('f1000000-0000-0000-0000-000000000002', true); exception when sqlstate 'LV001' then raise notice 'ok   approving over another request (refused)'; return; end;
  raise exception 'FAIL approving over another request: was allowed';
end $$;
select pg_temp.act_as('00000000-0000-0000-0000-000000000003');
select pg_temp.check_allowed('teacher withdraws approved leave before it starts', $$select withdraw_leave('f1000000-0000-0000-0000-000000000001')$$);
select pg_temp.act_as('00000000-0000-0000-0000-000000000001');
select pg_temp.check_missing('admin approves what was withdrawn', $$select decide_leave('f1000000-0000-0000-0000-000000000001', true)$$);
reset role;
update staff_leave set starts = app.school_today(), ends = app.school_today(), status = 'Approved' where id = 'f1000000-0000-0000-0000-000000000005';
select pg_temp.act_as('00000000-0000-0000-0000-000000000003');
select pg_temp.check_missing('leave that has begun is not withdrawn', $$select withdraw_leave('f1000000-0000-0000-0000-000000000005')$$);

\echo Meetings
reset role;
update subjects set teacher_id = '00000000-0000-0000-0000-000000000003' where id = '40000000-0000-0000-0000-000000000001'; delete from staff_leave;
select pg_temp.act_as('00000000-0000-0000-0000-000000000003');
select pg_temp.check_refused('teacher sets a meeting', $$select save_meeting('f2000000-0000-0000-0000-000000000001', 'Meeting', null, app.school_today() + 3, '09:00', '10:00', 10::smallint, '{20000000-0000-0000-0000-000000000001}')$$);
select pg_temp.act_as('00000000-0000-0000-0000-000000000001');
select pg_temp.check_refused('a meeting in the past', $$select save_meeting('f2000000-0000-0000-0000-000000000001', 'Meeting', null, app.school_today() + -1, '09:00', '10:00', 10::smallint, '{20000000-0000-0000-0000-000000000001}')$$);
select pg_temp.check_refused('a slot longer than the meeting', $$select save_meeting('f2000000-0000-0000-0000-000000000001', 'Meeting', null, app.school_today() + 3, '09:00', '09:20', 30::smallint, '{20000000-0000-0000-0000-000000000001}')$$);
select pg_temp.check_allowed('admin sets a meeting', $$select save_meeting('f2000000-0000-0000-0000-000000000001', 'Meeting', null, app.school_today() + 3, '09:00', '10:00', 10::smallint, '{20000000-0000-0000-0000-000000000001}')$$);
select pg_temp.check_count('teachers of the class take part', $$select 1 from meeting_teachers('f2000000-0000-0000-0000-000000000001') where full_name = 'Teacher One' and booked = 0$$, 1);
select pg_temp.check_count('others do not', $$select 1 from meeting_teachers('f2000000-0000-0000-0000-000000000001') where full_name = 'Teacher Two'$$, 0);
select pg_temp.act_as('00000000-0000-0000-0000-000000000005');
select pg_temp.check_count('parent sees the meeting', $$select 1 where family_meetings('50000000-0000-0000-0000-000000000001') -> 0 -> 'teachers' -> 0 ->> 'full_name' = 'Teacher One'$$, 1);
select pg_temp.check_count('not of another child', $$select 1 where family_meetings('50000000-0000-0000-0000-000000000002') <> '[]' or exists (select 1 from meetings) or meeting_sheet('f2000000-0000-0000-0000-000000000001', '00000000-0000-0000-0000-000000000003') is not null$$, 0);
select pg_temp.check_refused('a time between slots', $$select book_slot('f2000000-0000-0000-0000-000000000001', '00000000-0000-0000-0000-000000000003', '50000000-0000-0000-0000-000000000001', '09:05')$$);
select pg_temp.check_refused('a time after the last slot', $$select book_slot('f2000000-0000-0000-0000-000000000001', '00000000-0000-0000-0000-000000000003', '50000000-0000-0000-0000-000000000001', '10:00')$$);
select pg_temp.check_refused('another child', $$select book_slot('f2000000-0000-0000-0000-000000000001', '00000000-0000-0000-0000-000000000003', '50000000-0000-0000-0000-000000000002', '09:10')$$);
select pg_temp.check_refused('a teacher of another class', $$select book_slot('f2000000-0000-0000-0000-000000000001', '00000000-0000-0000-0000-000000000004', '50000000-0000-0000-0000-000000000001', '09:10')$$);
select pg_temp.check_allowed('parent books', $$select book_slot('f2000000-0000-0000-0000-000000000001', '00000000-0000-0000-0000-000000000003', '50000000-0000-0000-0000-000000000001', '09:10')$$);
select pg_temp.check_allowed('parent moves the booking', $$select book_slot('f2000000-0000-0000-0000-000000000001', '00000000-0000-0000-0000-000000000003', '50000000-0000-0000-0000-000000000001', '09:20')$$);
select pg_temp.check_count('one booking is left', $$select 1 where family_meetings('50000000-0000-0000-0000-000000000001') -> 0 -> 'teachers' -> 0 -> 'taken' = '["09:20"]' and family_meetings('50000000-0000-0000-0000-000000000001') -> 0 -> 'teachers' -> 0 ->> 'booked' = '09:20'$$, 1);
select pg_temp.check_refused('parent blocks a time', $$select hold_slot('f2000000-0000-0000-0000-000000000001', '00000000-0000-0000-0000-000000000003', '09:30')$$);
select pg_temp.check_refused('parent reads bookings directly', $$select * from meeting_bookings$$);
select pg_temp.act_as('00000000-0000-0000-0000-000000000006');
select pg_temp.check_refused('student books', $$select book_slot('f2000000-0000-0000-0000-000000000001', '00000000-0000-0000-0000-000000000003', '50000000-0000-0000-0000-000000000001', '09:30')$$);
select pg_temp.check_count('student sees no meetings', $$select 1 where family_meetings('50000000-0000-0000-0000-000000000001') <> '[]'$$, 0);
select pg_temp.act_as('00000000-0000-0000-0000-000000000004');
select pg_temp.check_count('other teacher sees no meeting', $$select 1 from meetings union all select 1 where meeting_sheet('f2000000-0000-0000-0000-000000000001', '00000000-0000-0000-0000-000000000003') is not null$$, 0);
select pg_temp.check_refused('other teacher frees a time', $$select free_slot('f2000000-0000-0000-0000-000000000001', '00000000-0000-0000-0000-000000000003', '09:20')$$);
select pg_temp.check_refused('a teacher who takes no part', $$select hold_slot('f2000000-0000-0000-0000-000000000001', '00000000-0000-0000-0000-000000000004', '09:30')$$);
select pg_temp.act_as('00000000-0000-0000-0000-000000000003');
select pg_temp.check_count('teacher sees who comes', $$select 1 where meeting_sheet('f2000000-0000-0000-0000-000000000001', '00000000-0000-0000-0000-000000000003') -> 'taken' -> 0 ->> 'student' = 'Child'$$, 1);
select pg_temp.check_clash('a taken time', $$select hold_slot('f2000000-0000-0000-0000-000000000001', '00000000-0000-0000-0000-000000000003', '09:20')$$);
select pg_temp.check_allowed('teacher keeps a time free', $$select hold_slot('f2000000-0000-0000-0000-000000000001', '00000000-0000-0000-0000-000000000003', '09:30')$$);
select pg_temp.check_refused('teacher books a student of another class', $$select hold_slot('f2000000-0000-0000-0000-000000000001', '00000000-0000-0000-0000-000000000003', '09:40', '50000000-0000-0000-0000-000000000002')$$);
select pg_temp.check_refused('teacher deletes the meeting', $$delete from meetings$$);
select pg_temp.act_as('00000000-0000-0000-0000-000000000005');
select pg_temp.check_clash('parent takes a blocked time', $$select book_slot('f2000000-0000-0000-0000-000000000001', '00000000-0000-0000-0000-000000000003', '50000000-0000-0000-0000-000000000001', '09:30')$$);
select pg_temp.check_allowed('parent cancels', $$select cancel_slot('f2000000-0000-0000-0000-000000000001', '00000000-0000-0000-0000-000000000003', '50000000-0000-0000-0000-000000000001')$$);
select pg_temp.act_as('00000000-0000-0000-0000-000000000003');
select pg_temp.check_allowed('teacher books for a parent who called', $$select hold_slot('f2000000-0000-0000-0000-000000000001', '00000000-0000-0000-0000-000000000003', '09:40', '50000000-0000-0000-0000-000000000001')$$);
select pg_temp.act_as('00000000-0000-0000-0000-000000000001');
do $$ begin
  begin perform save_meeting('f2000000-0000-0000-0000-000000000001', 'Meeting', null, app.school_today() + 3, '09:00', '10:00', 5::smallint, '{20000000-0000-0000-0000-000000000001}'); exception when sqlstate 'MT001' then raise notice 'ok   changing the time of booked slots (refused)'; return; end;
  raise exception 'FAIL changing the time of booked slots: was allowed';
end $$;
select pg_temp.check_allowed('the title can still change', $$select save_meeting('f2000000-0000-0000-0000-000000000001', 'New title', null, app.school_today() + 3, '09:00', '10:00', 10::smallint, '{20000000-0000-0000-0000-000000000001}')$$);
select pg_temp.check_allowed('admin frees a time', $$select free_slot('f2000000-0000-0000-0000-000000000001', '00000000-0000-0000-0000-000000000003', '09:30')$$);
reset role;
insert into staff_leave (id, staff_id, kind, starts, ends, reason, status) values ('f2000000-0000-0000-0000-000000000008', '00000000-0000-0000-0000-000000000003', 'Casual', app.school_today() + 3, app.school_today() + 3, 'x', 'Approved');
select pg_temp.act_as('00000000-0000-0000-0000-000000000005');
do $$ begin
  begin perform book_slot('f2000000-0000-0000-0000-000000000001', '00000000-0000-0000-0000-000000000003', '50000000-0000-0000-0000-000000000001', '09:10'); exception when sqlstate 'MT002' then raise notice 'ok   booking a teacher on leave (refused)'; return; end;
  raise exception 'FAIL booking a teacher on leave: was allowed';
end $$;
reset role;
update meetings set held_on = app.school_today();
select pg_temp.act_as('00000000-0000-0000-0000-000000000005');
select pg_temp.check_missing('booking on the day itself', $$select book_slot('f2000000-0000-0000-0000-000000000001', '00000000-0000-0000-0000-000000000003', '50000000-0000-0000-0000-000000000001', '09:10')$$);
select pg_temp.check_missing('cancelling on the day itself', $$select cancel_slot('f2000000-0000-0000-0000-000000000001', '00000000-0000-0000-0000-000000000003', '50000000-0000-0000-0000-000000000001')$$);
select pg_temp.act_as('00000000-0000-0000-0000-000000000003');
select pg_temp.check_allowed('teacher still frees a time', $$select free_slot('f2000000-0000-0000-0000-000000000001', '00000000-0000-0000-0000-000000000003', '09:40')$$);
select pg_temp.act_as('00000000-0000-0000-0000-000000000002');
select pg_temp.check_count('clerk sees no meetings', $$select 1 from meetings union all select 1 from meeting_teachers('f2000000-0000-0000-0000-000000000001')$$, 0);
select pg_temp.act_as('00000000-0000-0000-0000-000000000001');
select pg_temp.check_allowed('admin deletes a meeting', $$delete from meetings$$);

\echo Deactivated account
\echo Substitutes
reset role;
delete from timetables; delete from staff_leave; delete from subjects where teacher_id = '00000000-0000-0000-0000-000000000004';
delete from school_timings;
insert into periods values (1, '00:00', '00:01'), (2, '00:01', '23:59:59') on conflict (period_no) do update set start_time = excluded.start_time, end_time = excluded.end_time;
insert into timetables (class_id, section_id, day_of_week, period_no, subject_id, teacher_id) select '20000000-0000-0000-0000-000000000001', '30000000-0000-0000-0000-000000000001', extract(isodow from app.school_today() + n), p, '40000000-0000-0000-0000-000000000001', '00000000-0000-0000-0000-000000000003' from generate_series(0, 1) n, generate_series(1, 2) p;
select pg_temp.act_as('00000000-0000-0000-0000-000000000004');
select pg_temp.check_refused('teacher reads substitutes directly', $$select * from substitutions$$);
select pg_temp.check_refused('teacher chooses a substitute', $$select save_cover(app.school_today() + 0, '[{"section": "30000000-0000-0000-0000-000000000001", "period": 1, "teacher": "00000000-0000-0000-0000-000000000004"}]')$$);
select pg_temp.check_refused('teacher records an absence', $$select record_absence('f3000000-0000-0000-0000-000000000001', '00000000-0000-0000-0000-000000000003', app.school_today())$$);
select pg_temp.check_count('teacher sees no plan', $$select 1 where cover_day(app.school_today()) is not null$$, 0);
select pg_temp.check_count('nor the students of a section not taught', $$select * from students where section_id = '30000000-0000-0000-0000-000000000001'$$, 0);
select pg_temp.act_as('00000000-0000-0000-0000-000000000001');
select pg_temp.check_refused('substitute for a teacher who is here', $$select save_cover(app.school_today() + 0, '[{"section": "30000000-0000-0000-0000-000000000001", "period": 1, "teacher": "00000000-0000-0000-0000-000000000004"}]')$$);
select pg_temp.check_refused('absence in the past', $$select record_absence('f3000000-0000-0000-0000-000000000001', '00000000-0000-0000-0000-000000000003', app.school_today() - 1)$$);
select pg_temp.check_refused('absence of a clerk', $$select record_absence('f3000000-0000-0000-0000-000000000001', '00000000-0000-0000-0000-000000000002', app.school_today())$$);
select pg_temp.check_allowed('admin records an absence', $$select record_absence('f3000000-0000-0000-0000-000000000001', '00000000-0000-0000-0000-000000000003', app.school_today())$$);
select pg_temp.check_count('one lesson still to come has no teacher', $$select 1 where uncovered_lessons() = 1$$, 1);
select pg_temp.check_count('the plan lists both lessons', $$select 1 where jsonb_array_length(cover_day(app.school_today()) -> 'lessons') = 2$$, 1);
select pg_temp.check_count('the one who is away is not offered', $$select 1 from jsonb_array_elements(cover_day(app.school_today()) -> 'teachers') t where t ->> 'full_name' = 'Teacher One'$$, 0);
select pg_temp.check_refused('a clerk as the substitute', $$select save_cover(app.school_today() + 0, '[{"section": "30000000-0000-0000-0000-000000000001", "period": 1, "teacher": "00000000-0000-0000-0000-000000000002"}]')$$);
select pg_temp.check_refused('the same teacher as the substitute', $$select save_cover(app.school_today() + 0, '[{"section": "30000000-0000-0000-0000-000000000001", "period": 1, "teacher": "00000000-0000-0000-0000-000000000003"}]')$$);
select pg_temp.check_refused('a substitute tomorrow, when nobody is away', $$select save_cover(app.school_today() + 1, '[{"section": "30000000-0000-0000-0000-000000000001", "period": 1, "teacher": "00000000-0000-0000-0000-000000000004"}]')$$);
select pg_temp.check_refused('a substitute yesterday', $$select save_cover(app.school_today() + -1, '[{"section": "30000000-0000-0000-0000-000000000001", "period": 1, "teacher": "00000000-0000-0000-0000-000000000004"}]')$$);
select pg_temp.check_allowed('admin chooses a substitute', $$select save_cover(app.school_today() + 0, '[{"section": "30000000-0000-0000-0000-000000000001", "period": 1, "teacher": "00000000-0000-0000-0000-000000000004"}]')$$);
select pg_temp.act_as('00000000-0000-0000-0000-000000000004');
select pg_temp.check_count('substitute sees the lesson', $$select 1 from my_covers() where absent = 'Teacher One' and period = 1$$, 1);
select pg_temp.check_count('and the students that day', $$select * from students where section_id = '30000000-0000-0000-0000-000000000001' and id = '50000000-0000-0000-0000-000000000001'$$, 1);
select pg_temp.check_refused('but enters no marks for them', $$select 1 where app.can_enter_marks('40000000-0000-0000-0000-000000000001', '30000000-0000-0000-0000-000000000001')$$);
select pg_temp.act_as('00000000-0000-0000-0000-000000000003');
select pg_temp.check_count('others see no lesson of theirs', $$select * from my_covers()$$, 0);
select pg_temp.act_as('00000000-0000-0000-0000-000000000005');
select pg_temp.check_count('parent sees who comes', $$select 1 from family_covers('50000000-0000-0000-0000-000000000001') where teacher = 'Teacher Two'$$, 1);
select pg_temp.check_count('not for another child', $$select 1 from family_covers('50000000-0000-0000-0000-000000000002')$$, 0);
reset role; set constraints all immediate; set constraints all deferred;
select pg_temp.check_count('a substitute who fits is kept', $$select * from substitutions$$, 1);
delete from timetables where period_no = 1;
set constraints all immediate; set constraints all deferred;
select pg_temp.check_count('a removed lesson loses its substitute', $$select * from substitutions$$, 0);
insert into substitutions select app.school_today(), '30000000-0000-0000-0000-000000000001', 2, '40000000-0000-0000-0000-000000000001', '00000000-0000-0000-0000-000000000003', '00000000-0000-0000-0000-000000000004';
select pg_temp.act_as('00000000-0000-0000-0000-000000000001');
select pg_temp.check_allowed('admin takes the leave back', $$select decide_leave('f3000000-0000-0000-0000-000000000001', false)$$);
reset role; set constraints all immediate; set constraints all deferred;
select pg_temp.check_count('no leave, no substitute', $$select * from substitutions$$, 0);

\echo Year report
reset role;
insert into academic_years (id, name, start_date, end_date) values ('10000000-0000-0000-0000-000000000009', 'Year', app.school_today() - 100, app.school_today() + 100);
insert into subjects (id, name, code, class_id) values ('40000000-0000-0000-0000-000000000008', 'Lab', 'LAB', '20000000-0000-0000-0000-000000000001');
insert into exams (id, academic_year_id, name, term) values ('60000000-0000-0000-0000-000000000008', '10000000-0000-0000-0000-000000000009', 'Half', '1'), ('60000000-0000-0000-0000-000000000009', '10000000-0000-0000-0000-000000000009', 'Final', '2');
insert into exam_papers (exam_id, subject_id, max_marks) values ('60000000-0000-0000-0000-000000000008', '40000000-0000-0000-0000-000000000001', 50), ('60000000-0000-0000-0000-000000000009', '40000000-0000-0000-0000-000000000001', 100), ('60000000-0000-0000-0000-000000000009', '40000000-0000-0000-0000-000000000008', 20);
insert into exam_marks (exam_id, subject_id, student_id, marks_obtained) values ('60000000-0000-0000-0000-000000000008', '40000000-0000-0000-0000-000000000001', '50000000-0000-0000-0000-000000000001', 10), ('60000000-0000-0000-0000-000000000009', '40000000-0000-0000-0000-000000000001', '50000000-0000-0000-0000-000000000001', 45), ('60000000-0000-0000-0000-000000000009', '40000000-0000-0000-0000-000000000008', '50000000-0000-0000-0000-000000000001', 15);
select pg_temp.act_as('00000000-0000-0000-0000-000000000003');
select pg_temp.check_refused('teacher sets the year report', $$select save_year_report('10000000-0000-0000-0000-000000000009', '{"60000000-0000-0000-0000-000000000008": 40, "60000000-0000-0000-0000-000000000009": 60}', '{"Lower": {"pass_percent": 33, "total_pass": null, "best_of": null, "always": [], "part_passes": [], "grades": [{"grade":"P","from":33},{"grade":"F","from":0}], "activities": ["Sports"], "scale": ["A", "B"], "show_grades": true, "show_total": true, "show_division": false, "show_rank": true}}', '{"20000000-0000-0000-0000-000000000001": "Lower"}', true)$$);
select pg_temp.check_refused('teacher publishes the year', $$select publish_year_report('10000000-0000-0000-0000-000000000009', true)$$);
select pg_temp.act_as('00000000-0000-0000-0000-000000000001');
select pg_temp.check_refused('weights below 100', $$select save_year_report('10000000-0000-0000-0000-000000000009', '{"60000000-0000-0000-0000-000000000008": 40}', '{"Lower": {"pass_percent": 33, "total_pass": null, "best_of": null, "always": [], "part_passes": [], "grades": [{"grade":"P","from":33},{"grade":"F","from":0}], "activities": ["Sports"], "scale": ["A", "B"], "show_grades": true, "show_total": true, "show_division": false, "show_rank": true}}', '{"20000000-0000-0000-0000-000000000001": "Lower"}', true)$$);
select pg_temp.check_refused('an exam of another year', $$select save_year_report('10000000-0000-0000-0000-000000000009', '{"60000000-0000-0000-0000-000000000001": 100}', '{"Lower": {"pass_percent": 33, "total_pass": null, "best_of": null, "always": [], "part_passes": [], "grades": [{"grade":"P","from":33},{"grade":"F","from":0}], "activities": ["Sports"], "scale": ["A", "B"], "show_grades": true, "show_total": true, "show_division": false, "show_rank": true}}', '{"20000000-0000-0000-0000-000000000001": "Lower"}', true)$$);
select pg_temp.check_allowed('admin sets the year report', $$select save_year_report('10000000-0000-0000-0000-000000000009', '{"60000000-0000-0000-0000-000000000008": 40, "60000000-0000-0000-0000-000000000009": 60}', '{"Lower": {"pass_percent": 33, "total_pass": null, "best_of": null, "always": [], "part_passes": [], "grades": [{"grade":"P","from":33},{"grade":"F","from":0}], "activities": ["Sports"], "scale": ["A", "B"], "show_grades": true, "show_total": true, "show_division": false, "show_rank": true}}', '{"20000000-0000-0000-0000-000000000001": "Lower"}', true)$$);
select pg_temp.check_refused('publishing over open exams', $$select publish_year_report('10000000-0000-0000-0000-000000000009', true)$$);
select pg_temp.act_as('00000000-0000-0000-0000-000000000003');
select pg_temp.check_allowed('class teacher writes the year remark', $$select save_year_remarks('10000000-0000-0000-0000-000000000009', '30000000-0000-0000-0000-000000000001', '{"50000000-0000-0000-0000-000000000001": "Good year"}')$$);
select pg_temp.check_allowed('and grades activities', $$select save_year_remarks('10000000-0000-0000-0000-000000000009', '30000000-0000-0000-0000-000000000001', '{}', '{"50000000-0000-0000-0000-000000000001": {"Sports": "A"}}')$$);
select pg_temp.check_refused('a grade that is not in the scale', $$select save_year_remarks('10000000-0000-0000-0000-000000000009', '30000000-0000-0000-0000-000000000001', '{}', '{"50000000-0000-0000-0000-000000000001": {"Sports": "Z"}}')$$);
select pg_temp.check_refused('teacher reads the rules directly', $$select * from year_report_rules$$);
select pg_temp.check_refused('teacher reads activities directly', $$select * from year_activities$$);
select pg_temp.check_count('teacher gets no rules', $$select 1 where year_rules('10000000-0000-0000-0000-000000000009') is not null$$, 0);
select pg_temp.check_refused('teacher edits weights directly', $$update year_report_exams set weight = 1$$);
select pg_temp.check_refused('teacher reads remarks directly', $$select * from year_remarks$$);
select pg_temp.check_count('teacher sees the weighted result', $$select 1 from jsonb_array_elements(year_results('10000000-0000-0000-0000-000000000009', '30000000-0000-0000-0000-000000000001') -> 'students') s where s #>> '{subjects,lab,total}' = '15' and s ->> 'total' = '50' and s ->> 'full' = '120' and s ->> 'score' = '41.66' and s #>> '{activities,Sports}' = 'A' and (s ->> 'passed')::boolean and s ->> 'rank' = '1' and s ->> 'remark' = 'Good year'$$, 1);
select pg_temp.act_as('00000000-0000-0000-0000-000000000004');
select pg_temp.check_refused('other teacher writes the remark', $$select save_year_remarks('10000000-0000-0000-0000-000000000009', '30000000-0000-0000-0000-000000000001', '{"50000000-0000-0000-0000-000000000001": "Good year"}')$$);
select pg_temp.check_count('other teacher sees no section', $$select 1 where year_sections('10000000-0000-0000-0000-000000000009') = '[]' and year_results('10000000-0000-0000-0000-000000000009', '30000000-0000-0000-0000-000000000001') is null$$, 1);
select pg_temp.act_as('00000000-0000-0000-0000-000000000002');
select pg_temp.check_count('clerk waits for the year', $$select 1 where year_sections('10000000-0000-0000-0000-000000000009') = '[]' and year_results('10000000-0000-0000-0000-000000000009', '30000000-0000-0000-0000-000000000001') is null$$, 1);
select pg_temp.act_as('00000000-0000-0000-0000-000000000005');
select pg_temp.check_count('parent waits for the year', $$select 1 from child_years('50000000-0000-0000-0000-000000000001') union all select 1 where child_year('10000000-0000-0000-0000-000000000009', '50000000-0000-0000-0000-000000000001') is not null$$, 0);
select pg_temp.act_as('00000000-0000-0000-0000-000000000001');
select pg_temp.check_allowed('admin publishes the exams', $$update exams set results_published = true where academic_year_id = '10000000-0000-0000-0000-000000000009'$$);
select pg_temp.check_allowed('a signature for the cards', $$insert into signatures (title, path) values ('principal', '00000000-0000-0000-0000-0000000000aa/00000000-0000-0000-0000-0000000000ab.png') on conflict (title) do update set path = excluded.path$$);
select pg_temp.check_allowed('admin publishes the year', $$select publish_year_report('10000000-0000-0000-0000-000000000009', true)$$);
do $$ begin update exams set results_published = false where id = '60000000-0000-0000-0000-000000000008'; raise exception 'FAIL a counted exam was opened'; exception when sqlstate 'YR001' then raise notice 'ok   opening a counted exam (refused)'; end $$;
select pg_temp.check_clash('changing a published year', $$select save_year_report('10000000-0000-0000-0000-000000000009', '{"60000000-0000-0000-0000-000000000008": 40, "60000000-0000-0000-0000-000000000009": 60}', '{"Lower": {"pass_percent": 33, "total_pass": null, "best_of": null, "always": [], "part_passes": [], "grades": [{"grade":"P","from":33},{"grade":"F","from":0}], "activities": ["Sports"], "scale": ["A", "B"], "show_grades": true, "show_total": true, "show_division": false, "show_rank": true}}', '{"20000000-0000-0000-0000-000000000001": "Lower"}', true)$$);
select pg_temp.act_as('00000000-0000-0000-0000-000000000003');
select pg_temp.check_clash('a remark on a published year', $$select save_year_remarks('10000000-0000-0000-0000-000000000009', '30000000-0000-0000-0000-000000000001', '{"50000000-0000-0000-0000-000000000001": "Good year"}')$$);
select pg_temp.act_as('00000000-0000-0000-0000-000000000002');
select pg_temp.check_count('clerk prints the published year', $$select 1 where jsonb_array_length(year_sections('10000000-0000-0000-0000-000000000009')) = 1 and year_results('10000000-0000-0000-0000-000000000009', '30000000-0000-0000-0000-000000000001') is not null$$, 1);
select pg_temp.act_as('00000000-0000-0000-0000-000000000005');
select pg_temp.check_count('parent sees the year', $$select 1 from child_years('50000000-0000-0000-0000-000000000001') where child_year('10000000-0000-0000-0000-000000000009', '50000000-0000-0000-0000-000000000001') -> 'student' ->> 'score' = '41.66'$$, 1);
select pg_temp.check_count('signed as on that day', $$select 1 where child_year('10000000-0000-0000-0000-000000000009', '50000000-0000-0000-0000-000000000001') #>> '{signature,path}' like '%ab.png'$$, 1);
select pg_temp.check_count('not of another child', $$select 1 from child_years('50000000-0000-0000-0000-000000000002') union all select 1 where child_year('10000000-0000-0000-0000-000000000009', '50000000-0000-0000-0000-000000000002') is not null or year_results('10000000-0000-0000-0000-000000000009', '30000000-0000-0000-0000-000000000001') is not null or year_sections('10000000-0000-0000-0000-000000000009') <> '[]' or exists (select 1 from year_reports)$$, 0);
select pg_temp.act_as('00000000-0000-0000-0000-000000000006');
select pg_temp.check_count('student sees their own year', $$select 1 where child_year('10000000-0000-0000-0000-000000000009', '50000000-0000-0000-0000-000000000001') is not null$$, 1);
select pg_temp.act_as('00000000-0000-0000-0000-000000000001');
select pg_temp.check_allowed('admin opens the year again', $$select publish_year_report('10000000-0000-0000-0000-000000000009', false)$$);
select pg_temp.check_allowed('then the exam opens', $$update exams set results_published = false where id = '60000000-0000-0000-0000-000000000008'$$);

-- Classes XI and XII: both parts passed, the best three electives of four, and the total of 500.
reset role;
delete from signatures where title = 'principal';
insert into classes (id, name, sort_order) values ('20000000-0000-0000-0000-0000000000b1', 'Class XI', 90), ('20000000-0000-0000-0000-0000000000b2', 'Class XII', 91);
insert into sections (id, class_id, section_name) values ('30000000-0000-0000-0000-0000000000b1', '20000000-0000-0000-0000-0000000000b1', 'A');
insert into students (id, full_name, admission_no, class_id, section_id) select ('50000000-0000-0000-0000-0000000000b' || n)::uuid, 'Eleven ' || n, 'XI-' || n, '20000000-0000-0000-0000-0000000000b1', '30000000-0000-0000-0000-0000000000b1' from generate_series(1, 3) n;
create temp table eleven on commit drop as select gen_random_uuid() as id, * from (values ('English', 'Theory', 80, 60), ('English', 'Practical', 20, 15), ('Manipuri', 'Theory', 100, 50), ('Mathematics', 'Theory', 100, 20), ('Physics', 'Theory', 70, 50), ('Physics', 'Practical', 30, 20), ('Chemistry', 'Theory', 70, 40), ('Chemistry', 'Practical', 30, 20), ('Biology', 'Theory', 70, 22), ('Biology', 'Practical', 30, 12)) v(name, type, full_marks, got);
insert into subjects (id, name, type, code, class_id) select id, name, type::subject_type, left(name, 3) || left(type, 1), '20000000-0000-0000-0000-0000000000b1' from eleven;
insert into exam_papers (exam_id, subject_id, max_marks) select '60000000-0000-0000-0000-000000000009', id, full_marks from eleven;
-- The second fails English theory by one mark, the third takes no mathematics and is weaker.
insert into exam_marks (exam_id, subject_id, student_id, status, marks_obtained) select '60000000-0000-0000-0000-000000000009', e.id, ('50000000-0000-0000-0000-0000000000b' || n)::uuid, case when n = 3 and e.name = 'Mathematics' then 'Exempt' else 'Marked' end::mark_status,
  case when n = 3 and e.name = 'Mathematics' then null when n = 2 and e.name = 'English' and e.type = 'Theory' then 25 when n = 3 and e.name = 'Manipuri' then 40 else e.got end from eleven e, generate_series(1, 3) n;
select pg_temp.check_count('the best subjects make 500', $$select 1 from jsonb_array_elements(app.year_sheet('10000000-0000-0000-0000-000000000009', '30000000-0000-0000-0000-0000000000b1') -> 'students') s where s ->> 'admission_no' = 'XI-1' and s ->> 'total' = '289' and s ->> 'full' = '500' and s ->> 'score' = '57.80' and (s ->> 'passed')::boolean and s ->> 'rank' = '1' and not (s #>> '{subjects,mathematics,counted}')::boolean and s #>> '{next,class}' = 'Class XII'$$, 1);
select pg_temp.check_count('a failed theory part fails the year', $$select 1 from jsonb_array_elements(app.year_sheet('10000000-0000-0000-0000-000000000009', '30000000-0000-0000-0000-0000000000b1') -> 'students') s where s ->> 'admission_no' = 'XI-2' and s #>> '{subjects,english,total}' = '40' and not (s #>> '{subjects,english,passed}')::boolean and not (s ->> 'passed')::boolean and s ->> 'rank' is null and s -> 'next' = 'null'$$, 1);
select pg_temp.check_count('an exempt subject is left out', $$select 1 from jsonb_array_elements(app.year_sheet('10000000-0000-0000-0000-000000000009', '30000000-0000-0000-0000-0000000000b1') -> 'students') s where s ->> 'admission_no' = 'XI-3' and s ->> 'total' = '279' and s ->> 'full' = '500' and s ->> 'rank' = '2'$$, 1);
select pg_temp.check_count('groups by the name of the class', $$select 1 where (select string_agg(left(app.guess_stage(n), 1), '') from unnest(array['Class 1', 'Nursery', 'Class VIII', 'IX', 'Class 9 B', 'Class X', '10th', 'XI Arts', 'Class 12', 'Class VI']) n) = 'LLLSSSSHHL'$$, 1);

-- Online payments
select pg_temp.act_as('00000000-0000-0000-0000-000000000001');
select add_charge('50000000-0000-0000-0000-000000000001', 'Online A', 100, current_date), add_charge('50000000-0000-0000-0000-000000000001', 'Online B', 50.5, current_date), add_charge('50000000-0000-0000-0000-000000000002', 'Online C', 70, current_date);
select pg_temp.check_refused('paying online needs live keys', $$update system_settings set online_payments_enabled = true, razorpay_key_id = 'rzp_test_AbC123xyz', razorpay_key_secret = 'v1:x'$$);
select pg_temp.check_refused('a key secret is not stored as it is', $$update system_settings set razorpay_key_secret = 'plain'$$);
select pg_temp.check_refused('admin reads the key secret back', 'select razorpay_key_secret from system_settings');
select pg_temp.check_refused('admin reads the notification secret back', 'select razorpay_webhook_secret from system_settings');
select pg_temp.check_allowed('admin saves live keys', $$update system_settings set online_payments_enabled = true, online_access_enabled = false, razorpay_key_id = 'rzp_live_AbC123xyz', razorpay_key_secret = 'v1:x'$$);
reset role;
create temp table online on commit drop as select title, id from fee_invoices where title like 'Online _';
create function pg_temp.pay(titles text[], expected numeric, student text default '50000000-0000-0000-0000-000000000001') returns uuid language sql as $$ select payment from public.start_online_payment(student::uuid, array(select id from pg_temp.online where title = any(titles)), expected) $$;
grant select on online to public;
select pg_temp.act_as('00000000-0000-0000-0000-000000000005');
select pg_temp.check_refused('parent pays while internet access is off', $$select pg_temp.pay('{Online A}', 100)$$);
reset role;
update system_settings set online_access_enabled = true;
select pg_temp.act_as('00000000-0000-0000-0000-000000000005');
select pg_temp.check_refused('parent pays for another child', $$select pg_temp.pay('{Online C}', 70, '50000000-0000-0000-0000-000000000002')$$);
select pg_temp.check_missing('a bill of another child is not taken along', $$select pg_temp.pay('{Online A,Online C}', 170)$$);
select pg_temp.check_missing('parent names their own price', $$select pg_temp.pay('{Online A}', 1)$$);
select pg_temp.check_count('parent starts a payment', $$select 1 where pg_temp.pay('{Online A,Online B}', 150.5) is not null$$, 1);
select pg_temp.check_count('parent sees it', $$select 1 from online_payments where amount = 150.5 and status = 'Open'$$, 1);
select pg_temp.check_refused('parent marks it paid', $$update online_payments set status = 'Paid'$$);
select pg_temp.check_refused('parent makes a payment row', $$insert into online_payments (student_id, bills, amount) values ('50000000-0000-0000-0000-000000000001', '[]', 5)$$);
select pg_temp.check_refused('parent records the money', $$select record_online_payment('order_1', 'pay_1', 150.5)$$);
select pg_temp.check_refused('parent runs the check', 'select claim_online_checks()');
select pg_temp.act_as('00000000-0000-0000-0000-000000000006');
select pg_temp.check_refused('student pays online', $$select pg_temp.pay('{Online A}', 100)$$);
select pg_temp.check_count('student sees no online payments', 'select 1 from online_payments union all select 1 from online_payment_list', 0);
select pg_temp.act_as('00000000-0000-0000-0000-000000000002');
select pg_temp.check_refused('clerk records an online payment', $$select record_online_payment('order_1', 'pay_1', 150.5)$$);
select pg_temp.check_refused('clerk writes a receipt directly', $$select app.write_receipt(gen_random_uuid(), '50000000-0000-0000-0000-000000000001', '[]', 'Razorpay', 'x')$$);
select pg_temp.check_refused('clerk turns online payment off', 'update system_settings set online_payments_enabled = false');
select pg_temp.act_as('00000000-0000-0000-0000-000000000003');
select pg_temp.check_count('teacher sees no online payments', 'select 1 from online_payments union all select 1 from online_payment_list', 0);
select pg_temp.act_as(null, 'anon');
select pg_temp.check_refused('visitor sees online payments', 'select 1 from online_payments');
select pg_temp.check_refused('visitor asks about online payment', 'select online_payment_open()');
select pg_temp.act_as(null, 'service_role');
update online_payments set order_id = 'order_1' where status = 'Open';
select pg_temp.act_as('00000000-0000-0000-0000-000000000005');
select pg_temp.check_count('the same choice gives the same order', $$select 1 from start_online_payment('50000000-0000-0000-0000-000000000001', array(select id from online where title in ('Online A', 'Online B')), 150.5) where order_ref = 'order_1'$$, 1);
-- One bill is paid at the counter before the money arrives.
select pg_temp.act_as('00000000-0000-0000-0000-000000000002');
select pg_temp.check_count('clerk takes one of the bills', $$select 1 where collect_fees('a0000000-0000-0000-0000-000000000009', '50000000-0000-0000-0000-000000000001', (select jsonb_build_array(jsonb_build_object('bill', id, 'amount', 100)) from online where title = 'Online A'), 'Cash', null) > 0$$, 1);
select pg_temp.act_as(null, 'service_role');
select pg_temp.check_clash('too little money', $$select record_online_payment('order_1', 'pay_1', 150)$$);
select pg_temp.check_missing('an unknown order', $$select record_online_payment('order_x', 'pay_1', 150)$$);
select pg_temp.check_count('the payment makes a receipt', $$select 1 where record_online_payment('order_1', 'pay_1', 150.5) > 0$$, 1);
select pg_temp.check_count('heard twice, recorded once', $$select 1 where record_online_payment('order_1', 'pay_1', 150.5) = (select max(receipt_no) from receipts) and (select count(*) from receipts where payment_mode = 'Razorpay') = 1$$, 1);
select pg_temp.act_as('00000000-0000-0000-0000-000000000005');
select pg_temp.check_count('parent sees what comes back', $$select 1 from online_payment_list where to_refund = 100 and receipt_no is not null$$, 1);
select pg_temp.check_count('parent sees the online receipt', $$select 1 from receipts where payment_mode = 'Razorpay' and total = 50.5 and reference = 'pay_1'$$, 1);
select pg_temp.act_as('00000000-0000-0000-0000-000000000001');
select pg_temp.check_allowed('admin cancels the online receipt', $$select cancel_receipt((select receipt_no from receipts where reference = 'pay_1'), 'Refund')$$);
select pg_temp.check_count('then all of it comes back', 'select 1 from online_payment_list where to_refund = 150.5 and receipt_cancelled', 1);
select pg_temp.check_count('receipts have no gaps', 'select 1 where (select max(receipt_no) - min(receipt_no) + 1 - count(*) from receipts) = 0', 1);
select pg_temp.check_count('receipts and bills still agree', $$select 1 from fee_invoices i where amount_paid <> coalesce((select sum(t.amount_paid) from transactions t join receipts r on r.id = t.receipt_id where t.invoice_id = i.id and r.cancelled_at is null), 0)$$, 0);

-- WhatsApp messages
reset role;
-- Signed in as nobody, or the marks would count as made just now.
select set_config('request.jwt.claims', '{}', true);
delete from outbound_queue;
delete from attendance where date = app.school_today();
create or replace function app.is_message_time() returns boolean language sql stable set search_path = '' as 'select true';
update students set guardian_phone = '98765 43210', section_id = '30000000-0000-0000-0000-000000000001', status = 'Active' where id = '50000000-0000-0000-0000-000000000001';
insert into attendance (student_id, date, status, marked_at) values ('50000000-0000-0000-0000-000000000001', app.school_today(), 'Absent', now() - interval '20 minutes'), ('50000000-0000-0000-0000-000000000002', app.school_today(), 'Absent', now() - interval '2 minutes');
select pg_temp.act_as('00000000-0000-0000-0000-000000000001');
select pg_temp.check_refused('messages need approved wording', $$update system_settings set whatsapp_enabled = true, whatsapp_since = now(), whatsapp_phone_id = '12345', whatsapp_token = 'v1:x', whatsapp_template_status = 'PENDING'$$);
select pg_temp.check_refused('a token is not stored as it is', $$update system_settings set whatsapp_token = 'plain'$$);
select pg_temp.check_refused('admin reads the token back', 'select whatsapp_token from system_settings');
select pg_temp.check_refused('admin reads the app secret back', 'select whatsapp_app_secret from system_settings');
select pg_temp.check_allowed('admin turns messages on', $$update system_settings set whatsapp_enabled = true, whatsapp_since = now() - interval '1 hour', whatsapp_phone_id = '12345', whatsapp_token = 'v1:x', whatsapp_template_status = 'APPROVED', online_access_enabled = false$$);
select pg_temp.check_refused('admin takes messages to send', 'select * from claim_whatsapp()');
select pg_temp.check_refused('admin invents a report', $$select note_whatsapp('[]')$$);
select pg_temp.check_refused('admin queues a message', $$insert into outbound_queue (channel, recipient) values ('WhatsApp', '919876543210')$$);
select pg_temp.act_as(null, 'service_role');
select pg_temp.check_count('nothing while internet access is off', 'select * from claim_whatsapp()', 0);
reset role;
update system_settings set online_access_enabled = true;
update students set whatsapp_off = true where id = '50000000-0000-0000-0000-000000000001';
select pg_temp.act_as(null, 'service_role');
select pg_temp.check_count('nothing for a parent who said no', 'select * from claim_whatsapp()', 0);
reset role;
update students set whatsapp_off = false where id = '50000000-0000-0000-0000-000000000001';
select pg_temp.act_as(null, 'service_role');
select pg_temp.check_count('only the absence of 20 minutes ago', $$select 1 from claim_whatsapp() where phones[1] = '98765 43210'$$, 1);
select pg_temp.check_count('not handed out twice', 'select * from claim_whatsapp()', 0);
update outbound_queue set claimed_at = null;
reset role;
update attendance set status = 'Present' where student_id = '50000000-0000-0000-0000-000000000001' and date = app.school_today();
select pg_temp.act_as(null, 'service_role');
select pg_temp.check_count('nothing after a correction', 'select * from claim_whatsapp()', 0);
select pg_temp.check_count('and it leaves the list', 'select * from outbound_queue', 0);
reset role;
insert into outbound_queue (channel, recipient, student_id, day, status, message_id) values ('WhatsApp', '919876543210', '50000000-0000-0000-0000-000000000001', app.school_today() - 1, 'Sent', 'w1'), ('WhatsApp', '919876543210', '50000000-0000-0000-0000-000000000001', app.school_today() - 2, 'Sent', 'w2'), ('WhatsApp', '', '50000000-0000-0000-0000-000000000001', app.school_today() - 3, 'Queued', null);
select pg_temp.act_as(null, 'service_role');
select note_whatsapp('[{"id":"w1","status":"read"},{"id":"w1","status":"delivered"},{"id":"w2","status":"failed","error":"Gone"},{"id":"other","status":"read"}]');
select note_whatsapp('[{"id":"w1","status":"delivered"},{"id":"w1","status":"failed"}]');
select pg_temp.check_count('reports in any order', $$select 1 from outbound_queue where (message_id = 'w1' and delivery = 'read' and status = 'Sent') or (message_id = 'w2' and status = 'Failed' and error = 'Gone')$$, 2);
select pg_temp.check_count('claiming', 'select * from claim_whatsapp()', 0);
select pg_temp.check_count('an old message is given up', $$select 1 from outbound_queue where message_id is null and status = 'Failed'$$, 1);
select pg_temp.act_as('00000000-0000-0000-0000-000000000002');
select pg_temp.check_count('clerk sees the messages', 'select * from outbound_queue', 3);
select pg_temp.check_refused('clerk changes a message', $$update outbound_queue set status = 'Sent'$$);
select pg_temp.check_refused('clerk turns messages off', 'update system_settings set whatsapp_enabled = false');
select pg_temp.act_as('00000000-0000-0000-0000-000000000003');
select pg_temp.check_count('teacher sees no messages', 'select * from outbound_queue', 0);
select pg_temp.act_as('00000000-0000-0000-0000-000000000005');
select pg_temp.check_count('parent sees no messages', 'select * from outbound_queue', 0);
select pg_temp.check_refused('parent changes the choice themself', 'update students set whatsapp_off = true');

-- Fee reminders
reset role;
delete from outbound_queue;
update attendance set status = 'Present' where date = app.school_today();
insert into fee_invoices (student_id, title, amount_due, due_date) values ('50000000-0000-0000-0000-000000000001', 'Old dues', 60, app.school_today() - 9), ('50000000-0000-0000-0000-000000000001', 'Coming', 1000, app.school_today()), ('50000000-0000-0000-0000-000000000002', 'Old dues', 5, app.school_today() - 1);
select pg_temp.act_as('00000000-0000-0000-0000-000000000003');
select pg_temp.check_refused('teacher reads who is overdue', 'select fee_reminder_list()');
select pg_temp.check_refused('teacher reminds parents', $$select queue_fee_reminders('{50000000-0000-0000-0000-000000000001}')$$);
select pg_temp.act_as('00000000-0000-0000-0000-000000000005');
select pg_temp.check_refused('parent reads who is overdue', 'select fee_reminder_list()');
select pg_temp.act_as(null, 'anon');
select pg_temp.check_refused('visitor reads who is overdue', 'select fee_reminder_list()');
select pg_temp.act_as('00000000-0000-0000-0000-000000000002');
select pg_temp.check_missing('no reminders before Meta approves', $$select queue_fee_reminders('{50000000-0000-0000-0000-000000000001}')$$);
reset role;
update system_settings set whatsapp_fee_template_status = 'APPROVED', whatsapp_enabled = false;
select pg_temp.act_as('00000000-0000-0000-0000-000000000002');
select pg_temp.check_count('what is not due yet is left out', $$select 1 from jsonb_array_elements(fee_reminder_list() -> 'students') r where r ->> 'id' = '50000000-0000-0000-0000-000000000001' and (r ->> 'amount')::numeric = (select sum(balance) from fee_invoices where student_id = '50000000-0000-0000-0000-000000000001' and due_date < (now() at time zone 'Asia/Kolkata')::date)$$, 1);
select pg_temp.check_count('clerk reminds a parent', $$select 1 where queue_fee_reminders('{50000000-0000-0000-0000-000000000001}') = 1$$, 1);
select pg_temp.check_count('not twice in a week', $$select 1 where queue_fee_reminders('{50000000-0000-0000-0000-000000000001}') = 0$$, 1);
select pg_temp.act_as(null, 'service_role');
select pg_temp.check_count('it goes out while absence messages are off', $$select 1 from claim_whatsapp() where kind = 'fees' and amount >= 60 and since is not null$$, 1);
reset role;
update outbound_queue set claimed_at = now() - interval '10 minutes';
update fee_invoices set amount_paid = amount_due - discount where student_id = '50000000-0000-0000-0000-000000000001';
select pg_temp.act_as(null, 'service_role');
select pg_temp.check_count('nothing to a parent who has paid', 'select * from claim_whatsapp()', 0);
select pg_temp.check_count('and it leaves the list', 'select * from outbound_queue', 0);

\echo Copies in the cloud
select pg_temp.act_as('00000000-0000-0000-0000-000000000001');
select pg_temp.check_refused('admin saves a plain cloud secret', $$update system_settings set cloud_backup_secret = 'plain'$$);
select pg_temp.check_refused('admin saves a plain recovery key', $$update system_settings set cloud_backup_recovery_key = 'plain'$$);
select pg_temp.check_refused('backups go to another server', $$update system_settings set cloud_backup_host = 'evil.example'$$);
select pg_temp.check_refused('copies without a recovery key', $$update system_settings set cloud_backup_since = now(), cloud_backup_host = repeat('a', 32) || '.r2.cloudflarestorage.com', cloud_backup_bucket = 'school', cloud_backup_key_id = 'x', cloud_backup_secret = 'v1:x'$$);
select pg_temp.check_allowed('admin turns copies on', $$update system_settings set cloud_backup_since = now(), cloud_backup_host = repeat('a', 32) || '.r2.cloudflarestorage.com', cloud_backup_bucket = 'school', cloud_backup_key_id = 'x', cloud_backup_secret = 'v1:x', cloud_backup_recovery_key = 'v1:x'$$);
select pg_temp.check_refused('admin reads the cloud secret back', 'select cloud_backup_secret from system_settings');
select pg_temp.check_refused('admin reads the recovery key back', 'select cloud_backup_recovery_key from system_settings');
select pg_temp.check_refused('admin claims a copy that was not made', 'update backup_runs set cloud_at = now()');
select pg_temp.act_as('00000000-0000-0000-0000-000000000002');
select pg_temp.check_refused('clerk sends backups elsewhere', $$update system_settings set cloud_backup_bucket = 'other'$$);
select pg_temp.act_as(null, 'service_role');
select pg_temp.check_allowed('service records a copy', 'update backup_runs set cloud_at = now()');

\echo Next school year
reset role;
select set_config('request.jwt.claims', '{}', true);
delete from backup_runs;
update academic_years set is_current = false;
insert into academic_years (id, name, start_date, end_date, is_current) values ('10000000-0000-0000-0000-000000000021', 'Now', '2099-04-01', '2100-03-31', true), ('10000000-0000-0000-0000-000000000022', 'Then', '2100-04-01', '2101-03-31', false);
-- Only these two classes, with T2 as the last one.
update students set status = 'Alumni' where id not in ('50000000-0000-0000-0000-000000000001', '50000000-0000-0000-0000-000000000002');
update classes set sort_order = 1000 where id = '20000000-0000-0000-0000-000000000001';
update classes set sort_order = 1001 where id = '20000000-0000-0000-0000-000000000002';
update students set status = 'Active', class_id = '20000000-0000-0000-0000-000000000001', section_id = '30000000-0000-0000-0000-000000000001', roll_no = 7 where id = '50000000-0000-0000-0000-000000000001';
update students set status = 'Active', class_id = '20000000-0000-0000-0000-000000000002', section_id = '30000000-0000-0000-0000-000000000002', roll_no = 7 where id = '50000000-0000-0000-0000-000000000002';
insert into homework (class_id, section_id, subject_id, teacher_id, title, assigned_on) values ('20000000-0000-0000-0000-000000000001', '30000000-0000-0000-0000-000000000001', '40000000-0000-0000-0000-000000000001', '00000000-0000-0000-0000-000000000003', 'Old work', app.school_today() - 3);
delete from attendance;
insert into attendance (student_id, date, status) values ('50000000-0000-0000-0000-000000000002', app.school_today() - 1, 'Present');
select pg_temp.act_as('00000000-0000-0000-0000-000000000002');
select pg_temp.check_refused('clerk reads the plan', 'select next_year_plan()');
select pg_temp.check_refused('clerk starts the next year', $$select start_next_year('10000000-0000-0000-0000-000000000022', true, 1, 0, 1)$$);
select pg_temp.check_refused('clerk undoes a move', 'select undo_next_year()');
select pg_temp.check_refused('clerk reads the moves directly', 'select * from year_moves');
select pg_temp.act_as('00000000-0000-0000-0000-000000000003');
select pg_temp.check_refused('teacher keeps a student back', $$select choose_next_students('10000000-0000-0000-0000-000000000022', '{50000000-0000-0000-0000-000000000001}', 'stay')$$);
select pg_temp.act_as('00000000-0000-0000-0000-000000000001');
select pg_temp.check_count('usually one class up, and out after the last', $$select 1 where next_year_plan() -> 'plan' @> '{"up": 1, "stay": 0, "leave": 1}'$$, 1);
select choose_next_students('10000000-0000-0000-0000-000000000022', '{50000000-0000-0000-0000-000000000002}', 'stay');
select pg_temp.check_count('one stays', $$select 1 where next_year_plan() -> 'plan' @> '{"up": 1, "stay": 1, "leave": 0}'$$, 1);
select pg_temp.check_missing('plan for another year', $$select choose_next_students('10000000-0000-0000-0000-000000000021', '{50000000-0000-0000-0000-000000000002}', 'stay')$$);
do $$ begin
  begin perform start_next_year('10000000-0000-0000-0000-000000000022', true, 1, 1, 0); raise exception 'FAIL moved without a backup'; exception when sqlstate 'NY001' then null; end;
end $$;
reset role;
insert into backup_runs (started_at, finished_at, file_name) values (now(), now(), 'x');
select pg_temp.act_as('00000000-0000-0000-0000-000000000001');
do $$ begin
  begin perform start_next_year('10000000-0000-0000-0000-000000000022', true, 1, 0, 1); raise exception 'FAIL moved with an old plan'; exception when sqlstate 'NY002' then null; end;
end $$;
select start_next_year('10000000-0000-0000-0000-000000000022', true, 1, 1, 0);
select pg_temp.check_count('both are in the last class, numbered by name', $$select 1 from students where section_id = '30000000-0000-0000-0000-000000000002' and status = 'Active' and (full_name, roll_no) in (select full_name, row_number() over (order by lower(full_name)) from students where section_id = '30000000-0000-0000-0000-000000000002' and status = 'Active')$$, 2);
select pg_temp.check_count('the year has changed', $$select 1 from academic_years where is_current and name = 'Then'$$, 1);
select pg_temp.check_count('yesterday lists only who was marked', $$select * from attendance_sheet('30000000-0000-0000-0000-000000000002', (now() at time zone 'Asia/Kolkata')::date - 1)$$, 1);
select pg_temp.check_count('today lists both', $$select * from attendance_sheet('30000000-0000-0000-0000-000000000002', (now() at time zone 'Asia/Kolkata')::date)$$, 2);
select pg_temp.act_as('00000000-0000-0000-0000-000000000005');
select pg_temp.check_count('no old homework for the new class', $$select * from homework where assigned_on < (now() at time zone 'Asia/Kolkata')::date$$, 0);
select pg_temp.act_as('00000000-0000-0000-0000-000000000001');
select pg_temp.check_count('undone', 'select 1 where undo_next_year() = 0', 1);
select pg_temp.check_count('everyone is back with the old number', $$select 1 from students where roll_no = 7 and (id, section_id) in (('50000000-0000-0000-0000-000000000001', '30000000-0000-0000-0000-000000000001'), ('50000000-0000-0000-0000-000000000002', '30000000-0000-0000-0000-000000000002'))$$, 2);
select pg_temp.check_count('the old year is back, and the plan too', $$select 1 where next_year_plan() @> '{"year": {"name": "Now"}, "plan": {"up": 1, "stay": 1}}'$$, 1);
select pg_temp.check_missing('nothing to undo twice', 'select undo_next_year()');

-- Expenses: the office enters, the accountant corrects only the same day, and nothing is deleted.
reset role;
select set_config('request.jwt.claims', '{}', true);
delete from expenses;
select pg_temp.act_as('00000000-0000-0000-0000-000000000002');
insert into storage.objects (bucket_id, name) values ('expenses', '60000000-0000-0000-0000-0000000000e1/11111111-1111-1111-1111-111111111111.jpg'), ('expenses', '60000000-0000-0000-0000-0000000000e1/22222222-2222-2222-2222-222222222222.jpg');
select pg_temp.check_count('clerk adds the first expense', $$select 1 where add_expense('60000000-0000-0000-0000-0000000000e1', app.school_today(), 'Repairs', 'Ram', 100, 'Cash', '', '', '{60000000-0000-0000-0000-0000000000e1/11111111-1111-1111-1111-111111111111.jpg}') = 1$$, 1);
select pg_temp.check_count('sent twice, entered once', $$select 1 where add_expense('60000000-0000-0000-0000-0000000000e1', app.school_today(), 'Repairs', 'Ram', 999, 'Cash', '', '', '{}') = 1$$, 1);
select pg_temp.check_count('the next number', $$select 1 where add_expense('60000000-0000-0000-0000-0000000000e2', app.school_today(), ' repairs ', 'Ram', 100, 'Cash', '', '', '{}') = 2$$, 1);
select pg_temp.check_count('one spelling for one kind', $$select 1 from expense_categories() c where c = 'Repairs'$$, 1);
select pg_temp.check_refused('expense in the future', $$select add_expense('60000000-0000-0000-0000-0000000000e3', app.school_today() + 1, 'Repairs', 'Ram', 100, 'Cash', '', '', '{}')$$);
select pg_temp.check_refused('expense of nothing', $$select add_expense('60000000-0000-0000-0000-0000000000e3', app.school_today(), 'Repairs', 'Ram', 0, 'Cash', '', '', '{}')$$);
select pg_temp.check_refused('bill of another expense', $$select add_expense('60000000-0000-0000-0000-0000000000e3', app.school_today(), 'Repairs', 'Ram', 100, 'Cash', '', '', '{60000000-0000-0000-0000-0000000000e1/11111111-1111-1111-1111-111111111111.jpg}')$$);
select pg_temp.check_refused('clerk writes an expense directly', $$insert into expenses (id, expense_no, spent_on, category, paid_to, amount, paid_by) values ('60000000-0000-0000-0000-0000000000e4', 9, '2026-01-01', 'x', 'x', 1, 'Cash')$$);
select pg_temp.check_refused('clerk edits an expense directly', 'update expenses set amount = 1');
select pg_temp.check_refused('clerk deletes an expense', 'delete from expenses');
select pg_temp.check_allowed('clerk corrects today''s entry', $$select change_expense(2, app.school_today(), 'Repairs', 'Ram', 150, 'UPI', '', '', '{}')$$);
select pg_temp.check_refused('clerk removes an expense', $$select remove_expense(2, 'x')$$);
select pg_temp.check_count('clerk reads the bill', $$select 1 from storage.objects where bucket_id = 'expenses'$$, 2);
select set_config('storage.allow_delete_query', 'true', true);
select pg_temp.check_refused('clerk deletes an attached bill', $$delete from storage.objects where name like '%/11111111-%'$$);
select pg_temp.check_allowed('clerk clears an unused file', $$delete from storage.objects where bucket_id = 'expenses' and name like '%/22222222-%'$$);
reset role;
update expenses set created_at = now() - interval '1 day' where expense_no = 2;
select pg_temp.act_as('00000000-0000-0000-0000-000000000002');
select pg_temp.check_refused('clerk corrects yesterday''s entry', $$select change_expense(2, app.school_today(), 'Repairs', 'Ram', 150, 'UPI', '', '', '{}')$$);
select pg_temp.check_allowed('list and months', $$select expense_list(app.school_today(), app.school_today()), * from money_by_month(app.school_today(), app.school_today())$$);
select pg_temp.act_as('00000000-0000-0000-0000-000000000003');
select pg_temp.check_count('teacher sees no expenses', 'select * from expenses', 0);
select pg_temp.check_count('teacher sees no months', 'select * from money_by_month(app.school_today(), app.school_today())', 0);
select pg_temp.check_count('teacher sees no bills', $$select 1 from storage.objects where bucket_id = 'expenses'$$, 0);
select pg_temp.check_refused('teacher adds an expense', $$select add_expense('60000000-0000-0000-0000-0000000000e5', app.school_today(), 'Repairs', 'Ram', 100, 'Cash', '', '', '{}')$$);
select pg_temp.act_as('00000000-0000-0000-0000-000000000005');
select pg_temp.check_count('parent sees no expenses', 'select * from expenses', 0);
select pg_temp.check_count('parent sees no months', 'select * from money_by_month(app.school_today(), app.school_today())', 0);
select pg_temp.check_count('parent sees no bills', $$select 1 from storage.objects where bucket_id = 'expenses'$$, 0);
select pg_temp.check_refused('parent adds an expense', $$select add_expense('60000000-0000-0000-0000-0000000000e5', app.school_today(), 'Repairs', 'Ram', 100, 'Cash', '', '', '{}')$$);
select pg_temp.act_as('00000000-0000-0000-0000-000000000006');
select pg_temp.check_count('student sees no expenses', 'select * from expenses', 0);
select pg_temp.check_count('student sees no months', 'select * from money_by_month(app.school_today(), app.school_today())', 0);
select pg_temp.check_count('student sees no bills', $$select 1 from storage.objects where bucket_id = 'expenses'$$, 0);
select pg_temp.check_refused('student adds an expense', $$select add_expense('60000000-0000-0000-0000-0000000000e5', app.school_today(), 'Repairs', 'Ram', 100, 'Cash', '', '', '{}')$$);
select pg_temp.act_as('00000000-0000-0000-0000-000000000007');
select pg_temp.check_count('former admin sees no expenses', 'select * from expenses', 0);
select pg_temp.check_count('former admin sees no months', 'select * from money_by_month(app.school_today(), app.school_today())', 0);
select pg_temp.check_count('former admin sees no bills', $$select 1 from storage.objects where bucket_id = 'expenses'$$, 0);
select pg_temp.check_refused('former admin adds an expense', $$select add_expense('60000000-0000-0000-0000-0000000000e5', app.school_today(), 'Repairs', 'Ram', 100, 'Cash', '', '', '{}')$$);
select pg_temp.act_as('00000000-0000-0000-0000-000000000003');
select pg_temp.check_refused('teacher stores a bill', $$insert into storage.objects (bucket_id, name) values ('expenses', 'x/y.jpg')$$);
select pg_temp.act_as(null, 'anon');
select pg_temp.check_refused('visitor reads expenses', 'select * from expenses');
select pg_temp.check_refused('visitor lists expenses', 'select expense_list(app.school_today(), app.school_today())');
select pg_temp.act_as('00000000-0000-0000-0000-000000000001');
select pg_temp.check_allowed('admin corrects an old entry', $$select change_expense(2, app.school_today(), 'Repairs', 'Ram', 200, 'UPI', '', '', '{}')$$);
select pg_temp.check_count('spent this month', $$select 1 from money_by_month(app.school_today(), app.school_today()) where spent = 300$$, 1);
select pg_temp.check_refused('removing needs a reason', $$select remove_expense(2, ' ')$$);
select pg_temp.check_allowed('admin removes one', $$select remove_expense(2, 'Entered twice')$$);
select pg_temp.check_missing('already removed', $$select remove_expense(2, 'x')$$);
select pg_temp.check_refused('a removed one stays as it is', $$select change_expense(2, app.school_today(), 'Repairs', 'Ram', 150, 'UPI', '', '', '{}')$$);
select pg_temp.check_count('removed ones do not count', $$select 1 from money_by_month(app.school_today(), app.school_today()) where spent = 100$$, 1);
select pg_temp.check_count('but stay listed', $$select 1 from expense_list(app.school_today(), app.school_today()) l where jsonb_array_length(l) = 2$$, 1);

-- Holidays: everyone with an account reads them, the super admin enters them, and there are no lessons to cover.
reset role;
select set_config('request.jwt.claims', '{}', true);
delete from holidays;
delete from substitutions; delete from staff_leave;
insert into periods (period_no, start_time, end_time) values (1, '00:00', '23:59:59') on conflict (period_no) do update set start_time = '00:00', end_time = '23:59:59';
delete from timetables;
insert into timetables (class_id, section_id, day_of_week, period_no, subject_id, teacher_id) select sec.class_id, sec.id, extract(isodow from app.school_today()), 1, u.id, '00000000-0000-0000-0000-000000000003' from sections sec join subjects u on u.class_id = sec.class_id where sec.id = '30000000-0000-0000-0000-000000000001' limit 1;
insert into staff_leave (id, staff_id, kind, starts, ends, reason, status) values ('70000000-0000-0000-0000-000000000001', '00000000-0000-0000-0000-000000000003', 'Casual', app.school_today(), app.school_today(), 'x', 'Approved');
select pg_temp.act_as('00000000-0000-0000-0000-000000000001');
select pg_temp.check_count('a lesson to cover', $$select 1 where uncovered_lessons() = 1 and jsonb_array_length(cover_day(app.school_today()) -> 'lessons') = 1$$, 1);
select pg_temp.check_allowed('admin adds a holiday', $$insert into holidays (name, starts, ends) values ('Test', app.school_today(), app.school_today() + 3)$$);
select pg_temp.check_count('no lesson to cover on a holiday', $$select 1 where uncovered_lessons() = 0 and jsonb_array_length(cover_day(app.school_today()) -> 'lessons') = 0$$, 1);
do $$ begin
  begin insert into holidays (name, starts, ends) values ('Again', app.school_today() + 3, app.school_today() + 5); raise exception 'FAIL two holidays on one day'; exception when exclusion_violation then null; end;
end $$;
select pg_temp.check_refused('holiday that ends before it starts', $$insert into holidays (name, starts, ends) values ('Bad', '2030-01-02', '2030-01-01')$$);
select pg_temp.act_as('00000000-0000-0000-0000-000000000002');
select pg_temp.check_count('clerk reads holidays', 'select * from holidays', 1);
select pg_temp.check_refused('clerk adds a holiday', $$insert into holidays (name, starts, ends) values ('X', '2030-01-01', '2030-01-01')$$);
select pg_temp.check_refused('clerk deletes a holiday', 'delete from holidays');
select pg_temp.act_as('00000000-0000-0000-0000-000000000003');
select pg_temp.check_count('teacher reads holidays', 'select * from holidays', 1);
select pg_temp.check_refused('teacher adds a holiday', $$insert into holidays (name, starts, ends) values ('X', '2030-01-01', '2030-01-01')$$);
select pg_temp.check_refused('teacher deletes a holiday', 'delete from holidays');
select pg_temp.act_as('00000000-0000-0000-0000-000000000005');
select pg_temp.check_count('parent reads holidays', 'select * from holidays', 1);
select pg_temp.check_refused('parent adds a holiday', $$insert into holidays (name, starts, ends) values ('X', '2030-01-01', '2030-01-01')$$);
select pg_temp.check_refused('parent deletes a holiday', 'delete from holidays');
select pg_temp.act_as('00000000-0000-0000-0000-000000000006');
select pg_temp.check_count('student reads holidays', 'select * from holidays', 1);
select pg_temp.check_refused('student adds a holiday', $$insert into holidays (name, starts, ends) values ('X', '2030-01-01', '2030-01-01')$$);
select pg_temp.check_refused('student deletes a holiday', 'delete from holidays');
select pg_temp.act_as('00000000-0000-0000-0000-000000000007');
select pg_temp.check_count('former admin reads no holidays', 'select * from holidays', 0);
select pg_temp.act_as(null, 'anon');
select pg_temp.check_refused('visitor reads holidays', 'select * from holidays');

-- The setup checklist is for the super admin.
select pg_temp.act_as('00000000-0000-0000-0000-000000000001');
select pg_temp.check_count('admin reads the setup', $$select 1 where (setup_progress() ->> 'sections')::integer >= 2$$, 1);
select pg_temp.check_allowed('admin skips a step', $$update system_settings set setup_skipped = '{fees}'$$);
select pg_temp.check_refused('students cannot be skipped', $$update system_settings set setup_skipped = '{students}'$$);
select pg_temp.act_as('00000000-0000-0000-0000-000000000002');
select pg_temp.check_count('clerk reads no setup', 'select 1 where setup_progress() is not null', 0);
select pg_temp.check_refused('clerk ends the setup', 'update system_settings set setup_finished_at = now()');
select pg_temp.act_as('00000000-0000-0000-0000-000000000003');
select pg_temp.check_count('teacher reads no setup', 'select 1 where setup_progress() is not null', 0);
select pg_temp.check_refused('teacher ends the setup', 'update system_settings set setup_finished_at = now()');
select pg_temp.act_as('00000000-0000-0000-0000-000000000005');
select pg_temp.check_count('parent reads no setup', 'select 1 where setup_progress() is not null', 0);
select pg_temp.check_refused('parent ends the setup', 'update system_settings set setup_finished_at = now()');
select pg_temp.act_as(null, 'anon');
select pg_temp.check_refused('visitor reads the setup', 'select setup_progress()');

-- Everyone sees the colours of the school, and only the super admin changes them.
select pg_temp.act_as('00000000-0000-0000-0000-000000000001');
select pg_temp.check_allowed('admin chooses own colours', $$update system_settings set color_scheme = 'custom', custom_colors = array['#1d3c8f', null, '#ffffff', null, '#f6c637']$$);
select pg_temp.check_refused('a colour is a hex code', $$update system_settings set custom_colors = array['#1d3c8f', null, 'red;}', null, null]$$);
select pg_temp.check_refused('the main colour is needed', $$update system_settings set custom_colors = array[null, '#1d3c8f', null, null, null]$$);
select pg_temp.check_refused('five places for colours', $$update system_settings set custom_colors = array['#1d3c8f']$$);
select pg_temp.check_refused('a scheme is a plain name', $$update system_settings set color_scheme = '</style>'$$);
select pg_temp.act_as('00000000-0000-0000-0000-000000000002');
select pg_temp.check_count('clerk sees the colours', $$select 1 from school_colors() where color_scheme = 'custom'$$, 1);
select pg_temp.check_refused('clerk changes the colours', $$update system_settings set color_scheme = 'plum'$$);
select pg_temp.act_as('00000000-0000-0000-0000-000000000003');
select pg_temp.check_count('teacher sees the colours', $$select 1 from school_colors() where color_scheme = 'custom'$$, 1);
select pg_temp.check_refused('teacher changes the colours', $$update system_settings set color_scheme = 'plum'$$);
select pg_temp.act_as('00000000-0000-0000-0000-000000000005');
select pg_temp.check_count('parent sees the colours', $$select 1 from school_colors() where color_scheme = 'custom'$$, 1);
select pg_temp.check_refused('parent changes the colours', $$update system_settings set color_scheme = 'plum'$$);
select pg_temp.act_as(null, 'anon');
select pg_temp.check_count('visitor sees the colours', 'select 1 from school_colors()', 1);

-- Demo data: only the super admin
select pg_temp.act_as('00000000-0000-0000-0000-000000000002');
select pg_temp.check_refused('accountant cannot see the demo data page', $$select public.demo_state()$$);
select pg_temp.check_refused('accountant cannot load demo data', $$select public.load_demo('{}', '{}')$$);
select pg_temp.check_refused('accountant cannot remove demo data', $$select public.clear_demo('{}')$$);
select pg_temp.check_refused('accountant cannot read the list of demo records', $$select * from app.demo_items$$);
select pg_temp.act_as('00000000-0000-0000-0000-000000000003');
select pg_temp.check_refused('teacher cannot remove demo data', $$select public.clear_demo('{}')$$);
select pg_temp.act_as('00000000-0000-0000-0000-000000000005');
select pg_temp.check_refused('parent cannot load demo data', $$select public.load_demo('{}', '{}')$$);
select pg_temp.act_as(null, 'anon');
select pg_temp.check_refused('visitor cannot remove demo data', $$select public.clear_demo('{}')$$);
select pg_temp.act_as('00000000-0000-0000-0000-000000000001');
select pg_temp.check_refused('super admin cannot change the list of demo records', $$insert into app.demo_items values ('students', 'x')$$);
select pg_temp.check_allowed('super admin sees the demo data page', $$select public.demo_state()$$);

-- Certificate designs, merit students and ranks
select pg_temp.act_as('00000000-0000-0000-0000-000000000001');
select pg_temp.check_allowed('admin sets a design', $$insert into certificate_designs (type, design) values ('Merit', '{"style": "classic"}')$$);
select pg_temp.check_clash('a merit certificate without a rank', $$select issue_certificate('b0000000-0000-0000-0000-000000000011', (select id from students limit 1), 'Merit', '{"name":"Child","year":"x","fields":{"rank":"1"}}')$$);
select pg_temp.act_as('00000000-0000-0000-0000-000000000002');
select pg_temp.check_allowed('clerk reads designs', 'select * from certificate_designs');
select pg_temp.check_refused('clerk adds a design', $$insert into certificate_designs (type, design) values ('TC', '{}')$$);
update certificate_designs set design = '{}' where true;
select pg_temp.check_count('clerk cannot change a design', $$select 1 from certificate_designs where design ->> 'style' = 'classic'$$, 1);
select pg_temp.check_refused('clerk sets the number of merit students', $$select set_merit_count(gen_random_uuid(), 5::smallint)$$);
select pg_temp.check_refused('clerk reads the table of ranks directly', 'select * from year_ranks');
select pg_temp.check_allowed('clerk makes event certificates together', $$select issue_certificates(gen_random_uuid(), 'Event', (select jsonb_agg(jsonb_build_object('id', gen_random_uuid(), 'student', s.id, 'printed', '{"name":"Child"}'::jsonb)) from students s))$$);
select pg_temp.act_as('00000000-0000-0000-0000-000000000003');
select pg_temp.check_count('teacher sees no designs', 'select * from certificate_designs', 0);
select pg_temp.check_refused('teacher makes event certificates', $$select issue_certificates(gen_random_uuid(), 'Event', '[{}]')$$);
select pg_temp.check_refused('teacher works out ranks', 'select app.fill_ranks(gen_random_uuid())');
select pg_temp.act_as('00000000-0000-0000-0000-000000000005');
select pg_temp.check_count('parent sees no list of merit students', $$select 1 from (select jsonb_array_elements(merit_list(y.id)) from academic_years y) x$$, 0);
select pg_temp.act_as(null, 'anon');
select pg_temp.check_refused('visitor reads ranks', 'select * from student_ranks(gen_random_uuid())');
select pg_temp.check_refused('visitor reads designs', 'select * from certificate_designs');

-- Signatures on certificates
select pg_temp.act_as('00000000-0000-0000-0000-000000000001');
select pg_temp.check_allowed('admin adds a signature', $$insert into signatures (title, name, path) values ('principal', 'Dr Rao', '70000000-0000-0000-0000-000000000001/11111111-1111-1111-1111-111111111111.png')$$);
insert into storage.objects (bucket_id, name) values ('signatures', '70000000-0000-0000-0000-000000000001/11111111-1111-1111-1111-111111111111.png'), ('signatures', '70000000-0000-0000-0000-000000000001/22222222-2222-2222-2222-222222222222.png');
select pg_temp.act_as('00000000-0000-0000-0000-000000000002');
select pg_temp.check_count('clerk reads signatures', 'select * from signatures', 1);
select pg_temp.check_refused('clerk adds a signature', $$insert into signatures (title, path) values ('clerk', '70000000-0000-0000-0000-000000000001/22222222-2222-2222-2222-222222222222.png')$$);
update signatures set name = 'Someone else' where true;
delete from signatures where true;
select pg_temp.check_count('clerk cannot change or remove a signature', $$select 1 from signatures where name = 'Dr Rao'$$, 1);
select pg_temp.check_refused('clerk stores a picture', $$insert into storage.objects (bucket_id, name) values ('signatures', 'x/y.png')$$);
select issue_certificates('b0000000-0000-0000-0000-0000000000c1', 'Event', (select jsonb_agg(jsonb_build_object('id', gen_random_uuid(), 'student', s.id, 'printed', '{"name":"Child"}'::jsonb)) from students s));
select pg_temp.check_count('not signed while switched off', $$select 1 from certificates where batch = 'b0000000-0000-0000-0000-0000000000c1' and signatures is not null$$, 0);
select pg_temp.check_allowed('clerk switches signatures on', $$insert into signed_kinds (type) values ('Event')$$);
select issue_certificates('b0000000-0000-0000-0000-0000000000c2', 'Event', (select jsonb_agg(jsonb_build_object('id', gen_random_uuid(), 'student', s.id, 'printed', '{"name":"Child"}'::jsonb)) from students s));
select pg_temp.check_count('signed while switched on', $$select 1 where exists (select 1 from certificates where batch = 'b0000000-0000-0000-0000-0000000000c2') and not exists (select 1 from certificates where batch = 'b0000000-0000-0000-0000-0000000000c2' and signatures -> 'principal' ->> 'name' is distinct from 'Dr Rao')$$, 1);
select pg_temp.check_refused('clerk signs an old certificate', $$update certificates set signatures = '{"principal": {"path": "x"}}'$$);
select pg_temp.act_as('00000000-0000-0000-0000-000000000003');
select pg_temp.check_count('teacher sees no signatures', $$select 1 from signatures union all select 1 from signed_kinds union all select 1 from storage.objects where bucket_id = 'signatures'$$, 0);
select pg_temp.check_refused('teacher switches signatures on', $$insert into signed_kinds (type) values ('TC')$$);
select pg_temp.act_as('00000000-0000-0000-0000-000000000005');
select pg_temp.check_count('parent sees no signatures', $$select 1 from signatures union all select 1 from signed_kinds union all select 1 from storage.objects where bucket_id = 'signatures'$$, 0);
select pg_temp.act_as(null, 'anon');
select pg_temp.check_refused('visitor reads signatures', 'select * from signatures');
select pg_temp.check_count('visitor sees no pictures of signatures', $$select 1 from storage.objects where bucket_id = 'signatures'$$, 0);
select pg_temp.act_as('00000000-0000-0000-0000-000000000001');
delete from storage.objects where bucket_id = 'signatures';
select pg_temp.check_count('a used picture stays, an unused one goes', $$select 1 from storage.objects where bucket_id = 'signatures' and name like '%/11111111-%'$$, 1);
select pg_temp.check_count('only that one', $$select 1 from storage.objects where bucket_id = 'signatures'$$, 1);

-- Dashboards and reports
select pg_temp.act_as('00000000-0000-0000-0000-000000000002');
select pg_temp.check_count('clerk gets the money report', $$select 1 where money_report(app.school_today() - 400, app.school_today()) is not null and dues_report() is not null and students_report(app.school_today() - 400, app.school_today()) is not null$$, 1);
select pg_temp.act_as('00000000-0000-0000-0000-000000000003');
select pg_temp.check_count('teacher gets no money report', $$select 1 where money_report(app.school_today() - 400, app.school_today()) is not null or dues_report() is not null or students_report(app.school_today() - 400, app.school_today()) is not null$$, 0);
select pg_temp.check_count('teacher gets attendance of own sections only', $$select 1 from jsonb_array_elements(attendance_report(app.school_today() - 400, app.school_today()) -> 'sections') s where not exists (select 1 from attendance_overview(app.school_today()) o where o.class_name || ' ' || o.section_name = s ->> 'name')$$, 0);
select pg_temp.act_as('00000000-0000-0000-0000-000000000005');
select pg_temp.check_count('parent gets no reports', $$select 1 where money_report(app.school_today() - 400, app.school_today()) is not null or dues_report() is not null or students_report(app.school_today() - 400, app.school_today()) is not null or jsonb_array_length(attendance_report(app.school_today() - 400, app.school_today()) -> 'days') > 0 or jsonb_array_length(exam_report(app.school_today() - 400, app.school_today())) > 0$$, 0);
select pg_temp.act_as(null, 'anon');
select pg_temp.check_refused('visitor asks for a report', 'select attendance_report(current_date, current_date)');
select pg_temp.check_refused('visitor asks for exam averages', 'select exam_report(current_date, current_date)');

-- HR and payroll
reset role;
insert into auth.users (id, email) values ('00000000-0000-0000-0000-0000000000f1', 'hr@test.local');
insert into profiles (id, full_name, role) values ('00000000-0000-0000-0000-0000000000f1', 'HR Person', 'hr');
create function pg_temp.pay_month(back integer) returns date language sql as $$ select (date_trunc('month', app.school_today()) - make_interval(months => back))::date $$;
create function pg_temp.check_code(label text, statement text, code text) returns void language plpgsql as $$
begin
  begin execute statement; exception when others then
    if sqlstate = code then raise notice 'ok   % (%)', label, code; return; end if;
    raise;
  end;
  raise exception 'FAIL %: was allowed', label;
end $$;
select pg_temp.act_as('00000000-0000-0000-0000-0000000000f1');
select pg_temp.check_count('hr sees no students', 'select * from students', 0);
select pg_temp.check_count('hr sees no receipts', 'select * from receipts', 0);
select pg_temp.check_count('hr sees no expenses', 'select * from expenses', 0);
select pg_temp.check_count('hr reads staff profiles only', $$select 1 from profiles where role in ('parent', 'student')$$, 0);
select pg_temp.check_count('hr cannot list sign-in accounts', 'select * from staff_accounts()', 0);
select pg_temp.check_refused('hr makes themself super admin', $$update profiles set role = 'super_admin' where id = '00000000-0000-0000-0000-0000000000f1'$$);
select pg_temp.check_refused('hr decides leave', $$select decide_leave(gen_random_uuid(), true)$$);
select pg_temp.check_allowed('hr adds staff', $$insert into employees (id, employee_no, profile_id, full_name, kind, job_title, joined_on, pf) values
  ('e0000000-0000-0000-0000-000000000001', 1, '00000000-0000-0000-0000-000000000003', 'Teacher', 'Teaching', 'Teacher', '2020-01-01', true),
  ('e0000000-0000-0000-0000-000000000002', 1, null, 'Driver', 'NonTeaching', 'Driver', pg_temp.pay_month(1) + 9, false)$$);
select pg_temp.check_refused('hr adds the own record', $$insert into employees (employee_no, profile_id, full_name, kind, job_title, joined_on) values (1, '00000000-0000-0000-0000-0000000000f1', 'HR', 'NonTeaching', 'HR', '2020-01-01')$$);
select pg_temp.check_refused('a parent account on a staff record', $$insert into employees (employee_no, profile_id, full_name, kind, job_title, joined_on) values (1, '00000000-0000-0000-0000-000000000005', 'X', 'Teaching', 'X', '2020-01-01')$$);
select pg_temp.check_allowed('hr adds the details', $$insert into staff_education (id, employee_id, level, name, file_paths) values ('e1000000-0000-0000-0000-000000000001', 'e0000000-0000-0000-0000-000000000001', 'Graduate', 'B.A.', '{e/certificate-a.pdf}')$$);
select pg_temp.check_allowed('hr adds an earlier job', $$insert into staff_jobs (id, employee_id, employer, job_title, starts, ends, file_paths) values (gen_random_uuid(), 'e0000000-0000-0000-0000-000000000001', 'X', 'Teacher', '2015-01-01', '2016-01-01', '{e/letter-a.pdf}')$$);
select pg_temp.check_refused('a qualification without a paper', $$insert into staff_education (id, employee_id, level, name) values (gen_random_uuid(), 'e0000000-0000-0000-0000-000000000001', 'Graduate', 'B.A.')$$);
select pg_temp.check_refused('an earlier job without a paper', $$insert into staff_jobs (id, employee_id, employer, job_title, starts, ends) values (gen_random_uuid(), 'e0000000-0000-0000-0000-000000000001', 'X', 'Teacher', '2015-01-01', '2016-01-01')$$);
select pg_temp.check_refused('taking out the last paper', $$update staff_education set file_paths = '{}' where id = 'e1000000-0000-0000-0000-000000000001'$$);
select pg_temp.check_allowed('hr adds a document', $$insert into staff_documents (id, employee_id, kind, number, file_paths) values ('e2000000-0000-0000-0000-000000000001', 'e0000000-0000-0000-0000-000000000001', 'Aadhaar', '9012', '{e/a.pdf}')$$);
select pg_temp.check_refused('a whole Aadhaar number', $$update staff_documents set number = '123456789012'$$);
select pg_temp.check_refused('a document without a file', $$insert into staff_documents (id, employee_id, kind, file_paths) values (gen_random_uuid(), 'e0000000-0000-0000-0000-000000000001', 'Pan', '{}')$$);
select pg_temp.check_allowed('hr stores staff files', $$insert into storage.objects (bucket_id, name) values ('staff', 'e/a.pdf'), ('staff', 'e/unused.pdf'), ('staff', 'e/certificate-a.pdf'), ('staff', 'e/letter-a.pdf')$$);
reset role;
insert into employees (id, employee_no, profile_id, full_name, kind, job_title, joined_on) values ('e0000000-0000-0000-0000-0000000000f1', 1, '00000000-0000-0000-0000-0000000000f1', 'HR', 'NonTeaching', 'HR', '2020-01-01');
insert into staff_education (id, employee_id, level, name) values ('e1000000-0000-0000-0000-0000000000f1', 'e0000000-0000-0000-0000-0000000000f1', 'Graduate', 'B.A.');
select pg_temp.act_as('00000000-0000-0000-0000-0000000000f1');
select pg_temp.check_refused('hr adds to the own details', $$insert into staff_education (id, employee_id, level, name, file_paths) values (gen_random_uuid(), 'e0000000-0000-0000-0000-0000000000f1', 'Doctorate', 'Ph.D.', '{x}')$$);
select pg_temp.check_count('hr reads the own details', $$select 1 from staff_education where employee_id = 'e0000000-0000-0000-0000-0000000000f1'$$, 1);
select pg_temp.check_refused('hr changes the own details', $$update staff_education set name = 'Ph.D.' where employee_id = 'e0000000-0000-0000-0000-0000000000f1'$$);
select pg_temp.check_refused('hr moves details to the own record', $$update staff_education set employee_id = 'e0000000-0000-0000-0000-0000000000f1' where id = 'e1000000-0000-0000-0000-000000000001'$$);
do $$
declare person text;
begin
  -- The clerk, a teacher, a parent
  foreach person in array array['02', '03', '05'] loop
    perform pg_temp.act_as('00000000-0000-0000-0000-0000000000' || person);
    perform pg_temp.check_count(person || ' sees no staff details', 'select id from staff_education union all select id from staff_jobs union all select id from staff_documents', 0);
    perform pg_temp.check_count(person || ' sees no staff files', $q$select 1 from storage.objects where bucket_id = 'staff'$q$, 0);
    perform pg_temp.check_refused(person || ' adds staff details', $q$insert into staff_education (id, employee_id, level, name) values (gen_random_uuid(), 'e0000000-0000-0000-0000-000000000001', 'Graduate', 'X')$q$);
    perform pg_temp.check_refused(person || ' stores staff files', $q$insert into storage.objects (bucket_id, name) values ('staff', 'e/x.pdf')$q$);
  end loop;
end $$;
reset role;
delete from employees where id = 'e0000000-0000-0000-0000-0000000000f1';
select pg_temp.act_as('00000000-0000-0000-0000-0000000000f1');
select pg_temp.check_refused('hr writes a salary past the rules', $$insert into staff_salaries (employee_id, starts, basic) values ('e0000000-0000-0000-0000-000000000001', '2020-01-01', 1)$$);
select pg_temp.check_allowed('hr sets salaries', $$select set_salary('e0000000-0000-0000-0000-000000000001', pg_temp.pay_month(1), 20000, 0, '[{"name":"House rent","amount":4000}]', '[{"name":"Income tax","amount":500}]'), set_salary('e0000000-0000-0000-0000-000000000002', pg_temp.pay_month(1), 9000, 0, '[]', '[]')$$);
select pg_temp.check_refused('an allowance below zero', $$select set_salary('e0000000-0000-0000-0000-000000000001', pg_temp.pay_month(1), 20000, 0, '[{"name":"X","amount":-5}]', '[]')$$);
select pg_temp.check_allowed('hr sets the tax', $$select set_payroll_settings(12, 12, 15000, '[{"from":0,"tax":0},{"from":15000,"tax":200}]', null)$$);
select pg_temp.check_allowed('hr notes an advance', $$select add_advance('e0000000-0000-0000-0000-0000000000a1', 'e0000000-0000-0000-0000-000000000001', pg_temp.pay_month(1), 2500, 2000, null)$$);
select pg_temp.check_allowed('hr prepares a month', 'select prepare_payroll(pg_temp.pay_month(1))');
-- 24000 earned. PF 12% of 15000, tax 200, income tax 500 and 2000 of the advance are held back.
select pg_temp.check_count('a whole month', $$select 1 from payslips where employee_id = 'e0000000-0000-0000-0000-000000000001' and gross = 24000 and pf = 1800 and pf_employer = 1800 and pt = 200 and net = 19500 and days = 30$$, 1);
select pg_temp.check_count('from the tenth day on', $$select 1 from payslips where employee_id = 'e0000000-0000-0000-0000-000000000002' and days = extract(day from pg_temp.pay_month(0) - 1) - 9 and net = round(9000 * days / 30)$$, 1);
select pg_temp.check_allowed('unpaid days', $$select change_payslip((select id from payslips where employee_id = 'e0000000-0000-0000-0000-000000000001'), 3, '[{"name":"Bonus","amount":1000}]', '[]', null)$$);
select pg_temp.check_count('27 days and a bonus', $$select 1 from payslips where employee_id = 'e0000000-0000-0000-0000-000000000001' and gross = 21600 + 1000 and net = 22600 - 1800 - 200 - 500 - 2000$$, 1);
select pg_temp.check_code('figures that changed are not sent', 'select submit_payroll(pg_temp.pay_month(1), 1)', 'PY008');
select pg_temp.check_code('nothing is paid from a draft', $$select pay_salaries(gen_random_uuid(), pg_temp.pay_month(1), array(select id from payslips), app.school_today(), 'Cash', null)$$, 'PY005');
select pg_temp.check_allowed('hr sends it', 'select submit_payroll(pg_temp.pay_month(1), (select sum(net) from payslips))');
select pg_temp.check_refused('hr approves', 'select approve_payroll(pg_temp.pay_month(1), (select sum(net) from payslips))');
select pg_temp.check_code('a payslip that was sent stays', $$select change_payslip((select id from payslips limit 1), 0, '[]', '[]', null)$$, 'PY005');
select pg_temp.act_as('00000000-0000-0000-0000-000000000003');
select pg_temp.check_count('teacher sees no payslip before approval', 'select * from payslips', 0);
select pg_temp.check_count('teacher sees no staff records', 'select * from employees', 0);
select pg_temp.check_refused('teacher sets a salary', $$select set_salary('e0000000-0000-0000-0000-000000000001', pg_temp.pay_month(0), 90000, 0, '[]', '[]')$$);
select pg_temp.check_count('teacher gets no staff list', 'select 1 where staff_list() is not null', 0);
select pg_temp.act_as('00000000-0000-0000-0000-000000000001');
select pg_temp.check_allowed('super admin approves', 'select approve_payroll(pg_temp.pay_month(1), (select sum(net) from payslips))');
select pg_temp.act_as('00000000-0000-0000-0000-0000000000f1');
select pg_temp.check_refused('hr opens an approved month', 'select reopen_payroll(pg_temp.pay_month(1), null)');
select pg_temp.check_code('an approved month keeps its salaries', $$select set_salary('e0000000-0000-0000-0000-000000000001', pg_temp.pay_month(1), 1, 0, '[]', '[]')$$, 'PY003');
select pg_temp.check_allowed('hr pays', $$select pay_salaries('e0000000-0000-0000-0000-0000000000b1', pg_temp.pay_month(1), array(select id from payslips), app.school_today(), 'BankTransfer', 'N1')$$);
select pg_temp.check_code('nobody is paid twice', $$select pay_salaries(gen_random_uuid(), pg_temp.pay_month(1), array(select id from payslips), app.school_today(), 'Cash', null)$$, 'PY010');
select pg_temp.check_refused('hr undoes a payment', $$select undo_salary_payment('e0000000-0000-0000-0000-0000000000b1', 'x')$$);
select pg_temp.check_allowed('the next month', 'select prepare_payroll(pg_temp.pay_month(0))');
select pg_temp.check_count('only the rest of the advance', $$select 1 from payslip_advances a join payslips p on p.id = a.payslip_id where p.month = pg_temp.pay_month(0) and a.amount = 500$$, 1);
select pg_temp.act_as('00000000-0000-0000-0000-000000000002');
select pg_temp.check_count('clerk sees the total as one expense', $$select 1 from expenses where category = 'Salaries' and paid_to = 'Staff' and note like '%2 people'$$, 1);
select pg_temp.check_count('clerk sees no payslips', 'select * from payslips', 0);
select pg_temp.check_count('clerk sees no payroll', 'select 1 where payroll_summary() <> ''[]''', 0);
select pg_temp.act_as('00000000-0000-0000-0000-000000000003');
select pg_temp.check_count('teacher sees the own payslip only', 'select * from payslips', 1);
select pg_temp.act_as('00000000-0000-0000-0000-000000000001');
select pg_temp.check_code('the payroll keeps its expense', $$select remove_expense((select expense_no from expenses e join payroll_payments p on p.expense_id = e.id), 'x')$$, 'PY001');
select pg_temp.check_allowed('super admin undoes a payment', $$select undo_salary_payment('e0000000-0000-0000-0000-0000000000b1', 'Wrong account')$$);
select pg_temp.check_count('the expense goes with it', $$select 1 from expenses e join payroll_payments p on p.expense_id = e.id where e.removed_at is null$$, 0);
select pg_temp.act_as('00000000-0000-0000-0000-000000000005');
select pg_temp.check_count('parent sees no payslips', 'select * from payslips', 0);
select pg_temp.check_refused('parent prepares a payroll', 'select prepare_payroll(pg_temp.pay_month(0))');
select pg_temp.act_as(null, 'anon');
select pg_temp.check_refused('visitor reads staff records', 'select * from employees');
select pg_temp.check_refused('visitor reads the payroll', 'select payroll_summary()');

\echo WhatsApp lists
reset role;
update system_settings set whatsapp_token = 'v1:x', whatsapp_notice_template_status = null, whatsapp_enabled = false, online_access_enabled = true;
update students set whatsapp_off = false, guardian_phone = '98765 43210' where id = '50000000-0000-0000-0000-000000000001';
delete from outbound_queue;
select pg_temp.check_count('numbers are read as in the portal', $$select 1 where app.whatsapp_number('{98765 43210}') = '919876543210' and app.whatsapp_number('{+91 98765-43210}') = '919876543210' and app.whatsapp_number('{09876543210}') = '919876543210'
  and app.whatsapp_number('{+977 984 123 4567}') = '9779841234567' and app.whatsapp_number('{2450123,9876543210}') = '919876543210' and app.whatsapp_number('{}') is null and app.whatsapp_number(null) is null$$, 1);
select pg_temp.act_as('00000000-0000-0000-0000-000000000002');
select pg_temp.check_count('clerk has families and classes only', $$select 1 from jsonb_array_elements(whatsapp_lists() -> 'lists') l where l ->> 'key' in ('everyone', 'staff', 'teaching', 'nonteaching')$$, 0);
select pg_temp.check_count('clerk reads the families', $$select 1 from jsonb_array_elements(whatsapp_list('families') -> 'people') p where p ->> 'kind' <> 'student'$$, 0);
select pg_temp.check_refused('clerk reads the staff list', $$select whatsapp_list('staff')$$);
select pg_temp.check_refused('clerk reads the list of everyone', $$select whatsapp_list('everyone')$$);
select pg_temp.check_code('no notice before Meta approves', $$select send_notice('f0000000-0000-0000-0000-000000000001', 'families', 'x')$$, 'WA001');
select pg_temp.check_missing('a list that is not there', $$select whatsapp_list('x')$$);
reset role;
update system_settings set whatsapp_notice_template_status = 'APPROVED';
select pg_temp.act_as('00000000-0000-0000-0000-000000000002');
select pg_temp.check_refused('clerk writes to staff', $$select send_notice('f0000000-0000-0000-0000-000000000001', 'teaching', 'x')$$);
select pg_temp.check_refused('clerk adds a notice by hand', $$insert into whatsapp_notices (id, list_name, has_staff, words) values (gen_random_uuid(), 'x', false, 'x')$$);
select pg_temp.check_count('clerk writes to families', $$select 1 where send_notice('f0000000-0000-0000-0000-000000000001', 'families', E'School is\n closed') > 0$$, 1);
select pg_temp.check_count('on one line', $$select 1 from whatsapp_notices where words = 'School is closed'$$, 1);
select pg_temp.check_count('a second send adds nothing', $$select 1 where send_notice('f0000000-0000-0000-0000-000000000001', 'families', 'x') = (select count(*) from outbound_queue)$$, 1);
select pg_temp.check_count('each number once', $$select recipient from outbound_queue group by recipient having count(*) > 1$$, 0);
select pg_temp.act_as('00000000-0000-0000-0000-000000000001');
select pg_temp.check_count('admin has every list', $$select 1 from jsonb_array_elements(whatsapp_lists() -> 'lists') l where l ->> 'key' in ('everyone', 'families', 'staff', 'teaching', 'nonteaching')$$, 5);
select pg_temp.check_count('staff are teaching and non-teaching', $$select 1 where jsonb_array_length(whatsapp_list('staff') -> 'people') = jsonb_array_length(whatsapp_list('teaching') -> 'people') + jsonb_array_length(whatsapp_list('nonteaching') -> 'people')$$, 1);
select pg_temp.check_count('everyone is families and staff', $$select 1 where jsonb_array_length(whatsapp_list('everyone') -> 'people') = jsonb_array_length(whatsapp_list('families') -> 'people') + jsonb_array_length(whatsapp_list('staff') -> 'people')$$, 1);
select pg_temp.check_allowed('admin writes to everyone', $$select send_notice('f0000000-0000-0000-0000-000000000002', 'everyone', 'To all')$$);
select pg_temp.act_as('00000000-0000-0000-0000-000000000002');
select pg_temp.check_count('clerk sees own notice only', 'select * from whatsapp_notices', 1);
select pg_temp.check_count('and not who got the other', $$select 1 from outbound_queue where notice_id = 'f0000000-0000-0000-0000-000000000002'$$, 0);
select pg_temp.check_missing('clerk stops a notice to staff', $$select stop_notice('f0000000-0000-0000-0000-000000000002')$$);
reset role;
create or replace function app.is_message_time() returns boolean language sql stable set search_path = '' as 'select true';
select pg_temp.act_as(null, 'service_role');
select pg_temp.check_count('notices go out with their words', $$select 1 from claim_whatsapp() where kind = 'notice' and words in ('School is closed', 'To all') and phones[1] = '+919876543210'$$, 2);
reset role;
update outbound_queue set claimed_at = null;
select pg_temp.act_as('00000000-0000-0000-0000-000000000002');
select pg_temp.check_count('clerk stops the rest', $$select 1 where stop_notice('f0000000-0000-0000-0000-000000000001') > 0$$, 1);
reset role;
update students set whatsapp_off = true where id = '50000000-0000-0000-0000-000000000001';
select pg_temp.act_as('00000000-0000-0000-0000-000000000001');
select pg_temp.check_count('who said no is left out everywhere', $$select 1 from jsonb_array_elements(whatsapp_list('everyone') -> 'people') p where p ->> 'number' = '919876543210' and p ->> 'blocked' is null$$, 0);
select pg_temp.act_as('00000000-0000-0000-0000-000000000003');
select pg_temp.check_refused('teacher reads the lists', 'select whatsapp_lists()');
select pg_temp.check_refused('teacher sends a notice', $$select send_notice(gen_random_uuid(), 'families', 'x')$$);
select pg_temp.check_count('teacher sees no notices', 'select * from whatsapp_notices', 0);
select pg_temp.act_as('00000000-0000-0000-0000-000000000005');
select pg_temp.check_refused('parent reads a list', $$select whatsapp_list('families')$$);
select pg_temp.act_as(null, 'anon');
select pg_temp.check_refused('visitor reads a list', $$select whatsapp_list('families')$$);
select pg_temp.check_refused('visitor reads notices', 'select notice_page(0, 20)');

select pg_temp.act_as('00000000-0000-0000-0000-000000000007');
select pg_temp.check_count('former admin sees no settings', 'select id from system_settings', 0);
select pg_temp.check_count('former admin sees no students', 'select * from students', 0);
select pg_temp.check_count('former admin cannot list staff', 'select * from staff_accounts()', 0);
select pg_temp.check_refused('former admin reactivates themself', $$update profiles set is_active = true where id = '00000000-0000-0000-0000-000000000007'$$);

reset role;
do $$
declare missing text;
begin
  select string_agg(tablename, ', ') into missing from pg_tables where schemaname = 'public' and not rowsecurity;
  if missing is not null then raise exception 'FAIL tables without row-level security: %', missing; end if;
end $$;
\echo All row-level security checks passed
rollback;
