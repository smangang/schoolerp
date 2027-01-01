-- The HR role. On its own, because a new role can only be used after the transaction that adds it.
alter type public.app_role add value if not exists 'hr' after 'accountant';
