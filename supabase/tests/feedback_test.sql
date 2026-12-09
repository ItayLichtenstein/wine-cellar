-- =====================================================================
-- "Report a problem" (migration 67): only a signed-in user reports, nobody
-- reads the table through the API, 5 an hour each, and the alert snapshot
-- carries the reports not emailed yet.
-- =====================================================================
begin;
create extension if not exists pgtap with schema extensions;
select plan(13);

create function pg_temp.login_as(p_user uuid) returns void language sql as $$
  select set_config('role', 'authenticated', true),
         set_config('request.jwt.claims', json_build_object('sub', p_user)::text, true);
$$;
insert into auth.users (id, email, raw_user_meta_data) values
  ('f0000000-0000-0000-0000-000000000001', 'fb@example.com', '{"full_name":"מדווח"}'),
  ('f0000000-0000-0000-0000-000000000002', 'fb2@example.com', '{"full_name":"אחר"}');

select ok((select relrowsecurity from pg_class where oid = 'public.feedback'::regclass), 'feedback has RLS');
select is((select count(*)::int from pg_policies where tablename = 'feedback'), 0, 'no policies: invisible to the API');

set local role anon;
select throws_ok($$ select report_feedback('x', '/', 'ua', 'v') $$, '42501', null, 'a visitor cannot report');
reset role;

select pg_temp.login_as('f0000000-0000-0000-0000-000000000001');
select is(report_feedback('  ', '/', 'iPhone', 'abc1234'), false, 'an empty report is refused');
select is(report_feedback(repeat('a', 3000), '/fridges/3', 'iPhone', 'abc1234'), true, 'a report is saved');
select is((select count(*)::int from feedback), 0, 'a user cannot read the reports, not even their own');
select throws_ok($$ insert into feedback (message) values ('direct') $$, '42501', null, 'nor write to the table directly');
select report_feedback('more', '/', 'iPhone', 'abc1234') from generate_series(1, 4);
select is(report_feedback('one too many', '/', 'iPhone', 'abc1234'), false, 'the sixth in an hour is refused');
select set_config('role', 'postgres', true);

select is((select count(*)::int from feedback), 5, '5 an hour per user');
select is((select max(char_length(message)) from feedback), 2000, 'a long report is cut, not refused');

select is(jsonb_array_length(alert_snapshot() -> 'feedback'), 5, 'the snapshot carries the new reports');
insert into admin_alerts (key) values ('feedback:' || (select max(id) from feedback));
select is(jsonb_array_length(alert_snapshot() -> 'feedback'), 0, 'the snapshot drops reports once they were emailed');

-- 200 a day in all, whoever sends them.
insert into feedback (user_id, message) select null, 'other' from generate_series(1, 195);
select pg_temp.login_as('f0000000-0000-0000-0000-000000000002');
select is(report_feedback('a fresh user', '/', 'iPhone', 'abc1234'), false, 'past 200 today in all, even a fresh user is refused');
select * from finish();
rollback;
