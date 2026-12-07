-- =====================================================================
-- Renaming a wine through the AI (migration 64): ai_edit_wine changes the
-- winery and the name, a rename onto a wine already there is refused, and
-- undo brings the old names back. Rolled back.
-- =====================================================================
begin;
create extension if not exists pgtap with schema extensions;
select plan(5);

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

insert into auth.users (id, email, raw_user_meta_data) values ('e8000000-0000-0000-0000-000000000001', 'rename@example.com', '{"full_name":"ש"}');
select pg_temp.login_as('e8000000-0000-0000-0000-000000000001');
insert into wines (id, cellar_id, winery, name) values
  ('e8000000-1111-0000-0000-000000000001', my_cellar_id(), 'Vortman', 'Petit Shfeya'),
  ('e8000000-1111-0000-0000-000000000002', my_cellar_id(), 'וורטמן', 'סמרה');
insert into wine_vintages (id, wine_id, cellar_id, year) values
  ('e8000000-2222-0000-0000-000000000001', 'e8000000-1111-0000-0000-000000000001', my_cellar_id(), 2021);

select set_config('test.undo', ai_edit_wine('e8000000-2222-0000-0000-000000000001', '{}', '{"winery": "וורטמן", "name": "פטי שפיה"}')::text, true);
select is((select winery || ' – ' || name from wines where id = 'e8000000-1111-0000-0000-000000000001'), 'וורטמן – פטי שפיה', 'the AI renames the winery and the wine');
select is((select count(*)::int from wines where cellar_id = my_cellar_id() and winery = 'וורטמן'), 2, 'the winery is now written one way');
select throws_ok($$select ai_edit_wine('e8000000-2222-0000-0000-000000000001', '{}', '{"name": "סמרה"}')$$, '23505', null, 'a rename onto a wine already there is refused');
select lives_ok($$select ai_edit_wine('e8000000-2222-0000-0000-000000000001', '{}', '{"winery": "  "}')$$, 'an empty winery leaves the name as it was');
select undo_ai_change(pg_temp.logged(current_setting('test.undo')::jsonb));
select is((select winery || ' – ' || name from wines where id = 'e8000000-1111-0000-0000-000000000001'), 'Vortman – Petit Shfeya', 'undo: the old names are back');

select * from finish();
rollback;
