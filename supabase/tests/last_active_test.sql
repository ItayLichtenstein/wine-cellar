-- "Last active" ignores the token refreshes of a connected AI (migration 69).
begin;
select plan(2);

insert into auth.users (id, email, last_sign_in_at)
values ('c0000000-0000-0000-0000-000000000069', 'last-active@test.local', now() - interval '7 days');

-- The AI's OAuth session, refreshed a minute ago.
insert into auth.oauth_clients (id, client_name, registration_type, redirect_uris, grant_types, client_type, token_endpoint_auth_method)
values ('c0000000-0000-0000-0000-0000000000a1', 'Test AI', 'dynamic', 'https://ai.test/cb', 'authorization_code,refresh_token', 'public', 'none');
insert into auth.sessions (id, user_id, oauth_client_id, refreshed_at)
values (gen_random_uuid(), 'c0000000-0000-0000-0000-000000000069', 'c0000000-0000-0000-0000-0000000000a1', now() - interval '1 minute');

select ok(
  public.user_last_active('c0000000-0000-0000-0000-000000000069') < now() - interval '6 days',
  'an AI refreshing its token does not make the user active'
);

-- The user's own browser session counts.
insert into auth.sessions (id, user_id, refreshed_at)
values (gen_random_uuid(), 'c0000000-0000-0000-0000-000000000069', now() - interval '1 hour');

select ok(
  public.user_last_active('c0000000-0000-0000-0000-000000000069') > now() - interval '2 hours',
  'the user''s own session counts'
);

select * from finish();
rollback;
