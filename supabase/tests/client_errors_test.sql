-- =====================================================================
-- Errors on users' devices (migration 65): only a signed-in user reports,
-- nobody reads the table through the API, a flood is capped, and the
-- alert snapshot carries the errors not emailed yet.
-- =====================================================================
begin;
create extension if not exists pgtap with schema extensions;
select plan(9);

create function pg_temp.login_as(p_user uuid) returns void language sql as $$
  select set_config('role', 'authenticated', true),
         set_config('request.jwt.claims', json_build_object('sub', p_user)::text, true);
$$;
insert into auth.users (id, email, raw_user_meta_data) values
  ('e0000000-0000-0000-0000-000000000001', 'err@example.com', '{"full_name":"שגוי"}');

select ok((select relrowsecurity from pg_class where oid = 'public.client_errors'::regclass), 'client_errors has RLS');
select is((select count(*)::int from pg_policies where tablename = 'client_errors'), 0, 'no policies: invisible to the API');

set local role anon;
select throws_ok($$ select report_client_error('error', 'x', null, '/', 'ua', 'v') $$, '42501', null, 'a visitor cannot report');
reset role;

select pg_temp.login_as('e0000000-0000-0000-0000-000000000001');
select report_client_error('load', 'card did not load', null, '/', 'iPhone', 'abc1234');
select report_client_error('nope', 'unknown kind is dropped', null, '/', 'iPhone', 'abc1234');
select is((select count(*)::int from client_errors), 0, 'a user cannot read the errors, not even their own');
select throws_ok($$ insert into client_errors (kind, message) values ('error', 'direct') $$, '42501', null, 'nor write to the table directly');
select report_client_error('error', repeat('a', 500), null, '/', 'iPhone', 'abc1234')
  from generate_series(1, 30);
select set_config('role', 'postgres', true);

select is((select count(*)::int from client_errors), 20, 'one known kind saved, then 19 more: 20 an hour per user');
select is((select max(char_length(message)) from client_errors), 300, 'a long message is cut, not refused');
select is(jsonb_array_length(alert_snapshot() -> 'errors'), 20, 'the snapshot carries the new errors (20 at most)');

insert into admin_alerts (key) values ('errors:' || (select max(id) from client_errors));
select is(jsonb_array_length(alert_snapshot() -> 'errors'), 0, 'and none once they were emailed');

select * from finish();
rollback;
