-- =====================================================================
-- cellar_invite_names: the partner invite page names the cellar, only for
-- a valid invite. Runs in one transaction that is rolled back.
-- =====================================================================
begin;
create extension if not exists pgtap with schema extensions;

select plan(5);

create function pg_temp.login_as(p_user uuid) returns void language sql as $$
  select set_config('role', 'authenticated', true),
         set_config('request.jwt.claims', json_build_object('sub', p_user)::text, true);
$$;

insert into auth.users (id, email, raw_user_meta_data) values
  ('aaaaaaaa-0000-0000-0000-000000000001', 'noa@example.com',  '{"full_name":"נועה"}'),
  ('bbbbbbbb-0000-0000-0000-000000000001', 'maya@example.com', '{"full_name":"מאיה"}');
update profiles set display_name = 'מאיה' where id = 'bbbbbbbb-0000-0000-0000-000000000001';

select pg_temp.login_as('bbbbbbbb-0000-0000-0000-000000000001');
select set_config('test.token', create_invite(), true);

select pg_temp.login_as('aaaaaaaa-0000-0000-0000-000000000001');
select is(cellar_invite_names(current_setting('test.token')), array['מאיה'], 'a valid invite names the cellar members');
select is(cellar_invite_names('nope'), null, 'an unknown token gives nothing');

select accept_invite(current_setting('test.token'));
select is(cellar_invite_names(current_setting('test.token')), null, 'a used invite gives nothing');

reset role;
select set_config('request.jwt.claims', '', true);
select pg_temp.login_as('bbbbbbbb-0000-0000-0000-000000000001');
select set_config('test.token2', create_invite(), true);
reset role;
update cellar_invites set expires_at = now() - interval '1 minute';
select pg_temp.login_as('aaaaaaaa-0000-0000-0000-000000000001');
select is(cellar_invite_names(current_setting('test.token2')), null, 'an expired invite gives nothing');

set local role anon;
select throws_ok($$ select cellar_invite_names('x') $$, '42501', null, 'signed-out visitors cannot call it');

select * from finish();
rollback;
