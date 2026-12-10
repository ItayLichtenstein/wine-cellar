-- "Last active" on the admin page counts a person, not their AI (user, 10 Dec).
-- An AI connected through OAuth renews its token by itself every few hours,
-- and that refresh (an auth.sessions row with oauth_client_id) made a user
-- who had not opened the app for a week look "active today". Only the user's
-- own sign-ins and browser/app sessions count now. Same signature, so every
-- caller (admin_overview, admin_users, the alerts) gets the fix as is.
create or replace function public.user_last_active(p_user uuid)
returns timestamptz
language sql
stable
security definer
set search_path = ''
as $$
  select greatest(
    (select last_sign_in_at from auth.users where id = p_user),
    (select max(coalesce(refreshed_at, updated_at))
       from auth.sessions
      where user_id = p_user and oauth_client_id is null)
  );
$$;

revoke execute on function public.user_last_active(uuid) from public, anon, authenticated;
