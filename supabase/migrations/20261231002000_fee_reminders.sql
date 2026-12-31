-- WhatsApp reminders about overdue fees. The office chooses who gets one. They go through the same
-- queue as the messages about absence.

alter table public.system_settings
  add column whatsapp_fee_template_status text check (length(whatsapp_fee_template_status) <= 40);
grant select (whatsapp_fee_template_status), update (whatsapp_fee_template_status) on public.system_settings to authenticated;

alter table public.outbound_queue
  add column kind text not null default 'absence' check (kind in ('absence', 'fees')),
  drop constraint outbound_queue_absence_once,
  add constraint outbound_queue_once unique (student_id, day, kind);

-- What a student owes past its due date.
create function app.overdue(target_student uuid) returns table (amount numeric, since date)
language sql stable security definer set search_path = ''
as $$
  select sum(i.balance), min(i.due_date) from public.fee_invoices i
  where i.student_id = target_student and i.balance > 0 and i.due_date < app.school_today() having sum(i.balance) > 0
$$;

-- The number on the student's record comes first, then those of the parents' accounts.
create function app.message_phones(target_student uuid) returns text[]
language sql stable security definer set search_path = ''
as $$
  select array_remove(array[s.guardian_phone] || array(
    select p.phone from public.student_parents sp join public.profiles p on p.id = sp.parent_profile_id
    where sp.student_id = s.id and p.is_active order by sp.is_primary_contact desc, p.created_at
  ), null) from public.students s where s.id = target_student
$$;

-- Everyone at the school with overdue fees, as one value because it can pass 1000 rows.
create function public.fee_reminder_list() returns jsonb
language plpgsql stable security definer set search_path = ''
as $$
begin
  perform app.require_office();
  return (
    select jsonb_build_object(
      'ready', coalesce(x.whatsapp_token is not null and x.whatsapp_fee_template_status = 'APPROVED', false),
      'online', x.online_access_enabled,
      'students', coalesce((
        select jsonb_agg(jsonb_build_object(
          'id', s.id, 'full_name', s.full_name, 'class_id', s.class_id, 'class', c.name, 'class_name', concat_ws(' ', c.name, sec.section_name),
          'amount', o.amount, 'since', o.since, 'phones', app.message_phones(s.id), 'off', s.whatsapp_off, 'last', l.last
        ) order by c.sort_order, c.name, sec.section_name, s.full_name, s.id)
        from public.students s
        join public.classes c on c.id = s.class_id
        left join public.sections sec on sec.id = s.section_id
        cross join lateral app.overdue(s.id) o
        left join lateral (
          select jsonb_build_object('day', q.day, 'status', q.status, 'delivery', q.delivery, 'error', q.error, 'recent', q.status <> 'Failed' and q.day > app.school_today() - 7) as last
          from public.outbound_queue q where q.student_id = s.id and q.kind = 'fees' order by q.day desc limit 1
        ) l on true
        where s.status = 'Active'
      ), '[]')
    ) from public.system_settings x
  );
end $$;

-- Returns how many are on their way. Nobody is reminded twice within 7 days.
create function public.queue_fee_reminders(chosen uuid[]) returns integer
language plpgsql security definer set search_path = ''
as $$
declare queued integer;
begin
  perform app.require_office();
  if not exists (select 1 from public.system_settings x where x.whatsapp_token is not null and x.whatsapp_fee_template_status = 'APPROVED') then
    raise exception 'The reminders are not set up' using errcode = 'P0002';
  end if;
  insert into public.outbound_queue as q (channel, recipient, student_id, day, kind)
    select 'WhatsApp', '', s.id, app.school_today(), 'fees' from public.students s cross join lateral app.overdue(s.id) o
    where s.id = any(chosen) and s.status = 'Active' and not s.whatsapp_off and not exists (
      select 1 from public.outbound_queue p where p.student_id = s.id and p.kind = 'fees' and p.status <> 'Failed' and p.day > app.school_today() - 7
    )
  -- One that failed today can be tried again, such as after correcting the number.
  on conflict (student_id, day, kind) do update set status = 'Queued', error = null, claimed_at = null, next_try_at = now(), message_id = null
    where q.status = 'Failed';
  get diagnostics queued = row_count;
  return queued;
end $$;

-- As before, now with reminders. These wait up to 3 days, so that those asked for in the evening go out in the morning.
drop function public.claim_whatsapp();
create function public.claim_whatsapp() returns table (id uuid, kind text, student text, class_name text, day date, amount numeric, since date, phones text[])
language plpgsql security definer set search_path = ''
as $$
declare absences_since timestamptz;
begin
  update public.outbound_queue q set status = 'Failed', error = coalesce(q.error, 'The portal was not online in time')
    where q.status = 'Queued' and q.day < app.school_today() - case q.kind when 'fees' then 3 else 0 end;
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
        where n.status = 'Queued' and n.channel = 'WhatsApp' and n.next_try_at <= now() and (n.kind = 'fees' or absences_since is not null)
          -- A claim this old means that the portal stopped while sending.
          and (n.claimed_at is null or n.claimed_at < now() - interval '5 minutes')
        -- A missing child is more urgent than a fee.
        order by n.kind, n.next_try_at, n.created_at limit 20 for update skip locked
      ) returning q.id, q.kind, q.student_id, q.day
    )
    select t.id, t.kind, s.full_name, concat_ws(' ', c.name, sec.section_name), t.day, o.amount, o.since, app.message_phones(s.id)
    from taken t join public.students s on s.id = t.student_id join public.classes c on c.id = s.class_id left join public.sections sec on sec.id = s.section_id
      left join lateral app.overdue(s.id) o on t.kind = 'fees';
end $$;

revoke execute on function app.overdue(uuid), app.message_phones(uuid) from public, anon, authenticated;
revoke execute on function public.claim_whatsapp(), public.fee_reminder_list(), public.queue_fee_reminders(uuid[]) from public, anon, authenticated;
grant execute on function public.claim_whatsapp() to service_role;
grant execute on function public.fee_reminder_list(), public.queue_fee_reminders(uuid[]) to authenticated;
