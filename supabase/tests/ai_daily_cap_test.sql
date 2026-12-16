-- =====================================================================
-- AI usage per cellar per day, and the cap of 5,000 changes (migration 66).
-- =====================================================================
begin;
create extension if not exists pgtap with schema extensions;
select plan(10);
delete from public.ai_usage; -- a used local database; rolled back at the end

create function pg_temp.login_as(p_user uuid) returns void language sql as $$
  select set_config('role', 'authenticated', true),
         set_config('request.jwt.claims', json_build_object('sub', p_user)::text, true);
$$;
insert into auth.users (id, email) values ('d0000000-0000-0000-0000-000000000001', 'cap@example.com');
select pg_temp.login_as('d0000000-0000-0000-0000-000000000001');
create temp table c as select my_cellar_id() as id;
grant select on c to authenticated;

select ok((select relrowsecurity from pg_class where oid = 'public.ai_usage'::regclass), 'ai_usage has RLS');
select is((select count(*)::int from pg_policies where tablename = 'ai_usage'), 0, 'no policies: invisible to the API');

select count_ai_call();
select count_ai_call();
insert into drafts (cellar_id, kind, payload, source) values ((select id from c), 'move', '{}', 'mcp');
insert into drafts (cellar_id, kind, payload, source) values ((select id from c), 'move', '{}', 'paste');
select is((select count(*)::int from ai_usage), 0, 'a user cannot read the counts');
select set_config('role', 'postgres', true);
select is((select calls from ai_usage), 2, 'tool calls are counted');
select is((select changes from ai_usage), 1, 'an AI change is counted, a change on the site is not');

-- Through the API an AI client passes limit_oauth_clients first: it must let
-- the count in, also without edit mode, and still refuse the rest.
select pg_temp.login_as('d0000000-0000-0000-0000-000000000001');
select set_config('request.jwt.claims', '{"sub":"d0000000-0000-0000-0000-000000000001","client_id":"some-ai"}', true),
       set_config('request.method', 'POST', true), set_config('request.path', '/rpc/count_ai_call', true);
select lives_ok($$ select limit_oauth_clients() $$, 'an AI client may count its call');
select set_config('request.path', '/rpc/admin_ai_usage_today', true);
select throws_ok($$ select limit_oauth_clients() $$, '42501', null, 'an AI client still cannot call a function that is not listed');
select set_config('role', 'postgres', true);

-- A busy day: 4,999 so far.
update ai_usage set changes = 4999;
select pg_temp.login_as('d0000000-0000-0000-0000-000000000001');
select lives_ok($$ insert into drafts (cellar_id, kind, payload, source) values ((select id from c), 'move', '{}', 'mcp') $$,
  'the 5,000th AI change of the day goes in');
select throws_ok($$ insert into drafts (cellar_id, kind, payload, source) values ((select id from c), 'move', '{}', 'mcp') $$,
  '23514', 'daily AI limit reached', 'the 5,001st is refused');
select set_config('role', 'postgres', true);
select is((select ai_changes from public.user_activity_24h() where user_id = 'd0000000-0000-0000-0000-000000000001'), 5000,
  'the alert reads today''s count, which a refused change does not raise');

select * from finish();
rollback;
