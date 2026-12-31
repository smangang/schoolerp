-- WhatsApp messages to parents of absent students, through Meta's Cloud API. The portal's service sends
-- them from outbound_queue, one for each student and day.

alter table public.system_settings
  add column whatsapp_enabled boolean not null default false,
  -- Absences marked before this moment are not messaged.
  add column whatsapp_since timestamptz,
  add column whatsapp_phone_id text check (whatsapp_phone_id ~ '^[0-9]{5,25}$'),
  add column whatsapp_account_id text check (whatsapp_account_id ~ '^[0-9]{5,25}$'),
  -- Encrypted by the portal, like the tunnel token. The checks refuse plain values.
  add column whatsapp_token text check (whatsapp_token like 'v1:%'),
  add column whatsapp_app_secret text check (whatsapp_app_secret like 'v1:%'),
  add column has_whatsapp_app_secret boolean not null generated always as (whatsapp_app_secret is not null) stored,
  -- The number and name parents see.
  add column whatsapp_number text check (length(whatsapp_number) <= 200),
  -- Meta's answer about the wording, such as PENDING or APPROVED.
  add column whatsapp_template_status text check (length(whatsapp_template_status) <= 40),
  -- Why no message goes out at all. Empty again after the next one that does.
  add column whatsapp_error text check (length(whatsapp_error) <= 500),
  add constraint whatsapp_is_complete check (
    not whatsapp_enabled or (whatsapp_since is not null and whatsapp_phone_id is not null and whatsapp_token is not null and whatsapp_template_status is not distinct from 'APPROVED')
  );
grant select (whatsapp_enabled, whatsapp_phone_id, whatsapp_account_id, has_whatsapp_app_secret, whatsapp_number, whatsapp_template_status, whatsapp_error)
  on public.system_settings to authenticated;
grant update (whatsapp_enabled, whatsapp_since, whatsapp_phone_id, whatsapp_account_id, whatsapp_token, whatsapp_app_secret, whatsapp_number, whatsapp_template_status, whatsapp_error)
  on public.system_settings to authenticated;

-- For parents who do not want these messages.
alter table public.students add column whatsapp_off boolean not null default false;

alter table public.outbound_queue
  add column student_id uuid references public.students (id) on delete cascade,
  add column day date,
  -- Set while the service is sending, so nobody else takes the same message.
  add column claimed_at timestamptz,
  add column next_try_at timestamptz not null default now(),
  add column sent_at timestamptz,
  -- WhatsApp's name for the message, and what it reports about it later.
  add column message_id text unique,
  add column delivery text check (delivery in ('delivered', 'read')),
  add column error text check (length(error) <= 500),
  add constraint outbound_queue_absence_once unique (student_id, day);
create index outbound_queue_day_idx on public.outbound_queue (day);
drop policy "super admin reads queue" on public.outbound_queue;
create policy "office reads queue" on public.outbound_queue for select to authenticated
  using ((select app.has_role('super_admin', 'accountant')));

-- Nobody wants the phone to ring at night.
create function app.is_message_time() returns boolean
language sql stable set search_path = ''
as $$ select (now() at time zone 'Asia/Kolkata')::time between '07:00' and '20:00' $$;

-- Queues today's absences and hands out the next messages to send. An absence counts 10 minutes after it
-- was marked, so a slip of the finger can be corrected before a parent is alarmed.
create function public.claim_whatsapp() returns table (id uuid, student text, class_name text, day date, phones text[])
language plpgsql security definer set search_path = ''
as $$
declare since timestamptz;
begin
  update public.outbound_queue q set status = 'Failed', error = coalesce(q.error, 'The portal was not online that day')
    where q.status = 'Queued' and q.day < app.school_today();
  select s.whatsapp_since into since from public.system_settings s where s.whatsapp_enabled and s.online_access_enabled;
  if since is null or not app.is_message_time() then return; end if;

  -- Corrected, or no longer wanted, before it went out.
  delete from public.outbound_queue q where q.status = 'Queued' and q.claimed_at is null and q.day = app.school_today() and not exists (
    select 1 from public.attendance a join public.students s on s.id = a.student_id
    where a.student_id = q.student_id and a.date = q.day and a.status = 'Absent' and not s.whatsapp_off
  );
  insert into public.outbound_queue (channel, recipient, student_id, day)
    select 'WhatsApp', '', a.student_id, a.date from public.attendance a join public.students s on s.id = a.student_id
    where a.date = app.school_today() and a.status = 'Absent' and a.marked_at >= since and a.marked_at < now() - interval '10 minutes'
      and s.status = 'Active' and not s.whatsapp_off
    on conflict do nothing;

  return query
    with taken as (
      update public.outbound_queue q set claimed_at = now() where q.id in (
        select n.id from public.outbound_queue n
        where n.status = 'Queued' and n.channel = 'WhatsApp' and n.day = app.school_today() and n.next_try_at <= now()
          -- A claim this old means that the portal stopped while sending.
          and (n.claimed_at is null or n.claimed_at < now() - interval '5 minutes')
        order by n.next_try_at, n.created_at limit 20 for update skip locked
      ) returning q.id, q.student_id, q.day
    )
    select t.id, s.full_name, concat_ws(' ', c.name, sec.section_name), t.day,
      -- The number on the student's record comes first, then those of the parents' accounts.
      array_remove(array[s.guardian_phone] || array(
        select p.phone from public.student_parents sp join public.profiles p on p.id = sp.parent_profile_id
        where sp.student_id = s.id and p.is_active order by sp.is_primary_contact desc, p.created_at
      ), null)
    from taken t join public.students s on s.id = t.student_id join public.classes c on c.id = s.class_id left join public.sections sec on sec.id = s.section_id;
end $$;

-- What WhatsApp reports later: [{"id": "wamid…", "status": "delivered", "error": null}, ...], in any order and more than once.
create function public.note_whatsapp(reports jsonb) returns void
language sql security definer set search_path = ''
as $$
  update public.outbound_queue q set
    delivery = case when r.read then 'read' when r.delivered then 'delivered' else q.delivery end,
    status = case when r.failed and not r.read and not r.delivered and q.delivery is null then 'Failed' else q.status end,
    error = case when r.failed and not r.read and not r.delivered and q.delivery is null then left(coalesce(r.error, 'WhatsApp could not deliver it'), 500) else q.error end
  from (
    select x.id, bool_or(x.status = 'read') as read, bool_or(x.status = 'delivered') as delivered, bool_or(x.status = 'failed') as failed, max(x.error) as error
    from jsonb_to_recordset(reports) as x(id text, status text, error text) group by x.id
  ) r where q.message_id = r.id and q.delivery is distinct from 'read'
$$;

revoke execute on function app.is_message_time() from public, anon, authenticated;
revoke execute on function public.claim_whatsapp(), public.note_whatsapp(jsonb) from public, anon, authenticated;
grant execute on function public.claim_whatsapp(), public.note_whatsapp(jsonb) to service_role;
