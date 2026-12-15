-- =====================================================================
-- Several bottles moved in one step, and undos that never take back more
-- than the AI's own change (migration 73). Rolled back.
-- =====================================================================
begin;
create extension if not exists pgtap with schema extensions;
select plan(14);

create function pg_temp.login_as(p_user uuid) returns void language sql as $$
  select set_config('role', 'authenticated', true),
         set_config('request.jwt.claims', json_build_object('sub', p_user)::text, true);
$$;
-- The id of a fridge change the AI made, with this undo record.
create function pg_temp.logged(p_payload jsonb, p_undo jsonb) returns text language plpgsql as $$
declare v_id uuid;
begin
  insert into drafts (cellar_id, kind, payload, source) values (my_cellar_id(), 'fridge', p_payload, 'mcp') returning id into v_id;
  update drafts set status = 'approved', decided_at = now(), applied_by_ai = true, undo = p_undo where id = v_id;
  return set_config('test.id', v_id::text, true);
end;
$$;
-- "1:row.1 2:row.2 3:-": where every bottle is.
create function pg_temp.now_at() returns text language sql as $$
  select string_agg(right(b.id::text, 1) || ':' || coalesce(z.label || coalesce('.' || b.slot, ''), '-'), ' ' order by b.id)
    from bottles b left join shelf_zones z on z.id = b.zone_id where b.cellar_id = my_cellar_id();
$$;

insert into auth.users (id, email, raw_user_meta_data) values
  ('ea000000-0000-0000-0000-000000000001', 'mv1@example.com', '{"full_name":"ש"}'),
  ('ea000000-0000-0000-0000-000000000002', 'mv2@example.com', '{"full_name":"ת"}');
select pg_temp.login_as('ea000000-0000-0000-0000-000000000001');
insert into wines (id, cellar_id, winery, name) values ('ea000000-1111-0000-0000-000000000001', my_cellar_id(), 'W', 'A');
insert into wine_vintages (id, wine_id, cellar_id, year) values ('ea000000-2222-0000-0000-000000000001', 'ea000000-1111-0000-0000-000000000001', my_cellar_id(), 2020);
insert into fridges (id, cellar_id, name) values ('ea000000-4444-0000-0000-000000000001', my_cellar_id(), 'F');
insert into shelves (id, fridge_id, cellar_id, position) values ('ea000000-5555-0000-0000-000000000001', 'ea000000-4444-0000-0000-000000000001', my_cellar_id(), 1);
insert into shelf_zones (id, shelf_id, cellar_id, position, kind, capacity, label) values
  ('ea000000-6666-0000-0000-000000000001', 'ea000000-5555-0000-0000-000000000001', my_cellar_id(), 1, 'row', 2, 'back'),
  ('ea000000-6666-0000-0000-000000000002', 'ea000000-5555-0000-0000-000000000001', my_cellar_id(), 2, 'stack', 1, 'pile');
insert into bottles (id, vintage_id, cellar_id, status, zone_id, slot) values
  ('ea000000-3333-0000-0000-000000000001', 'ea000000-2222-0000-0000-000000000001', my_cellar_id(), 'stored', 'ea000000-6666-0000-0000-000000000001', 1),
  ('ea000000-3333-0000-0000-000000000002', 'ea000000-2222-0000-0000-000000000001', my_cellar_id(), 'stored', 'ea000000-6666-0000-0000-000000000002', null),
  ('ea000000-3333-0000-0000-000000000003', 'ea000000-2222-0000-0000-000000000001', my_cellar_id(), 'unplaced', null, null);

-- The one outside takes the row's place, whose bottle goes to the pile, whose bottle goes out.
select move_bottles('[{"bottle":"ea000000-3333-0000-0000-000000000003","zone":"ea000000-6666-0000-0000-000000000001","slot":1},
  {"bottle":"ea000000-3333-0000-0000-000000000001","zone":"ea000000-6666-0000-0000-000000000002"},
  {"bottle":"ea000000-3333-0000-0000-000000000002","zone":null}]');
select is(pg_temp.now_at(), '1:pile.1 2:- 3:back.1', 'three bottles trade places in one step, one of them from outside');

-- All or nothing.
select throws_ok($$select move_bottles('[{"bottle":"ea000000-3333-0000-0000-000000000003","zone":null},{"bottle":"ea000000-3333-0000-0000-000000000002","zone":"ea000000-6666-0000-0000-000000000002"}]')$$, '23514', null, 'a full pile is refused');
select throws_ok($$select move_bottles('[{"bottle":"ea000000-3333-0000-0000-000000000003","zone":null},{"bottle":"ea000000-3333-0000-0000-000000000003","zone":null}]')$$, '23514', null, 'one bottle twice is refused');
select throws_ok($$select move_bottles('[]')$$, '23514', null, 'an empty list is refused');
select is(pg_temp.now_at(), '1:pile.1 2:- 3:back.1', 'and nothing moved');

-- Undo of the swap, after the user added a shelf: the bottles go back, the new shelf stays.
select pg_temp.logged('{"fridge":"F","moved":3}', '{"moves":[{"bottle":"ea000000-3333-0000-0000-000000000003","zone":null,"slot":null},
  {"bottle":"ea000000-3333-0000-0000-000000000001","zone":"ea000000-6666-0000-0000-000000000001","slot":1},
  {"bottle":"ea000000-3333-0000-0000-000000000002","zone":"ea000000-6666-0000-0000-000000000002","slot":null}]}');
insert into shelves (id, fridge_id, cellar_id, position) values ('ea000000-5555-0000-0000-000000000002', 'ea000000-4444-0000-0000-000000000001', my_cellar_id(), 2);
insert into shelf_zones (shelf_id, cellar_id, position, kind, capacity, label) values ('ea000000-5555-0000-0000-000000000002', my_cellar_id(), 1, 'row', 6, 'new');
select undo_ai_change(current_setting('test.id')::uuid);
select is(pg_temp.now_at(), '1:back.1 2:pile.1 3:-', 'undo: every bottle is back');
select is(fridge_shape('ea000000-4444-0000-0000-000000000001'), '1.1 row 2, 1.2 stack 1, 2.1 row 6', 'and the shelf added since is still there');

-- A change to the shelves, changed again since: the undo is refused.
select pg_temp.logged('{"fridge":"F"}', '{"fridge":"ea000000-4444-0000-0000-000000000001","name":"F","after":"1.1 row 2, 1.2 stack 1",
  "shelves":[{"id":"ea000000-5555-0000-0000-000000000001","zones":[{"id":"ea000000-6666-0000-0000-000000000001","kind":"row","capacity":3,"label":"back"}]}]}');
select throws_ok($$select undo_ai_change(current_setting('test.id')::uuid)$$, '23514', null, 'shelves changed since are never overwritten');
select is(fridge_shape('ea000000-4444-0000-0000-000000000001'), '1.1 row 2, 1.2 stack 1, 2.1 row 6', 'they stay as they are');
-- Not changed since: it works.
select pg_temp.logged('{"fridge":"F"}', '{"fridge":"ea000000-4444-0000-0000-000000000001","name":"F","after":"1.1 row 2, 1.2 stack 1, 2.1 row 6",
  "shelves":[{"id":"ea000000-5555-0000-0000-000000000001","zones":[{"id":"ea000000-6666-0000-0000-000000000001","kind":"row","capacity":3,"label":"back"},{"id":"ea000000-6666-0000-0000-000000000002","kind":"stack","capacity":1,"label":"pile"}]}]}');
select lives_ok($$select undo_ai_change(current_setting('test.id')::uuid)$$, 'the last change to the shelves can be undone');
select is(fridge_shape('ea000000-4444-0000-0000-000000000001'), '1.1 row 3, 1.2 stack 1', 'and the shelves are as they were');
-- The records of 15 Dec 2026, which hold the whole fridge.
select pg_temp.logged('{"fridge":"F","moved":2}', '{"fridge":"ea000000-4444-0000-0000-000000000001","name":"F","shelves":[],"places":[]}');
select throws_ok($$select undo_ai_change(current_setting('test.id')::uuid)$$, '23514', null, 'an old record of a swap is refused');

-- A stranger moves and sees nothing.
select pg_temp.login_as('ea000000-0000-0000-0000-000000000002');
select throws_ok($$select move_bottles('[{"bottle":"ea000000-3333-0000-0000-000000000001","zone":null}]')$$, '23514', null, 'another user cannot move them');
select is(fridge_shape('ea000000-4444-0000-0000-000000000001'), null, 'or read the shelves');

select * from finish();
rollback;
