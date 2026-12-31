-- Parent accounts for a whole section at once.

-- Everyone in a section with the parents who can already sign in, as one value because it can pass 1000 rows.
create function public.class_parents(target_section uuid) returns jsonb
language sql stable security definer set search_path = ''
as $$
  select coalesce(jsonb_agg(jsonb_build_object(
    'id', s.id, 'full_name', s.full_name, 'guardian_name', s.guardian_name, 'guardian_phone', s.guardian_phone,
    'accounts', (
      select coalesce(jsonb_agg(jsonb_build_object('id', p.id, 'full_name', p.full_name, 'email', u.email, 'signed_in', u.last_sign_in_at is not null,
        'children', (select jsonb_agg(o.full_name order by o.full_name) from public.student_parents ol join public.students o on o.id = ol.student_id where ol.parent_profile_id = p.id)
      ) order by p.full_name), '[]')
      from public.student_parents l join public.profiles p on p.id = l.parent_profile_id join auth.users u on u.id = p.id
      where l.student_id = s.id and p.role = 'parent'
    )
  ) order by s.roll_no nulls last, s.full_name, s.id), '[]')
  from public.students s
  where s.section_id = target_section and s.status = 'Active' and app.has_role('super_admin', 'accountant')
$$;

-- find_parent for many numbers.
create function public.find_parents(addresses text[]) returns table (id uuid, full_name text, email text)
language sql stable security definer set search_path = ''
as $$
  select p.id, p.full_name, u.email::text
  from auth.users u join public.profiles p on p.id = u.id
  where u.email = any (addresses) and p.role = 'parent' and app.has_role('super_admin', 'accountant')
$$;

-- The school's own web address, to print for parents. Quick addresses change, so they are left out.
create function public.lasting_address() returns text
language sql stable security definer set search_path = ''
as $$ select s.custom_domain from public.system_settings s where s.tunnel_mode = 'NAMED_TUNNEL' and app.has_role('super_admin', 'accountant') $$;

revoke execute on function public.class_parents(uuid), public.find_parents(text[]), public.lasting_address() from public, anon;
grant execute on function public.class_parents(uuid), public.find_parents(text[]), public.lasting_address() to authenticated;
