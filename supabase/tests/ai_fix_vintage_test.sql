-- =====================================================================
-- The AI corrects a vintage, and an undo puts rearranged bottles back
-- (migration 72). Rolled back.
-- =====================================================================
begin;
create extension if not exists pgtap with schema extensions;
select plan(15);

create function pg_temp.login_as(p_user uuid) returns void language sql as $$
  select set_config('role', 'authenticated', true),
         set_config('request.jwt.claims', json_build_object('sub', p_user)::text, true);
$$;
create function pg_temp.logged(p_undo jsonb) returns uuid language plpgsql as $$
declare v_id uuid;
begin
  insert into drafts (cellar_id, kind, payload, source) values (my_cellar_id(), 'move', '{}', 'mcp') returning id into v_id;
  update drafts set kind = 'edit', status = 'approved', decided_at = now(), applied_by_ai = true, undo = p_undo where id = v_id;
  return v_id;
end;
$$;


insert into auth.users (id, email, raw_user_meta_data) values
  ('e9000000-0000-0000-0000-000000000001', 'year1@example.com', '{"full_name":"ש"}'),
  ('e9000000-0000-0000-0000-000000000002', 'year2@example.com', '{"full_name":"ת"}');
select pg_temp.login_as('e9000000-0000-0000-0000-000000000001');
insert into wines (id, cellar_id, winery, name) values ('e9000000-1111-0000-0000-000000000001', my_cellar_id(), 'Sarotto', 'Lautus');
insert into wine_vintages (id, wine_id, cellar_id, year, drink_from, drink_to) values
  ('e9000000-2222-0000-0000-000000000001', 'e9000000-1111-0000-0000-000000000001', my_cellar_id(), null, 2026, 2034);
insert into bottles (id, vintage_id, cellar_id, status) values
  ('e9000000-3333-0000-0000-000000000001', 'e9000000-2222-0000-0000-000000000001', my_cellar_id(), 'unplaced'),
  ('e9000000-3333-0000-0000-000000000002', 'e9000000-2222-0000-0000-000000000001', my_cellar_id(), 'unplaced');

-- Every bottle of the vintage: the vintage itself gets the year.
select set_config('test.undo', ai_edit_wine('e9000000-2222-0000-0000-000000000001', array['e9000000-3333-0000-0000-000000000001', 'e9000000-3333-0000-0000-000000000002']::uuid[], '{"year": 2024}')::text, true);
select is((select year from wine_vintages where id = 'e9000000-2222-0000-0000-000000000001'), 2024, 'a wine saved without a year gets one');
select is((select count(*)::int from wine_vintages where wine_id = 'e9000000-1111-0000-0000-000000000001'), 1, 'and no second vintage is made');
select undo_ai_change(pg_temp.logged(current_setting('test.undo')::jsonb));
select is((select year from wine_vintages where id = 'e9000000-2222-0000-0000-000000000001'), null, 'undo: no year again');

-- Only one of the two: it moves to a vintage of its own, with the window, and the other changes go there.
select set_config('test.undo', ai_edit_wine('e9000000-2222-0000-0000-000000000001', array['e9000000-3333-0000-0000-000000000001']::uuid[], '{"year": 2023, "drink_to": 2040, "note": "x"}')::text, true);
select is((select v.year || '/' || v.drink_from || '/' || v.drink_to || '/' || b.note from bottles b join wine_vintages v on v.id = b.vintage_id where b.id = 'e9000000-3333-0000-0000-000000000001'), '2023/2026/2040/x', 'one bottle moves to its year, with the window and the other changes');
select is((select drink_to from wine_vintages where id = 'e9000000-2222-0000-0000-000000000001'), 2034, 'the vintage it left is untouched');
select undo_ai_change(pg_temp.logged(current_setting('test.undo')::jsonb));
select is((select vintage_id::text || coalesce(note, '-') from bottles where id = 'e9000000-3333-0000-0000-000000000001'), 'e9000000-2222-0000-0000-000000000001-', 'undo: the bottle is back, without the note');

-- Both again: 2023 exists by now, so they join it.
select set_config('test.undo', ai_edit_wine('e9000000-2222-0000-0000-000000000001', array['e9000000-3333-0000-0000-000000000001', 'e9000000-3333-0000-0000-000000000002']::uuid[], '{"year": 2023}')::text, true);
select is((select count(*)::int from bottles b join wine_vintages v on v.id = b.vintage_id where v.year = 2023 and b.cellar_id = my_cellar_id()), 2, 'bottles join a vintage that is already there');
select throws_ok($$select ai_edit_wine((select vintage_id from bottles where id = 'e9000000-3333-0000-0000-000000000001'), array['e9000000-3333-0000-0000-000000000001', 'e9000000-3333-0000-0000-000000000002']::uuid[], '{"year": 1500}')$$, '23514', null, 'a year that cannot be is refused');
select undo_ai_change(pg_temp.logged(current_setting('test.undo')::jsonb));

-- A stranger changes nothing.
select pg_temp.login_as('e9000000-0000-0000-0000-000000000002');
select throws_ok($$select ai_edit_wine('e9000000-2222-0000-0000-000000000001', array['e9000000-3333-0000-0000-000000000001']::uuid[], '{"year": 2020}')$$, 'P0002', null, 'another user cannot change the year');
select pg_temp.login_as('e9000000-0000-0000-0000-000000000001');
select is((select count(*)::int from bottles where vintage_id = 'e9000000-2222-0000-0000-000000000001'), 2, 'and the bottles are where they were');

-- A rearranged shelf: the undo brings back the row and every bottle's slot.
insert into fridges (id, cellar_id, name) values ('e9000000-4444-0000-0000-000000000001', my_cellar_id(), 'F');
insert into shelves (id, fridge_id, cellar_id, position) values ('e9000000-5555-0000-0000-000000000001', 'e9000000-4444-0000-0000-000000000001', my_cellar_id(), 1);
insert into shelf_zones (id, shelf_id, cellar_id, position, kind, capacity, label) values ('e9000000-6666-0000-0000-000000000001', 'e9000000-5555-0000-0000-000000000001', my_cellar_id(), 1, 'row', 4, 'שורה');
update bottles set status = 'stored', zone_id = 'e9000000-6666-0000-0000-000000000001', slot = case when id = 'e9000000-3333-0000-0000-000000000001' then 1 else 4 end where cellar_id = my_cellar_id();
select update_fridge('e9000000-4444-0000-0000-000000000001', 'F',
  '[{"id":"e9000000-5555-0000-0000-000000000001","zones":[{"kind":"stack","capacity":2,"label":"שכבה עליונה"},{"kind":"stack","capacity":2,"label":"שכבה תחתונה"}]}]', null, null,
  '[{"bottle":"e9000000-3333-0000-0000-000000000001","shelf":1,"zone":2},{"bottle":"e9000000-3333-0000-0000-000000000002","shelf":1,"zone":2}]');
select is((select count(*)::int from bottles where status = 'stored' and slot in (1, 2) and cellar_id = my_cellar_id()), 2, 'the row is a pile now, with both bottles');
select set_config('test.id', pg_temp.logged('{"fridge":"e9000000-4444-0000-0000-000000000001","name":"F","shelves":[{"id":"e9000000-5555-0000-0000-000000000001","zones":[{"id":"e9000000-6666-0000-0000-000000000001","kind":"row","capacity":4,"label":"שורה"}]}],"places":[{"bottle":"e9000000-3333-0000-0000-000000000001","shelf":1,"zone":1,"slot":1},{"bottle":"e9000000-3333-0000-0000-000000000002","shelf":1,"zone":1,"slot":4}]}')::text, true);
update drafts set kind = 'fridge' where id = current_setting('test.id')::uuid;
select lives_ok($$select undo_ai_change(current_setting('test.id')::uuid)$$, 'the rearranging can be undone');
select is((select string_agg(slot::text, ',' order by slot) from bottles where status = 'stored' and cellar_id = my_cellar_id()), '1,4', 'every bottle is back in its own slot');
select is((select count(*)::int from shelf_zones where shelf_id = 'e9000000-5555-0000-0000-000000000001'), 1, 'and the shelf is one row again');
-- Undo of an older record, without places, still works.
select set_config('test.id', pg_temp.logged('{"fridge":"e9000000-4444-0000-0000-000000000001","name":"G","shelves":[{"zones":[{"kind":"row","capacity":2,"label":"שורה"}]}]}')::text, true);
update drafts set kind = 'fridge' where id = current_setting('test.id')::uuid;
select throws_ok($$select undo_ai_change(current_setting('test.id')::uuid)$$, '23514', null, 'an undo that would push bottles out of the fridge is refused');

select * from finish();
rollback;
