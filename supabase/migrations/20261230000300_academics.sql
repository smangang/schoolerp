-- Classes, students, attendance, timetable, exams and homework.

create type public.subject_type as enum ('Theory', 'Practical');
create type public.gender as enum ('Male', 'Female', 'Other');
create type public.student_status as enum ('Active', 'Alumni', 'TC_Issued');
create type public.attendance_status as enum ('Present', 'Absent', 'Late', 'Excused');
create type public.notification_status as enum ('Pending', 'Sent', 'Skipped');

create table public.academic_years (
  id uuid primary key default gen_random_uuid(),
  name text not null unique,
  start_date date not null,
  end_date date not null check (end_date > start_date),
  is_current boolean not null default false
);
create unique index academic_years_one_current on public.academic_years (is_current) where is_current;

create table public.classes (
  id uuid primary key default gen_random_uuid(),
  name text not null unique,
  sort_order smallint not null default 0
);

create table public.sections (
  id uuid primary key default gen_random_uuid(),
  class_id uuid not null references public.classes (id) on delete restrict,
  section_name text not null,
  class_teacher_id uuid references public.profiles (id) on delete set null,
  capacity smallint check (capacity > 0),
  unique (class_id, section_name),
  unique (id, class_id)
);
create index sections_class_teacher_idx on public.sections (class_teacher_id);

create table public.subjects (
  id uuid primary key default gen_random_uuid(),
  name text not null,
  code text not null,
  class_id uuid not null references public.classes (id) on delete restrict,
  teacher_id uuid references public.profiles (id) on delete set null,
  type public.subject_type not null default 'Theory',
  unique (class_id, code),
  unique (id, class_id)
);
create index subjects_teacher_idx on public.subjects (teacher_id);

create table public.students (
  id uuid primary key default gen_random_uuid(),
  profile_id uuid unique references public.profiles (id) on delete set null,
  full_name text not null check (length(trim(full_name)) between 1 and 200),
  admission_no text not null unique,
  roll_no smallint check (roll_no > 0),
  class_id uuid not null references public.classes (id) on delete restrict,
  section_id uuid,
  dob date,
  gender public.gender,
  blood_group text check (blood_group in ('A+', 'A-', 'B+', 'B-', 'AB+', 'AB-', 'O+', 'O-')),
  address text,
  photo_path text,
  status public.student_status not null default 'Active',
  -- The section always belongs to the student's class.
  foreign key (section_id, class_id) references public.sections (id, class_id) on delete restrict
);
create index students_class_section_idx on public.students (class_id, section_id);
create unique index students_roll_no_idx on public.students (section_id, roll_no) where status = 'Active';

create table public.student_parents (
  parent_profile_id uuid not null references public.profiles (id) on delete cascade,
  student_id uuid not null references public.students (id) on delete cascade,
  relationship text not null,
  is_primary_contact boolean not null default false,
  primary key (parent_profile_id, student_id)
);
create index student_parents_student_idx on public.student_parents (student_id);
create unique index student_parents_one_primary on public.student_parents (student_id) where is_primary_contact;

create table public.attendance (
  id uuid primary key default gen_random_uuid(),
  student_id uuid not null references public.students (id) on delete restrict,
  class_id uuid not null references public.classes (id) on delete restrict,
  date date not null default current_date,
  status public.attendance_status not null default 'Present',
  marked_by uuid references public.profiles (id) on delete set null default auth.uid(),
  notification_status public.notification_status not null default 'Pending',
  unique (student_id, date)
);
create index attendance_class_date_idx on public.attendance (class_id, date);

create table public.timetables (
  id uuid primary key default gen_random_uuid(),
  class_id uuid not null,
  section_id uuid not null,
  day_of_week smallint not null check (day_of_week between 1 and 7),
  period_no smallint not null check (period_no > 0),
  start_time time not null,
  end_time time not null check (end_time > start_time),
  subject_id uuid not null,
  teacher_id uuid not null references public.profiles (id) on delete restrict,
  room_no text,
  foreign key (section_id, class_id) references public.sections (id, class_id) on delete cascade,
  foreign key (subject_id, class_id) references public.subjects (id, class_id) on delete restrict,
  -- One lesson per section, teacher and room in any period.
  unique (section_id, day_of_week, period_no),
  unique (teacher_id, day_of_week, period_no),
  unique (room_no, day_of_week, period_no)
);
comment on column public.timetables.day_of_week is '1 = Monday ... 7 = Sunday';

create table public.exams (
  id uuid primary key default gen_random_uuid(),
  academic_year_id uuid not null references public.academic_years (id) on delete restrict,
  name text not null,
  term text not null,
  results_published boolean not null default false,
  unique (academic_year_id, term, name)
);

create table public.exam_marks (
  exam_id uuid not null references public.exams (id) on delete restrict,
  student_id uuid not null references public.students (id) on delete restrict,
  subject_id uuid not null references public.subjects (id) on delete restrict,
  marks_obtained numeric(6, 2) check (marks_obtained >= 0),
  max_marks numeric(6, 2) not null check (max_marks > 0),
  grade text,
  teacher_remarks text,
  primary key (exam_id, student_id, subject_id),
  check (marks_obtained <= max_marks)
);
create index exam_marks_student_idx on public.exam_marks (student_id);
create index exam_marks_subject_idx on public.exam_marks (subject_id);

create table public.homework (
  id uuid primary key default gen_random_uuid(),
  class_id uuid not null references public.classes (id) on delete cascade,
  -- Empty means the whole class.
  section_id uuid,
  subject_id uuid not null,
  teacher_id uuid not null references public.profiles (id) on delete restrict default auth.uid(),
  title text not null,
  description text,
  attachment_path text,
  due_date date,
  foreign key (section_id, class_id) references public.sections (id, class_id) on delete cascade,
  foreign key (subject_id, class_id) references public.subjects (id, class_id) on delete restrict
);
create index homework_class_section_idx on public.homework (class_id, section_id, due_date);

-- Who may see whom ------------------------------------------------------------

-- The signed-in user is this student, or one of the student's parents.
create function app.is_family_of(student uuid) returns boolean
language sql stable security definer set search_path = ''
as $$
  select app.is_member() and (
    exists (select 1 from public.students s where s.id = student and s.profile_id = auth.uid())
    or exists (select 1 from public.student_parents p where p.student_id = student and p.parent_profile_id = auth.uid())
  )
$$;

-- Class teacher, subject teacher or timetabled teacher. With no section given,
-- teaching any section of the class counts.
create function app.teaches(class uuid, section uuid) returns boolean
language sql stable security definer set search_path = ''
as $$
  select app.has_role('teacher') and (
    exists (select 1 from public.sections s where s.class_id = class and (section is null or s.id = section) and s.class_teacher_id = auth.uid())
    or exists (select 1 from public.subjects s where s.class_id = class and s.teacher_id = auth.uid())
    or exists (select 1 from public.timetables t where t.class_id = class and (section is null or t.section_id = section) and t.teacher_id = auth.uid())
  )
$$;

create function app.teaches_student(student uuid) returns boolean
language sql stable security definer set search_path = ''
as $$ select exists (select 1 from public.students s where s.id = student and app.teaches(s.class_id, s.section_id)) $$;

-- A student, or a child of a parent, sits in this class (and section, if given).
create function app.family_in(class uuid, section uuid) returns boolean
language sql stable security definer set search_path = ''
as $$
  select exists (
    select 1 from public.students s
    where s.class_id = class and (section is null or s.section_id = section) and app.is_family_of(s.id)
  )
$$;

create function app.teaches_subject_to(subject uuid, student uuid) returns boolean
language sql stable security definer set search_path = ''
as $$
  select app.has_role('teacher') and exists (
    select 1 from public.students s
    join public.subjects sub on sub.id = subject and sub.class_id = s.class_id
    where s.id = student and (
      sub.teacher_id = auth.uid()
      or exists (select 1 from public.timetables t where t.subject_id = sub.id and t.section_id = s.section_id and t.teacher_id = auth.uid())
    )
  )
$$;

create function app.results_published(exam uuid) returns boolean
language sql stable security definer set search_path = ''
as $$ select coalesce((select e.results_published from public.exams e where e.id = exam), false) $$;

-- Used by policies, so every signed-in user must be able to run them.
grant execute on all functions in schema app to authenticated;

-- Policies --------------------------------------------------------------------

alter table public.academic_years enable row level security;
alter table public.classes enable row level security;
alter table public.sections enable row level security;
alter table public.subjects enable row level security;
alter table public.students enable row level security;
alter table public.student_parents enable row level security;
alter table public.attendance enable row level security;
alter table public.timetables enable row level security;
alter table public.exams enable row level security;
alter table public.exam_marks enable row level security;
alter table public.homework enable row level security;

grant select, insert, update, delete on
  public.academic_years, public.classes, public.sections, public.subjects, public.students,
  public.student_parents, public.attendance, public.timetables, public.exams, public.exam_marks, public.homework
to authenticated;
-- The public admission form lists the classes on offer.
grant select on public.classes to anon;
create policy "anyone reads classes" on public.classes for select to anon using (true);

-- School structure: everyone signed in reads it, the super admin edits it.
do $$
declare t text;
begin
  foreach t in array array['academic_years', 'classes', 'sections', 'subjects', 'exams'] loop
    execute format('create policy "members read" on public.%I for select to authenticated using ((select app.is_member()))', t);
    execute format('create policy "super admin manages" on public.%I for all to authenticated using ((select app.has_role(''super_admin''))) with check ((select app.has_role(''super_admin'')))', t);
  end loop;
end $$;

create policy "office manages students" on public.students for all to authenticated
  using ((select app.has_role('super_admin', 'accountant'))) with check ((select app.has_role('super_admin', 'accountant')));
create policy "teachers read their students" on public.students for select to authenticated
  using (app.teaches(class_id, section_id));
create policy "family reads student" on public.students for select to authenticated
  using (app.is_family_of(id));

create policy "office manages parent links" on public.student_parents for all to authenticated
  using ((select app.has_role('super_admin', 'accountant'))) with check ((select app.has_role('super_admin', 'accountant')));
create policy "parents read own links" on public.student_parents for select to authenticated
  using (parent_profile_id = (select auth.uid()) and (select app.is_member()));
create policy "teachers read parents of their students" on public.student_parents for select to authenticated
  using (app.teaches_student(student_id));

-- Teachers can reach the parents of the students they teach.
create policy "teachers read parents of their students" on public.profiles for select to authenticated
  using (
    role = 'parent' and (select app.has_role('teacher'))
    and exists (select 1 from public.student_parents p where p.parent_profile_id = profiles.id)
  );

create policy "super admin manages attendance" on public.attendance for all to authenticated
  using ((select app.has_role('super_admin'))) with check ((select app.has_role('super_admin')));
create policy "teachers read attendance" on public.attendance for select to authenticated
  using (app.teaches_student(student_id));
create policy "teachers mark attendance" on public.attendance for insert to authenticated
  with check (app.teaches_student(student_id) and marked_by = (select auth.uid()));
create policy "teachers correct attendance" on public.attendance for update to authenticated
  using (app.teaches_student(student_id)) with check (app.teaches_student(student_id) and marked_by = (select auth.uid()));
create policy "office reads attendance" on public.attendance for select to authenticated
  using ((select app.has_role('accountant')));
create policy "family reads attendance" on public.attendance for select to authenticated
  using (app.is_family_of(student_id));

create policy "super admin manages timetable" on public.timetables for all to authenticated
  using ((select app.has_role('super_admin'))) with check ((select app.has_role('super_admin')));
create policy "staff read timetable" on public.timetables for select to authenticated
  using ((select app.has_role('accountant', 'teacher')));
create policy "family reads timetable" on public.timetables for select to authenticated
  using (app.family_in(class_id, section_id));

create policy "super admin manages marks" on public.exam_marks for all to authenticated
  using ((select app.has_role('super_admin'))) with check ((select app.has_role('super_admin')));
create policy "teachers read marks of their students" on public.exam_marks for select to authenticated
  using (app.teaches_student(student_id));
create policy "subject teachers enter marks" on public.exam_marks for insert to authenticated
  with check (app.teaches_subject_to(subject_id, student_id) and not app.results_published(exam_id));
create policy "subject teachers correct marks" on public.exam_marks for update to authenticated
  using (app.teaches_subject_to(subject_id, student_id) and not app.results_published(exam_id))
  with check (app.teaches_subject_to(subject_id, student_id) and not app.results_published(exam_id));
create policy "family reads published marks" on public.exam_marks for select to authenticated
  using (app.results_published(exam_id) and app.is_family_of(student_id));

create policy "super admin manages homework" on public.homework for all to authenticated
  using ((select app.has_role('super_admin'))) with check ((select app.has_role('super_admin')));
create policy "teachers read homework" on public.homework for select to authenticated
  using (app.teaches(class_id, section_id));
create policy "teachers manage own homework" on public.homework for all to authenticated
  using (teacher_id = (select auth.uid()) and (select app.has_role('teacher')))
  with check (teacher_id = (select auth.uid()) and app.teaches(class_id, section_id));
create policy "family reads homework" on public.homework for select to authenticated
  using (app.family_in(class_id, section_id));
