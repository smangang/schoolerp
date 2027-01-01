-- The school's colours: a scheme that the portal knows by name, or up to five colours of its own.
alter table public.system_settings
  add column color_scheme text not null default 'cobalt' check (color_scheme ~ '^[a-z]{1,20}$'),
  -- Main, menu bar, page, text, highlight. Null where the portal works the colour out from the main one.
  -- Kept while a ready-made scheme is in use. They end up in a stylesheet, so nothing but plain hex codes gets in.
  add column custom_colors text[] check (array_to_string(custom_colors, ',', '-') ~ '^#[0-9a-f]{6}(,(#[0-9a-f]{6}|-)){4}$'),
  add constraint custom_needs_colors check (color_scheme <> 'custom' or custom_colors is not null);
grant select (color_scheme, custom_colors), update (color_scheme, custom_colors) on public.system_settings to authenticated;

-- Every visitor sees them, before signing in too.
create function public.school_colors()
returns table (color_scheme text, custom_colors text[])
language sql stable security definer set search_path = ''
as $$ select s.color_scheme, s.custom_colors from public.system_settings s $$;
revoke execute on function public.school_colors() from public;
grant execute on function public.school_colors() to anon, authenticated;
