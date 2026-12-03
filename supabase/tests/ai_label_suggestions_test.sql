-- =====================================================================
-- An AI with edit rights may suggest label photos (migration 59): add a
-- suggestion and delete its older one. Without the grant it may not.
-- Rolled back.
-- =====================================================================
begin;
create extension if not exists pgtap with schema extensions;
select plan(4);

create function pg_temp.request(p_claims jsonb, p_method text, p_path text) returns void language sql as $$
  select set_config('request.jwt.claims', p_claims::text, true),
         set_config('request.method', p_method, true),
         set_config('request.path', p_path, true);
$$;
create function pg_temp.login_as(p_user uuid) returns void language sql as $$
  select set_config('role', 'authenticated', true),
         set_config('request.jwt.claims', json_build_object('sub', p_user)::text, true);
$$;

insert into auth.users (id, email, raw_user_meta_data) values ('e5000000-0000-0000-0000-000000000001', 'labels-ai@example.com', '{"full_name":"ת"}');
select set_config('test.claims_ai', '{"sub":"e5000000-0000-0000-0000-000000000001","client_id":"gemini"}', true);

select pg_temp.request(current_setting('test.claims_ai')::jsonb, 'POST', '/label_suggestions');
select throws_ok($$ select limit_oauth_clients() $$, '42501', null, 'without a grant an AI cannot suggest a label photo');

select pg_temp.login_as('e5000000-0000-0000-0000-000000000001');
insert into ai_edit_grants (client_id) values ('gemini');
select pg_temp.request(current_setting('test.claims_ai')::jsonb, 'POST', '/label_suggestions');
select lives_ok($$ select limit_oauth_clients() $$, 'with the grant it may suggest one');
select pg_temp.request(current_setting('test.claims_ai')::jsonb, 'DELETE', '/label_suggestions');
select lives_ok($$ select limit_oauth_clients() $$, 'and delete its older suggestion');
select pg_temp.request(current_setting('test.claims_ai')::jsonb, 'PATCH', '/label_suggestions');
select throws_ok($$ select limit_oauth_clients() $$, '42501', null, 'but not approve or reject one (only the user does)');

select * from finish();
rollback;
