-- update_fridge with p_places (migration 71): a row that becomes a pile keeps
-- its bottles, and nobody can use it to touch bottles of another cellar.
begin;
create extension if not exists pgtap with schema extensions;
select plan(9);

create function pg_temp.login_as(p_user uuid) returns void language sql as $$
  select set_config('role', 'authenticated', true),
         set_config('request.jwt.claims', json_build_object('sub', p_user)::text, true);
$$;
insert into auth.users (id, email, raw_user_meta_data) values
  ('ffffffff-0000-0000-0000-0000000000c1', 'p1@example.com', '{"full_name":"A"}'),
  ('ffffffff-0000-0000-0000-0000000000c2', 'p2@example.com', '{"full_name":"O"}');
select set_config('test.cellar', (select cellar_id::text from cellar_members where user_id = 'ffffffff-0000-0000-0000-0000000000c1'), true);

select pg_temp.login_as('ffffffff-0000-0000-0000-0000000000c1');
select set_config('test.fridge', create_fridge('F', '[{"zones":[{"kind":"row","capacity":16,"label":"שורה"}]},{"zones":[{"kind":"row","capacity":2,"label":"שורה"}]}]')::text, true);
with w as (insert into wines (cellar_id, winery, name) values (current_setting('test.cellar')::uuid, 'Yatir', 'Forest') returning id),
     v as (insert into wine_vintages (cellar_id, wine_id, year) select current_setting('test.cellar')::uuid, id, 2020 from w returning id)
insert into bottles (cellar_id, vintage_id, status, zone_id, slot)
select current_setting('test.cellar')::uuid, v.id, 'stored', z.id, n
  from v, generate_series(1, 16) n, shelf_zones z join shelves s on s.id = z.shelf_id
 where s.fridge_id = current_setting('test.fridge')::uuid and s.position = 1;

-- the new layout: shelf 1 is a pile of 5 + 5 + 6, the row's zone is its bottom level
create function pg_temp.pile() returns jsonb language sql as $$
  select jsonb_agg(jsonb_build_object('id', s.id, 'zones', case when s.position = 1 then
           jsonb_build_array('{"kind":"stack","capacity":5,"label":"שכבה עליונה"}'::jsonb, '{"kind":"stack","capacity":5,"label":"שכבה אמצעית"}'::jsonb,
             jsonb_build_object('id', z.id, 'kind', 'stack', 'capacity', 6, 'label', 'שכבה תחתונה'))
           else jsonb_build_array(jsonb_build_object('id', z.id, 'kind', 'row', 'capacity', 2, 'label', 'שורה')) end) order by s.position)
    from shelves s join shelf_zones z on z.shelf_id = s.id where s.fridge_id = current_setting('test.fridge')::uuid;
$$;
select set_config('test.layout', pg_temp.pile()::text, true);
select set_config('test.places', (
  select jsonb_agg(jsonb_build_object('bottle', id, 'shelf', 1, 'zone', case when slot <= 6 then 3 when slot <= 11 then 2 else 1 end,
                                      'slot', case when slot <= 6 then slot when slot <= 11 then slot - 6 else slot - 11 end))::text
    from bottles where zone_id is not null and cellar_id = current_setting('test.cellar')::uuid), true);

select pg_temp.login_as('ffffffff-0000-0000-0000-0000000000c2');
select throws_ok(
  $$ select update_fridge(current_setting('test.fridge')::uuid, 'F', current_setting('test.layout')::jsonb, null, null, current_setting('test.places')::jsonb) $$,
  'P0002', null, 'a stranger cannot rearrange the fridge');
select set_config('test.other', create_fridge('O', '[{"zones":[{"kind":"stack","capacity":16,"label":""}]}]')::text, true);
select lives_ok(
  $$ select update_fridge(current_setting('test.other')::uuid, 'O', '[{"zones":[{"kind":"stack","capacity":16,"label":""},{"kind":"stack","capacity":16,"label":""},{"kind":"stack","capacity":16,"label":""}]}]', null, null, current_setting('test.places')::jsonb) $$,
  'bottles of another cellar in the list are skipped');

select pg_temp.login_as('ffffffff-0000-0000-0000-0000000000c1');
select is((select count(*)::int from bottles where status = 'stored' and slot is not null), 16, '... and stay where they were');
select throws_ok(
  $$ select update_fridge(current_setting('test.fridge')::uuid, 'F', current_setting('test.layout')::jsonb, null, null,
       (select jsonb_agg(p || '{"zone": 9}') from jsonb_array_elements(current_setting('test.places')::jsonb) p)) $$,
  '23514', null, 'a place that does not exist is refused');
select throws_ok(
  $$ select update_fridge(current_setting('test.fridge')::uuid, 'F', current_setting('test.layout')::jsonb, null, null,
       (select jsonb_agg(p || '{"zone": 3, "slot": null}') from jsonb_array_elements(current_setting('test.places')::jsonb) p)) $$,
  '23514', null, 'a level cannot take more than it holds');
-- one bottle is drunk on another phone before the save
update bottles set status = 'unplaced', zone_id = null, slot = null where slot = 16;
select lives_ok(
  $$ select update_fridge(current_setting('test.fridge')::uuid, 'F', current_setting('test.layout')::jsonb, null, null, current_setting('test.places')::jsonb) $$,
  'the owner turns the row into a pile');
select is(
  (select array_agg(n order by position) from (select z.position, count(b.id)::int n from shelf_zones z join shelves s on s.id = z.shelf_id left join bottles b on b.zone_id = z.id
    where s.fridge_id = current_setting('test.fridge')::uuid and s.position = 1 group by 1) x),
  array[4, 5, 6], 'every bottle still in the fridge is on its level');
select is((select count(*)::int from bottles where status = 'unplaced'), 1, 'a bottle that left meanwhile is not put back');
select lives_ok(
  $$ select update_fridge(p_fridge_id => current_setting('test.fridge')::uuid, p_name => 'G', p_shelves => current_setting('test.layout')::jsonb) $$,
  'without places it still works as before');
select * from finish();
rollback;
