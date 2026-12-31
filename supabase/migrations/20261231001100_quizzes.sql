-- Practice quizzes: multiple-choice questions that a teacher shares and students answer as often as they like.

-- [{"text": "2 + 2", "options": ["3", "4"], "answer": 1, "why": "Count on from 2"}], where answer counts from 0.
create function app.good_questions(questions jsonb) returns boolean
language plpgsql immutable set search_path = ''
as $$
declare q jsonb;
begin
  if jsonb_typeof(questions) is distinct from 'array' then return false; end if;
  if jsonb_array_length(questions) not between 1 and 50 then return false; end if;
  for q in select * from jsonb_array_elements(questions) loop
    if jsonb_typeof(q -> 'text') is distinct from 'string' or jsonb_typeof(q -> 'why') is distinct from 'string'
      or jsonb_typeof(q -> 'options') is distinct from 'array' or jsonb_typeof(q -> 'answer') is distinct from 'number' then return false; end if;
    if length(trim(q ->> 'text')) not between 1 and 500 or length(q ->> 'why') > 500
      or jsonb_array_length(q -> 'options') not between 2 and 5
      or (q ->> 'answer') !~ '^[0-4]$' or (q ->> 'answer')::int >= jsonb_array_length(q -> 'options') then return false; end if;
    if exists (select 1 from jsonb_array_elements(q -> 'options') o where jsonb_typeof(o) <> 'string' or length(trim(o #>> '{}')) not between 1 and 200) then return false; end if;
  end loop;
  return true;
end $$;

create table public.quizzes (
  id uuid primary key,
  class_id uuid not null references public.classes (id) on delete cascade,
  -- Empty means the whole class.
  section_id uuid,
  subject_id uuid not null,
  teacher_id uuid not null references public.profiles (id) on delete restrict,
  title text not null check (length(trim(title)) between 1 and 120),
  question_count smallint not null,
  -- Students see only shared quizzes.
  shared boolean not null default false,
  -- Goes up when the questions may have moved, so answers to an older version are not marked against the new one.
  version integer not null default 1,
  -- Once somebody has answered, questions can be corrected but not added, removed or given other numbers of options.
  answered boolean not null default false,
  created_at timestamptz not null default now(),
  foreign key (section_id, class_id) references public.sections (id, class_id) on delete cascade,
  foreign key (subject_id, class_id) references public.subjects (id, class_id) on delete restrict
);
create index quizzes_class_section_idx on public.quizzes (class_id, section_id, created_at desc);
create index quizzes_teacher_idx on public.quizzes (teacher_id);
create index quizzes_subject_idx on public.quizzes (subject_id);

-- Apart from the quiz, because students may read the quiz but not the right answers.
create table public.quiz_questions (
  quiz_id uuid primary key references public.quizzes (id) on delete cascade,
  questions jsonb not null check (app.good_questions(questions))
);

create table public.quiz_attempts (
  -- Made by the phone, so that answers sent twice count once.
  id uuid primary key,
  quiz_id uuid not null references public.quizzes (id) on delete cascade,
  student_id uuid not null references public.students (id) on delete cascade,
  -- The option chosen for each question, counted from 0, or null where none was.
  answers smallint[] not null,
  score smallint not null,
  total smallint not null,
  finished_at timestamptz not null default now()
);
create index quiz_attempts_quiz_idx on public.quiz_attempts (quiz_id, student_id, finished_at);
create index quiz_attempts_student_idx on public.quiz_attempts (student_id);

alter table public.quizzes enable row level security;
alter table public.quiz_questions enable row level security;
alter table public.quiz_attempts enable row level security;
revoke all on public.quizzes, public.quiz_questions, public.quiz_attempts from anon, authenticated;
grant select, delete, update (shared) on public.quizzes to authenticated;
grant select on public.quiz_questions, public.quiz_attempts to authenticated;

create policy "super admin manages quizzes" on public.quizzes for all to authenticated
  using ((select app.has_role('super_admin'))) with check ((select app.has_role('super_admin')));
create policy "teachers read own quizzes" on public.quizzes for select to authenticated
  using (teacher_id = (select auth.uid()) and (select app.has_role('teacher')));
create policy "teachers share own quizzes" on public.quizzes for update to authenticated
  using (teacher_id = (select auth.uid()) and (select app.has_role('teacher'))) with check (teacher_id = (select auth.uid()));
create policy "teachers remove own quizzes" on public.quizzes for delete to authenticated
  using (teacher_id = (select auth.uid()) and (select app.has_role('teacher')));
create policy "family reads shared quizzes" on public.quizzes for select to authenticated
  using (shared and app.family_in(class_id, section_id));

create policy "staff read questions" on public.quiz_questions for select to authenticated
  using ((select app.has_role('super_admin')) or ((select app.has_role('teacher'))
    and exists (select 1 from public.quizzes q where q.id = quiz_id and q.teacher_id = (select auth.uid()))));
-- Teachers use quiz_results, which stops when they no longer teach the class.
create policy "family reads attempts" on public.quiz_attempts for select to authenticated
  using ((select app.has_role('super_admin')) or app.is_family_of(student_id));

create function app.quiz_score(questions jsonb, answers smallint[]) returns smallint
language sql immutable set search_path = ''
as $$
  select count(*)::smallint from jsonb_array_elements(questions) with ordinality q (question, n)
  where (q.question ->> 'answer')::smallint = answers[q.n]
$$;

-- Makes a quiz or changes one. A new one needs its subject; without a section it is for the whole class.
create function public.save_quiz(target_quiz uuid, quiz_title text, quiz_questions jsonb, target_subject uuid default null, target_section uuid default null, quiz_shared boolean default false)
returns void
language plpgsql security definer set search_path = ''
as $$
declare quiz public.quizzes; before jsonb;
begin
  if not app.has_role('teacher') then raise exception 'Only teachers write quizzes' using errcode = '42501'; end if;
  if not coalesce(app.good_questions(quiz_questions), false) then raise exception 'These questions are not complete' using errcode = '23514'; end if;
  select * into quiz from public.quizzes q where q.id = target_quiz for update;
  if not found then
    if target_subject is null then raise exception 'No such quiz' using errcode = 'no_data_found'; end if;
    if not app.can_enter_marks(target_subject, target_section) then raise exception 'You do not teach this subject there' using errcode = '42501'; end if;
    insert into public.quizzes (id, class_id, section_id, subject_id, teacher_id, title, question_count, shared)
      select target_quiz, s.class_id, target_section, s.id, auth.uid(), quiz_title, jsonb_array_length(quiz_questions), quiz_shared
      from public.subjects s where s.id = target_subject;
    insert into public.quiz_questions values (target_quiz, quiz_questions);
    return;
  end if;
  if quiz.teacher_id <> auth.uid() then raise exception 'This is not your quiz' using errcode = '42501'; end if;
  if quiz.answered then
    select k.questions into before from public.quiz_questions k where k.quiz_id = quiz.id;
    if (select jsonb_agg(jsonb_array_length(q -> 'options') order by n) from jsonb_array_elements(before) with ordinality a (q, n))
      is distinct from (select jsonb_agg(jsonb_array_length(q -> 'options') order by n) from jsonb_array_elements(quiz_questions) with ordinality b (q, n)) then
      raise exception 'Students have answered this quiz' using errcode = 'QZ001';
    end if;
  end if;
  update public.quizzes q set title = quiz_title, question_count = jsonb_array_length(quiz_questions),
    version = case when q.answered then q.version else q.version + 1 end where q.id = quiz.id;
  update public.quiz_questions k set questions = quiz_questions where k.quiz_id = quiz.id;
  -- A corrected answer counts for those who have already finished.
  update public.quiz_attempts a set score = app.quiz_score(quiz_questions, a.answers) where a.quiz_id = quiz.id;
end $$;

-- The signed-in student, when they study where this quiz is shared.
create function app.quiz_student(target_quiz uuid) returns uuid
language sql stable security definer set search_path = ''
as $$
  select s.id from public.students s
  join public.quizzes q on q.id = target_quiz and q.shared and q.class_id = s.class_id and (q.section_id is null or q.section_id = s.section_id)
  where s.profile_id = auth.uid() and s.status = 'Active' and app.has_role('student')
$$;

-- The questions without the right answers.
create function public.quiz_paper(target_quiz uuid) returns jsonb
language sql stable security definer set search_path = ''
as $$
  select jsonb_build_object('version', q.version, 'questions',
    (select jsonb_agg(jsonb_build_object('text', e.question -> 'text', 'options', e.question -> 'options') order by e.n)
     from jsonb_array_elements(k.questions) with ordinality e (question, n)))
  from public.quizzes q join public.quiz_questions k on k.quiz_id = q.id
  where q.id = target_quiz and app.quiz_student(q.id) is not null
$$;

create function public.finish_quiz(attempt uuid, target_quiz uuid, quiz_version integer, chosen smallint[]) returns void
language plpgsql security definer set search_path = ''
as $$
declare student uuid; quiz public.quizzes; asked jsonb;
begin
  -- Waits for a teacher who is saving, so nothing is marked by the old answers.
  select * into quiz from public.quizzes q where q.id = target_quiz for update;
  student := app.quiz_student(target_quiz);
  if student is null then raise exception 'This quiz is not shared' using errcode = 'no_data_found'; end if;
  if exists (select 1 from public.quiz_attempts a where a.id = attempt and a.student_id = student and a.quiz_id = target_quiz) then return; end if;
  if quiz.version <> quiz_version then raise exception 'This quiz has changed' using errcode = 'QZ001'; end if;
  if (select count(*) from public.quiz_attempts a where a.quiz_id = target_quiz and a.student_id = student) >= 20 then
    raise exception 'This quiz has been tried 20 times' using errcode = 'QZ002';
  end if;
  select k.questions into asked from public.quiz_questions k where k.quiz_id = target_quiz;
  if cardinality(chosen) is distinct from quiz.question_count::int or array_ndims(chosen) <> 1 or exists (
    select 1 from unnest(chosen) with ordinality c (choice, n)
    where c.choice < 0 or c.choice >= jsonb_array_length(asked -> (c.n::int - 1) -> 'options')
  ) then raise exception 'These answers do not fit the quiz' using errcode = '23514'; end if;
  insert into public.quiz_attempts (id, quiz_id, student_id, answers, score, total)
    values (attempt, target_quiz, student, chosen, app.quiz_score(asked, chosen), quiz.question_count);
  if not quiz.answered then update public.quizzes q set answered = true where q.id = target_quiz; end if;
end $$;

-- A finished attempt with the right answers, for the student and the parents.
create function public.quiz_review(attempt uuid) returns jsonb
language sql stable security definer set search_path = ''
as $$
  select jsonb_build_object('score', a.score, 'total', a.total, 'finished_at', a.finished_at, 'answers', to_jsonb(a.answers), 'questions', k.questions)
  from public.quiz_attempts a join public.quizzes q on q.id = a.quiz_id join public.quiz_questions k on k.quiz_id = q.id
  where a.id = attempt and q.shared and app.is_family_of(a.student_id)
$$;

-- How the students there now did, and how many got each question right at their first try.
create function public.quiz_results(target_quiz uuid) returns jsonb
language sql stable security definer set search_path = ''
as $$
  with quiz as (
    select q.* from public.quizzes q
    where q.id = target_quiz and (app.has_role('super_admin') or (app.has_role('teacher') and q.teacher_id = auth.uid() and app.can_enter_marks(q.subject_id, q.section_id)))
  ), here as (
    select s.id, s.full_name, s.roll_no, c.section_name from quiz
    join public.students s on s.class_id = quiz.class_id and (quiz.section_id is null or s.section_id = quiz.section_id) and s.status = 'Active'
    left join public.sections c on c.id = s.section_id
  ), tries as (
    select a.*, row_number() over (partition by a.student_id order by a.finished_at, a.id) as nth
    from public.quiz_attempts a where a.quiz_id = target_quiz and a.student_id in (select h.id from here h)
  ), counted as (
    select t.student_id, count(*) as tries, max(t.score) as best, max(t.score) filter (where t.nth = 1) as first from tries t group by t.student_id
  )
  select jsonb_build_object(
    'students', coalesce((select jsonb_agg(jsonb_build_object('id', h.id, 'full_name', h.full_name, 'roll_no', h.roll_no, 'section_name', h.section_name,
        'tries', coalesce(c.tries, 0), 'first', c.first, 'best', c.best) order by h.section_name nulls last, h.roll_no nulls last, h.full_name, h.id)
      from here h left join counted c on c.student_id = h.id), '[]'),
    'right', (select jsonb_agg((select count(*) from tries t where t.nth = 1 and t.answers[e.n] = (e.question ->> 'answer')::smallint) order by e.n)
      from jsonb_array_elements(k.questions) with ordinality e (question, n)))
  from quiz join public.quiz_questions k on k.quiz_id = quiz.id
$$;

revoke all on function app.quiz_score(jsonb, smallint[]), app.quiz_student(uuid), public.save_quiz(uuid, text, jsonb, uuid, uuid, boolean), public.quiz_paper(uuid),
  public.finish_quiz(uuid, uuid, integer, smallint[]), public.quiz_review(uuid), public.quiz_results(uuid) from public, anon;
grant execute on function public.save_quiz(uuid, text, jsonb, uuid, uuid, boolean), public.quiz_paper(uuid),
  public.finish_quiz(uuid, uuid, integer, smallint[]), public.quiz_review(uuid), public.quiz_results(uuid) to authenticated;
