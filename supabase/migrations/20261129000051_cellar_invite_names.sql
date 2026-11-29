-- The partner invite page names the cellar ("המרתף של X מזמין אתכם…"),
-- like the friend invite page does. Returns the members' display names for a
-- valid invite (not used, not expired), and null for any other token, so it
-- tells nothing about which tokens exist. Signed-in users only.

create function public.cellar_invite_names(p_token text)
returns text[]
language sql
stable
security definer
set search_path = ''
as $$
  select public.peek_cellar_names(i.cellar_id)
    from public.cellar_invites i
   where i.token_hash = public.hash_token(coalesce(p_token, ''))
     and i.used_at is null and i.expires_at > now()
     and auth.uid() is not null;
$$;

revoke execute on function public.cellar_invite_names(text) from public, anon;
grant execute on function public.cellar_invite_names(text) to authenticated;
