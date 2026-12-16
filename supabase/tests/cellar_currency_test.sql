-- A cellar's currency: empty (= shekels) unless its editors choose; friends may know it, strangers not.
begin;
create extension if not exists pgtap with schema extensions;
select plan(9);

create function pg_temp.login_as(p_user uuid) returns void language sql as $$
  select set_config('role', 'authenticated', true),
         set_config('request.jwt.claims', json_build_object('sub', p_user)::text, true);
$$;

insert into auth.users (id, email, raw_user_meta_data) values
  ('abababab-0000-0000-0000-000000000001', 'a@example.com', '{"full_name":"A"}'),
  ('abababab-0000-0000-0000-000000000003', 'f@example.com', '{"full_name":"F"}'),
  ('abababab-0000-0000-0000-000000000004', 'x@example.com', '{"full_name":"X"}');
select set_config('test.a', (select cellar_id::text from cellar_members where user_id = 'abababab-0000-0000-0000-000000000001'), true);
select set_config('test.f', (select cellar_id::text from cellar_members where user_id = 'abababab-0000-0000-0000-000000000003'), true);
insert into friend_links (owner_cellar_id, friend_cellar_id) values
  (current_setting('test.a')::uuid, current_setting('test.f')::uuid),
  (current_setting('test.f')::uuid, current_setting('test.a')::uuid);
insert into share_links (cellar_id, token_hash, hide_prices) values
  (current_setting('test.a')::uuid, public.hash_token('currency-test-token'), false);

select is((select count(*)::int from cellars where currency is not null and id in (current_setting('test.a')::uuid, current_setting('test.f')::uuid)), 0, 'a new cellar has no currency of its own (shekels)');

select pg_temp.login_as('abababab-0000-0000-0000-000000000001');
update cellars set currency = 'USD' where id = current_setting('test.a')::uuid;
select is((select currency from cellars where id = current_setting('test.a')::uuid), 'USD', 'an editor picks a currency');
select throws_ok($$ update cellars set currency = 'dollars' where id = current_setting('test.a')::uuid $$, '23514', null, 'anything but a three-letter code is refused');

select pg_temp.login_as('abababab-0000-0000-0000-000000000003');
select is(cellar_currency(current_setting('test.a')::uuid), 'USD', 'a friend knows it');
select is(cellar_currency(current_setting('test.f')::uuid), null, 'the friend''s own cellar is untouched');
update cellars set currency = 'EUR' where id = current_setting('test.a')::uuid;
select is(cellar_currency(current_setting('test.a')::uuid), 'USD', 'a friend cannot change it');

select pg_temp.login_as('abababab-0000-0000-0000-000000000004');
select is(cellar_currency(current_setting('test.a')::uuid), null, 'a stranger gets nothing');

select set_config('role', 'anon', true), set_config('request.jwt.claims', '', true);
select is(shared_cellar('currency-test-token') ->> 'currency', 'USD', 'a share link shows prices in it');
select throws_ok($$ select cellar_currency(gen_random_uuid()) $$, '42501', null, 'signed out: no access');

select * from finish();
rollback;
