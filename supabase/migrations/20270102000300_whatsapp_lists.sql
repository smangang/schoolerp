-- Lists of people for WhatsApp notices. They are worked out from the students and the staff records each
-- time, so nobody has to keep them up to date. Notices go through the same queue as the other messages.

alter table public.system_settings
  add column whatsapp_notice_template_status text check (length(whatsapp_notice_template_status) <= 40);
grant select (whatsapp_notice_template_status), update (whatsapp_notice_template_status) on public.system_settings to authenticated;

-- For staff who do not want these messages.
alter table public.employees add column whatsapp_off boolean not null default false;

create table public.whatsapp_notices (
  id uuid primary key,
  -- What the list was called on that day. The people are in the queue.
  list_name text not null check (length(list_name) between 1 and 200),
  -- Whether staff are among them. The accountant does not see those.
  has_staff boolean not null,
  words text not null check (length(words) between 1 and 600),
  created_by uuid references public.profiles (id) on delete set null,
  created_at timestamptz not null default now()
);
create index whatsapp_notices_created_at_idx on public.whatsapp_notices (created_at desc);
create index whatsapp_notices_created_by_idx on public.whatsapp_notices (created_by);
alter table public.whatsapp_notices enable row level security;
revoke all on public.whatsapp_notices from anon, authenticated;
grant select on public.whatsapp_notices to authenticated;
create policy "office reads notices" on public.whatsapp_notices for select to authenticated
  using ((select app.has_role('super_admin')) or ((select app.has_role('accountant')) and not has_staff));

alter table public.outbound_queue
  add column notice_id uuid references public.whatsapp_notices (id) on delete cascade,
  drop constraint outbound_queue_kind_check,
  add constraint outbound_queue_kind_check check (kind in ('absence', 'fees', 'notice')),
  add constraint outbound_queue_notice_check check ((kind = 'notice') = (notice_id is not null)),
  -- A parent of three children gets a notice once.
  add constraint outbound_queue_notice_once unique (notice_id, recipient);
drop policy "office reads queue" on public.outbound_queue;
create policy "office reads queue" on public.outbound_queue for select to authenticated
  using ((select app.has_role('super_admin')) or ((select app.has_role('accountant'))
    and (notice_id is null or exists (select 1 from public.whatsapp_notices n where n.id = notice_id))));

-- The first whole mobile number with the country's code, as whatsAppNumber() in the portal reads it. Ten digits mean India.
create function app.whatsapp_number(phones text[]) returns text
language sql immutable set search_path = ''
as $$
  select case when length(d) = 10 then '91' || d else d end from (
    select n, regexp_replace(regexp_replace(regexp_replace(regexp_replace(p, '\D', '', 'g'), '^00', ''), '^0(?=\d{10}$)', ''), '^91(?=\d{10}$)', '') as d
    from unnest(phones) with ordinality x(p, n) where trim(p) ~ '^[0-9+() .-]+$'
  ) y where d ~ '^\d{10,15}$' order by n limit 1
$$;

-- Everyone who can be on a list, and why someone gets nothing: none (no number), off (wants no messages) or demo.
create function app.whatsapp_people() returns table (kind text, class_id uuid, class_name text, place bigint, name text, detail text, number text, blocked text)
language sql stable security definer set search_path = ''
as $$
  with everyone as (
    select 'student' as kind, s.class_id, c.name as class_name, row_number() over (order by c.sort_order, c.name, sec.section_name, s.roll_no, s.full_name, s.id) as place,
      s.full_name as name, concat_ws(' ', c.name, sec.section_name) as detail, app.whatsapp_number(app.message_phones(s.id)) as number, s.whatsapp_off as off, app.is_demo('students', s.id::text) as demo
    from public.students s join public.classes c on c.id = s.class_id left join public.sections sec on sec.id = s.section_id
    where s.status = 'Active'
    union all
    select case e.kind when 'Teaching' then 'teaching' else 'nonteaching' end, null, null, 1000000 + row_number() over (order by e.full_name, e.id),
      e.full_name, e.job_title, app.whatsapp_number(array_remove(array[e.phone, p.phone], null)), e.whatsapp_off, app.is_demo('employees', e.id::text) or app.is_demo('profiles', e.profile_id::text)
    from public.employees e left join public.profiles p on p.id = e.profile_id
    where e.joined_on <= app.school_today() and (e.left_on is null or e.left_on >= app.school_today())
    union all
    -- Staff who can sign in and have no staff record yet.
    select case p.role when 'teacher' then 'teaching' else 'nonteaching' end, null, null, 2000000 + row_number() over (order by p.full_name, p.id),
      p.full_name, case p.role when 'teacher' then 'Teacher' when 'accountant' then 'Accountant' when 'hr' then 'HR' else 'Super admin' end,
      app.whatsapp_number(array_remove(array[p.phone], null)), false, app.is_demo('profiles', p.id::text)
    from public.profiles p where p.is_active and p.role in ('super_admin', 'accountant', 'hr', 'teacher') and not exists (select 1 from public.employees e where e.profile_id = p.id)
  )
  -- Someone who said no once gets nothing at that number, whatever else it is noted for.
  select e.kind, e.class_id, e.class_name, e.place, e.name, e.detail, e.number,
    case when e.demo then 'demo' when e.number is null then 'none' when e.off or exists (select 1 from everyone o where o.off and not o.demo and o.number = e.number) then 'off' end
  from everyone e
$$;

-- A list is everyone, families, staff, teaching, nonteaching or the id of a class.
create function app.on_whatsapp_list(list text, kind text, class_id uuid) returns boolean
language sql immutable set search_path = ''
as $$
  select case list when 'everyone' then true when 'families' then kind = 'student' when 'staff' then kind <> 'student' when 'teaching' then kind = 'teaching'
    when 'nonteaching' then kind = 'nonteaching' else kind = 'student' and class_id::text = list end
$$;

create function app.whatsapp_list_name(list text) returns text
language sql stable security definer set search_path = ''
as $$
  select case list when 'everyone' then 'Everyone' when 'families' then 'All students and parents' when 'staff' then 'All staff' when 'teaching' then 'Teaching staff'
    when 'nonteaching' then 'Non-teaching staff' else (select c.name from public.classes c where c.id::text = list) end
$$;

-- The accountant writes to families only.
create function app.require_list(list text) returns void
language plpgsql stable set search_path = ''
as $$
begin
  perform app.require_office();
  if list in ('everyone', 'staff', 'teaching', 'nonteaching') and not app.has_role('super_admin') then
    raise exception 'Only the super admin writes to staff' using errcode = '42501';
  end if;
  if app.whatsapp_list_name(list) is null then raise exception 'No such list' using errcode = 'P0002'; end if;
end $$;

create function app.notices_ready() returns boolean
language sql stable security definer set search_path = ''
as $$ select exists (select 1 from public.system_settings x where x.whatsapp_token is not null and x.whatsapp_notice_template_status = 'APPROVED') $$;

-- Every list this person may use: people on it, and different numbers that get a message.
create function public.whatsapp_lists() returns jsonb
language plpgsql stable security definer set search_path = ''
as $$
begin
  perform app.require_office();
  return (
    with people as materialized (select * from app.whatsapp_people()),
    lists as (
      select x.list, x.n::bigint as n from unnest(array['everyone', 'families', 'staff', 'teaching', 'nonteaching']) with ordinality x(list, n) where x.list = 'families' or app.has_role('super_admin')
      union all select c.id::text, 100 + row_number() over (order by c.sort_order, c.name) from public.classes c
    )
    select jsonb_build_object(
      'ready', app.notices_ready(), 'online', (select x.online_access_enabled from public.system_settings x),
      'lists', (select jsonb_agg(jsonb_build_object('key', l.list, 'name', app.whatsapp_list_name(l.list), 'people', t.people, 'numbers', t.numbers) order by l.n)
        from lists l cross join lateral (select count(*) as people, count(distinct p.number) filter (where p.blocked is null) as numbers from people p where app.on_whatsapp_list(l.list, p.kind, p.class_id)) t))
  );
end $$;

-- One value, because a list can pass 1000 people.
create function public.whatsapp_list(list text) returns jsonb
language plpgsql stable security definer set search_path = ''
as $$
begin
  perform app.require_list(list);
  return jsonb_build_object(
    'ready', app.notices_ready(), 'online', (select x.online_access_enabled from public.system_settings x), 'name', app.whatsapp_list_name(list),
    'people', coalesce((select jsonb_agg(jsonb_build_object('kind', p.kind, 'class', p.class_name, 'name', p.name, 'detail', p.detail, 'number', p.number, 'blocked', p.blocked) order by p.place)
      from app.whatsapp_people() p where app.on_whatsapp_list(list, p.kind, p.class_id)), '[]'));
end $$;

-- Returns how many messages are on their way. new_id is made by the browser, so a second send does nothing more.
create function public.send_notice(new_id uuid, list text, notice text) returns integer
language plpgsql security definer set search_path = ''
as $$
declare
  queued integer;
  plain text := trim(regexp_replace(notice, '\s+', ' ', 'g'));
begin
  perform app.require_list(list);
  if not app.notices_ready() then raise exception 'Notices are not set up' using errcode = 'WA001'; end if;
  insert into public.whatsapp_notices (id, list_name, has_staff, words, created_by)
    values (new_id, app.whatsapp_list_name(list), list in ('everyone', 'staff', 'teaching', 'nonteaching'), plain, auth.uid()) on conflict do nothing;
  if not found then
    if not exists (select 1 from public.whatsapp_notices n where n.id = new_id and n.created_by = auth.uid()) then raise exception 'Not your notice' using errcode = '42501'; end if;
    return (select count(*) from public.outbound_queue q where q.notice_id = new_id);
  end if;
  insert into public.outbound_queue (channel, recipient, payload_json, day, kind, notice_id)
    select 'WhatsApp', p.number, jsonb_build_object('names', string_agg(concat_ws(', ', p.name, p.detail), '; ' order by p.place)), app.school_today(), 'notice', new_id
    from app.whatsapp_people() p where p.blocked is null and app.on_whatsapp_list(list, p.kind, p.class_id) group by p.number;
  get diagnostics queued = row_count;
  if queued = 0 then raise exception 'Nobody on this list can be written to' using errcode = 'WA002'; end if;
  return queued;
end $$;

-- Takes back what has not gone out yet, such as after a mistake in the words. Returns how many.
create function public.stop_notice(notice uuid) returns integer
language plpgsql security definer set search_path = ''
as $$
declare stopped integer;
begin
  perform app.require_office();
  if not exists (select 1 from public.whatsapp_notices n where n.id = notice and (not n.has_staff or app.has_role('super_admin'))) then raise exception 'No such notice' using errcode = 'P0002'; end if;
  update public.outbound_queue q set status = 'Failed', error = 'Stopped before it went out' where q.notice_id = notice and q.status = 'Queued' and q.claimed_at is null;
  get diagnostics stopped = row_count;
  return stopped;
end $$;

-- The last notices with how far they have come. Row-level security decides which ones.
create function public.notice_list() returns jsonb
language sql stable set search_path = ''
as $$
  select coalesce(jsonb_agg(to_jsonb(t) order by t.created_at desc), '[]') from (
    select n.id, n.list_name, n.words, n.created_at, (select p.full_name from public.profiles p where p.id = n.created_by) as sender, c.*
    from (select * from public.whatsapp_notices order by created_at desc limit 50) n cross join lateral (
      select count(*) as people, count(*) filter (where q.status = 'Queued') as waiting, count(*) filter (where q.status = 'Sent') as sent, count(*) filter (where q.status = 'Failed') as failed, count(*) filter (where q.delivery = 'read') as read
      from public.outbound_queue q where q.notice_id = n.id
    ) c
  ) t
$$;

create function public.notice_detail(notice uuid) returns jsonb
language sql stable set search_path = ''
as $$
  select to_jsonb(n) || jsonb_build_object('sender', (select p.full_name from public.profiles p where p.id = n.created_by),
    'messages', coalesce((select jsonb_agg(jsonb_build_object('names', q.payload_json ->> 'names', 'number', q.recipient, 'status', q.status, 'delivery', q.delivery, 'error', q.error) order by q.status <> 'Failed', q.payload_json ->> 'names', q.id)
      from public.outbound_queue q where q.notice_id = n.id), '[]'))
  from public.whatsapp_notices n where n.id = notice
$$;

-- As before, now with notices. They come last, and wait up to 3 days like the fee reminders.
drop function public.claim_whatsapp();
create function public.claim_whatsapp() returns table (id uuid, kind text, student text, class_name text, day date, amount numeric, since date, phones text[], words text)
language plpgsql security definer set search_path = ''
as $$
declare absences_since timestamptz;
begin
  update public.outbound_queue q set status = 'Failed', error = coalesce(q.error, 'The portal was not online in time')
    where q.status = 'Queued' and q.day < app.school_today() - case q.kind when 'absence' then 0 else 3 end;
  if not app.is_message_time() or not exists (select 1 from public.system_settings s where s.online_access_enabled and s.whatsapp_token is not null) then return; end if;
  select s.whatsapp_since into absences_since from public.system_settings s where s.whatsapp_enabled;

  -- Corrected, paid or no longer wanted before it went out.
  delete from public.outbound_queue q using public.students s
    where s.id = q.student_id and q.status = 'Queued' and (q.claimed_at is null or q.claimed_at < now() - interval '5 minutes') and (s.whatsapp_off
      or q.kind = 'absence' and not exists (select 1 from public.attendance a where a.student_id = q.student_id and a.date = q.day and a.status = 'Absent')
      or q.kind = 'fees' and not exists (select 1 from app.overdue(q.student_id)));
  insert into public.outbound_queue (channel, recipient, student_id, day)
    select 'WhatsApp', '', a.student_id, a.date from public.attendance a join public.students s on s.id = a.student_id
    where a.date = app.school_today() and a.status = 'Absent' and a.marked_at >= absences_since and a.marked_at < now() - interval '10 minutes'
      and s.status = 'Active' and not s.whatsapp_off
    on conflict do nothing;

  return query
    with taken as (
      update public.outbound_queue q set claimed_at = now() where q.id in (
        select n.id from public.outbound_queue n
        where n.status = 'Queued' and n.channel = 'WhatsApp' and n.next_try_at <= now() and (n.kind <> 'absence' or absences_since is not null)
          -- A claim this old means that the portal stopped while sending.
          and (n.claimed_at is null or n.claimed_at < now() - interval '5 minutes')
        -- A missing child is more urgent than a fee, and a notice to the whole school holds up neither.
        order by n.kind, n.next_try_at, n.created_at limit 20 for update skip locked
      ) returning q.id, q.kind, q.student_id, q.day, q.recipient, q.notice_id
    )
    select t.id, t.kind, s.full_name, concat_ws(' ', c.name, sec.section_name), t.day, o.amount, o.since,
      case when t.kind = 'notice' then array['+' || t.recipient] else app.message_phones(s.id) end, w.words
    from taken t left join public.students s on s.id = t.student_id left join public.classes c on c.id = s.class_id left join public.sections sec on sec.id = s.section_id
      left join public.whatsapp_notices w on w.id = t.notice_id left join lateral app.overdue(s.id) o on t.kind = 'fees';
end $$;

revoke execute on function app.whatsapp_number(text[]), app.whatsapp_people(), app.on_whatsapp_list(text, text, uuid), app.whatsapp_list_name(text), app.require_list(text), app.notices_ready() from public, anon, authenticated;
revoke execute on function public.claim_whatsapp(), public.whatsapp_lists(), public.whatsapp_list(text), public.send_notice(uuid, text, text), public.stop_notice(uuid), public.notice_list(), public.notice_detail(uuid) from public, anon, authenticated;
grant execute on function public.claim_whatsapp() to service_role;
grant execute on function public.whatsapp_lists(), public.whatsapp_list(text), public.send_notice(uuid, text, text), public.stop_notice(uuid), public.notice_list(), public.notice_detail(uuid) to authenticated;
