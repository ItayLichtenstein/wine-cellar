-- undo_drink: "Cheers!" by mistake puts the bottle back (its place, or outside
-- the fridge if the place was taken), only within 10 minutes, not for viewers.
begin;
create extension if not exists pgtap with schema extensions;
select plan(8);

create function pg_temp.login_as(p_user uuid) returns void language sql as $$
  select set_config('role', 'authenticated', true),
         set_config('request.jwt.claims', json_build_object('sub', p_user)::text, true);
$$;

insert into auth.users (id, email, raw_user_meta_data) values
  ('ffffffff-0000-0000-0000-000000000001', 'a@example.com', '{"full_name":"A"}'),
  ('ffffffff-0000-0000-0000-000000000002', 'v@example.com', '{"full_name":"V"}');
select set_config('test.cellar', (select cellar_id::text from cellar_members where user_id = 'ffffffff-0000-0000-0000-000000000001'), true);
delete from cellars where id = (select cellar_id from cellar_members where user_id = 'ffffffff-0000-0000-0000-000000000002');
insert into cellar_members (cellar_id, user_id, role) values (current_setting('test.cellar')::uuid, 'ffffffff-0000-0000-0000-000000000002', 'viewer');

select pg_temp.login_as('ffffffff-0000-0000-0000-000000000001');
select set_config('test.fridge', create_fridge('מקרר', '[{"zones":[{"kind":"row","capacity":3,"label":"שורה"}]}]')::text, true);
select set_config('test.zone', (select z.id::text from shelf_zones z join shelves s on s.id = z.shelf_id where s.fridge_id = current_setting('test.fridge')::uuid), true);
insert into wines (cellar_id, winery, name) values (current_setting('test.cellar')::uuid, 'Yatir', 'Forest');
insert into wine_vintages (cellar_id, wine_id, year) select current_setting('test.cellar')::uuid, id, 2019 from wines where winery = 'Yatir';
insert into bottles (cellar_id, vintage_id, status, zone_id, slot)
select current_setting('test.cellar')::uuid, v.id, 'stored', current_setting('test.zone')::uuid, s
  from wine_vintages v, generate_series(1, 2) s;
select set_config('test.b1', (select id::text from bottles where slot = 1 and cellar_id = current_setting('test.cellar')::uuid), true);
select set_config('test.b2', (select id::text from bottles where slot = 2 and cellar_id = current_setting('test.cellar')::uuid), true);

-- 1. back to its place
select set_config('test.t1', drink_bottle(current_setting('test.b1')::uuid)::text, true);
select lives_ok($$ select undo_drink(current_setting('test.t1')::uuid, 'stored', current_setting('test.zone')::uuid, 1) $$, 'an editor undoes a drink');
select is((select status::text || ':' || slot from bottles where id = current_setting('test.b1')::uuid), 'stored:1', 'the bottle is back in its place');
select is((select count(*)::int from tastings where id = current_setting('test.t1')::uuid), 0, 'the drink is gone from the history');

-- 2. the place was taken meanwhile: back outside the fridge
select set_config('test.t2', drink_bottle(current_setting('test.b2')::uuid)::text, true);
update bottles set slot = 2 where id = current_setting('test.b1')::uuid;
select undo_drink(current_setting('test.t2')::uuid, 'stored', current_setting('test.zone')::uuid, 2);
select is((select status::text from bottles where id = current_setting('test.b2')::uuid), 'unplaced', 'a taken place: back outside the fridge');

-- 3. a viewer cannot
select set_config('test.t3', drink_bottle(current_setting('test.b2')::uuid)::text, true);
select pg_temp.login_as('ffffffff-0000-0000-0000-000000000002');
select throws_ok($$ select undo_drink(current_setting('test.t3')::uuid, 'unplaced') $$, 'P0002', null, 'a viewer cannot undo');
select pg_temp.login_as('ffffffff-0000-0000-0000-000000000001');
select is((select status::text from bottles where id = current_setting('test.b2')::uuid), 'consumed', 'the bottle stays drunk');

-- 4. too late, or twice
reset role;
update tastings set created_at = now() - interval '11 minutes' where id = current_setting('test.t3')::uuid;
select pg_temp.login_as('ffffffff-0000-0000-0000-000000000001');
select throws_ok($$ select undo_drink(current_setting('test.t3')::uuid, 'unplaced') $$, 'P0002', null, 'after 10 minutes there is no undo');
select throws_ok($$ select undo_drink(current_setting('test.t1')::uuid, 'unplaced') $$, 'P0002', null, 'an undone drink cannot be undone again');

select * from finish();
rollback;
