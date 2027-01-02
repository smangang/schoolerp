-- The notices sent over WhatsApp, a page at a time. Before, only the last 50 could be reached.
drop function public.notice_list();
-- The newest first, with how far they have come. Row-level security decides which ones, in the count too.
create function public.notice_page(skip integer, take integer) returns jsonb
language sql stable set search_path = ''
as $$
  select jsonb_build_object('total', (select count(*) from public.whatsapp_notices), 'notices', coalesce((select jsonb_agg(to_jsonb(t) order by t.created_at desc, t.id) from (
    select n.id, n.list_name, n.words, n.created_at, (select p.full_name from public.profiles p where p.id = n.created_by) as sender, c.*
    from (select * from public.whatsapp_notices order by created_at desc, id limit least(greatest(take, 1), 100) offset greatest(skip, 0)) n cross join lateral (
      select count(*) as people, count(*) filter (where q.status = 'Queued') as waiting, count(*) filter (where q.status = 'Sent') as sent, count(*) filter (where q.status = 'Failed') as failed, count(*) filter (where q.delivery = 'read') as read
      from public.outbound_queue q where q.notice_id = n.id
    ) c
  ) t), '[]'))
$$;
revoke execute on function public.notice_page(integer, integer) from public, anon, authenticated;
grant execute on function public.notice_page(integer, integer) to authenticated;
