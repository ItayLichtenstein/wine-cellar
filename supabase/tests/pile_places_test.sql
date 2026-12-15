-- A level of a pile has numbered places, like a row (migration 74).
begin;
create extension if not exists pgtap with schema extensions;
select plan(9);

insert into auth.users (id, email, raw_user_meta_data) values ('eb000000-0000-0000-0000-000000000001', 'pile@test.local', '{"full_name":"P"}');
create function pg_temp.login_as(p uuid) returns void language plpgsql as $$
begin
  perform set_config('request.jwt.claims', json_build_object('sub', p, 'role', 'authenticated')::text, true);
  perform set_config('role', 'authenticated', true);
end $$;
select pg_temp.login_as('eb000000-0000-0000-0000-000000000001');
select set_config('test.fridge', create_fridge('F', '[{"zones":[{"kind":"stack","capacity":3,"label":"שכבה עליונה"},{"kind":"row","capacity":3,"label":"קדמי"}]}]')::text, true);
select set_config('test.pile', (select id::text from shelf_zones where kind = 'stack'), true);
select set_config('test.row', (select id::text from shelf_zones where kind = 'row'), true);
select add_bottles('Y', 'F', 4, 'red', 2020, format('[{"zone_id":"%s","slot":2},{"zone_id":"%s"},{"zone_id":"%s","slot":1}]', current_setting('test.pile'), current_setting('test.pile'), current_setting('test.row'))::jsonb);

select is((select array_agg(slot order by slot) from bottles where zone_id = current_setting('test.pile')::uuid), array[1, 2], 'a place in the middle is kept, one without a place takes the first free');
select throws_ok(format($$ update bottles set status = 'stored', zone_id = '%s', slot = 2 where status = 'unplaced' $$, current_setting('test.pile')), '23505', null, 'two bottles cannot share a place in a pile');
select throws_ok(format($$ update bottles set status = 'stored', zone_id = '%s', slot = 4 where status = 'unplaced' $$, current_setting('test.pile')), '23514', null, 'nor lie past its end');
select throws_ok(format($$ update bottles set status = 'stored', zone_id = '%s', slot = null where status = 'unplaced' $$, current_setting('test.row')), '23514', null, 'a row still needs the place');

-- a bottle moved onto another one in the pile swaps with it
select set_config('test.b1', (select id::text from bottles where zone_id = current_setting('test.pile')::uuid and slot = 1), true);
select set_config('test.r1', (select id::text from bottles where zone_id = current_setting('test.row')::uuid), true);
select move_bottle(current_setting('test.r1')::uuid, current_setting('test.pile')::uuid, 1);
select is((select zone_id::text || slot from bottles where id = current_setting('test.b1')::uuid), current_setting('test.row') || '1', 'a swap works in a pile too');

-- the pile becomes a row: nobody moves; then it gets shorter: only the bottle past the end leaves
select update_fridge(current_setting('test.fridge')::uuid, 'F', (select jsonb_build_array(jsonb_build_object('id', shelf_id, 'zones',
  jsonb_agg(jsonb_build_object('id', id, 'kind', 'row', 'capacity', 3, 'label', 'x') order by position))) from shelf_zones group by shelf_id));
select is((select count(*)::int from bottles where status = 'stored'), 3, 'a pile that becomes a row keeps its bottles in their places');
select update_fridge(current_setting('test.fridge')::uuid, 'F', (select jsonb_build_array(jsonb_build_object('id', shelf_id, 'zones',
  jsonb_agg(jsonb_build_object('id', id, 'kind', 'stack', 'capacity', 1, 'label', 'x') order by position))) from shelf_zones group by shelf_id));
select is((select array_agg(slot) from bottles where status = 'stored'), array[1, 1], 'and only the bottle whose place is gone leaves');
select is((select count(*)::int from bottles), 4, 'no bottle is deleted');
select is((select count(*)::int from bottles where status = 'stored' and slot is null), 0, 'every bottle in the fridge has a place');

select * from finish();
rollback;
