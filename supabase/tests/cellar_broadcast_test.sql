-- Live sync (rows 95–96): every change, deletes included, is announced on
-- the cellar's private channel with the session hash and no row data, and
-- only the cellar's members may hear it.
begin;
create extension if not exists pgtap with schema extensions;
select plan(10);

create function pg_temp.login_as(p_user uuid, p_session text) returns void language sql as $$
  select set_config('role', 'authenticated', true),
         set_config('request.jwt.claims', json_build_object('sub', p_user, 'session_id', p_session)::text, true);
$$;

insert into auth.users (id, email, raw_user_meta_data) values
  ('ffffffff-0000-0000-0000-0000000000b1', 'a@example.com', '{"full_name":"A"}'),
  ('ffffffff-0000-0000-0000-0000000000b2', 'o@example.com', '{"full_name":"O"}');
select set_config('test.cellar', (select cellar_id::text from cellar_members where user_id = 'ffffffff-0000-0000-0000-0000000000b1'), true);
select set_config('test.topic', 'cellar:' || current_setting('test.cellar'), true);

select pg_temp.login_as('ffffffff-0000-0000-0000-0000000000b1', 'session-1');
insert into wines (cellar_id, winery, name) values (current_setting('test.cellar')::uuid, 'Yatir', 'Forest');
delete from wines where winery = 'Yatir';
reset role;

select is(
  (select count(*)::int from realtime.messages where topic = current_setting('test.topic') and payload ->> 'table' = 'wines'),
  2, 'an insert and a delete are both announced on the cellar channel');
select is(
  (select payload ->> 'by' from realtime.messages where topic = current_setting('test.topic') and payload ->> 'table' = 'wines' limit 1),
  left(encode(sha256(convert_to('session-1', 'UTF8')), 'hex'), 16), 'the message names the session by its hash');
select is(
  (select array_agg(k order by k) from realtime.messages m, jsonb_object_keys(m.payload) k where topic = current_setting('test.topic') and payload ->> 'table' = 'wines' and m.id = (select id from realtime.messages where topic = current_setting('test.topic') and payload ->> 'table' = 'wines' limit 1)),
  array['at', 'by', 'id', 'table'], 'no row data in the message');
select ok(
  (select bool_and(private) from realtime.messages where topic = current_setting('test.topic') and payload ->> 'table' = 'wines'), 'the channel is private');

-- Who may hear it
select pg_temp.login_as('ffffffff-0000-0000-0000-0000000000b1', 'session-1');
select set_config('realtime.topic', current_setting('test.topic'), true);
select is((select count(*)::int from realtime.messages where payload ->> 'table' = 'wines'), 2, 'a member hears the cellar channel');
select pg_temp.login_as('ffffffff-0000-0000-0000-0000000000b2', 'session-2');
select is((select count(*)::int from realtime.messages), 0, 'another user does not, even on that topic');
select set_config('realtime.topic', 'cellar:' || (select my_cellar_id()), true);
select is((select count(*)::int from realtime.messages where payload ->> 'table' = 'wines'), 0, 'and their own channel holds nothing of the first cellar');

-- The cellar remembers when it last changed (migration 70), for an app
-- coming back from the background. Inside this test now() never moves, so
-- the cellar is first set back in time.
reset role;
update cellars set changed_at = now() - interval '1 hour' where id = current_setting('test.cellar')::uuid;
select pg_temp.login_as('ffffffff-0000-0000-0000-0000000000b1', 'session-1');
insert into wines (cellar_id, winery, name) values (current_setting('test.cellar')::uuid, 'Tabor', 'Adama');
select is((select changed_at from cellars where id = current_setting('test.cellar')::uuid), now(),
  'a change moves the cellar''s changed_at, and a member can read it');
reset role;
select ok(
  (select bool_and((payload ->> 'at')::timestamptz = now()) from realtime.messages where topic = current_setting('test.topic') and payload ->> 'table' = 'wines'),
  'the message carries the new changed_at');
select pg_temp.login_as('ffffffff-0000-0000-0000-0000000000b2', 'session-2');
select is((select count(*)::int from cellars where id = current_setting('test.cellar')::uuid), 0,
  'another user cannot read it');

select * from finish();
rollback;
