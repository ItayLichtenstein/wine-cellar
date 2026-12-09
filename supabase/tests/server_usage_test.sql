-- =====================================================================
-- Server time per route (migration 68): invisible to the API, only the
-- job writes, overlapping windows replace a minute instead of adding to
-- it, old rows go, and only an admin reads the totals.
-- =====================================================================
begin;
create extension if not exists pgtap with schema extensions;
select plan(13);

create function pg_temp.login_as(p_user uuid) returns void language sql as $$
  select set_config('role', 'authenticated', true),
         set_config('request.jwt.claims', json_build_object('sub', p_user)::text, true);
$$;
insert into auth.users (id, email, raw_user_meta_data) values
  ('d0000000-0000-0000-0000-000000000001', 'boss@example.com', '{"full_name":"בוס"}'),
  ('d0000000-0000-0000-0000-000000000002', 'user@example.com', '{"full_name":"רגיל"}');
insert into app_admins (user_id) values ('d0000000-0000-0000-0000-000000000001');
delete from server_usage; -- start empty (rolled back at the end)

select ok((select relrowsecurity from pg_class where oid = 'public.server_usage'::regclass), 'server_usage has RLS');
select is((select count(*)::int from pg_policies where tablename = 'server_usage'), 0, 'no policies: invisible to the API');

-- The shape `vercel metrics --json` returns; the empty minute is skipped.
select is(record_server_usage(jsonb_build_object('data', jsonb_build_array(
  jsonb_build_object('timestamp', date_trunc('minute', now()) - interval '2 minutes', 'route', '/api/mcp', 'invocations', 3, 'cpu_ms', 600, 'duration_ms', 2000),
  jsonb_build_object('timestamp', date_trunc('minute', now()) - interval '1 minute', 'route', '/api/mcp', 'invocations', 1, 'cpu_ms', 100, 'duration_ms', 300),
  jsonb_build_object('timestamp', date_trunc('minute', now()) - interval '1 minute', 'route', '/', 'invocations', 0, 'cpu_ms', 0, 'duration_ms', 0),
  jsonb_build_object('timestamp', date_trunc('minute', now()) - interval '1 minute', 'route', null, 'invocations', 1, 'cpu_ms', 12.6, 'duration_ms', 40)
))), 3, 'three busy minutes saved, the empty one skipped');
select is((select route from server_usage where cpu_ms = 13), '(none)', 'a missing route gets a name, a fraction is rounded');

-- The next run sees the last minute again, now complete: replaced, not added.
select record_server_usage(jsonb_build_object('data', jsonb_build_array(
  jsonb_build_object('timestamp', date_trunc('minute', now()) - interval '1 minute', 'route', '/api/mcp', 'invocations', 2, 'cpu_ms', 250, 'duration_ms', 700)
)));
select is((select sum(cpu_ms)::int from server_usage where route = '/api/mcp'), 850, 'an overlapping minute is replaced, not counted twice');

insert into server_usage (route, minute, invocations, cpu_ms) values ('/old', now() - interval '91 days', 1, 1);
select record_server_usage('{"data": []}'::jsonb);
select is((select count(*)::int from server_usage where route = '/old'), 0, 'rows older than 90 days go');
select is(record_server_usage('{}'::jsonb), 0, 'an answer without data saves nothing');

-- ---------- Who can do what ----------
select pg_temp.login_as('d0000000-0000-0000-0000-000000000002');
select throws_ok($$ select record_server_usage('{"data": []}'::jsonb) $$, '42501', null, 'a user cannot write usage');
select is((select count(*)::int from server_usage), 0, 'nor read the table');
select throws_ok($$ select * from admin_server_usage() $$, '42501', null, 'nor read the admin totals');
select throws_ok($$ select * from admin_ai_usage_today() $$, '42501', null, 'nor the AI use per cellar');

select pg_temp.login_as('d0000000-0000-0000-0000-000000000001');
select is((select cpu_ms_7d::int from admin_server_usage() where route = '/api/mcp'), 850, 'the admin sees the week per route');
select is((select route from admin_server_usage() limit 1), '/api/mcp', 'the busiest route first');

select * from finish();
rollback;
