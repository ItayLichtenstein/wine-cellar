-- =====================================================================
-- A bottle's link (migration 50): the AI sets it, a bad link is refused,
-- and undo puts the old one back. Rolled back.
-- =====================================================================
begin;
create extension if not exists pgtap with schema extensions;
select plan(4);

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

insert into auth.users (id, email, raw_user_meta_data) values ('e6000000-0000-0000-0000-000000000001', 'link@example.com', '{"full_name":"ל"}');
select pg_temp.login_as('e6000000-0000-0000-0000-000000000001');
insert into wines (id, cellar_id, winery, name) values ('e6000000-1111-0000-0000-000000000001', my_cellar_id(), 'Yatir', 'Forest');
insert into wine_vintages (id, wine_id, cellar_id, year) values ('e6000000-2222-0000-0000-000000000001', 'e6000000-1111-0000-0000-000000000001', my_cellar_id(), 2019);
insert into bottles (id, cellar_id, vintage_id, status, link_url) values ('e6000000-3333-0000-0000-000000000001', my_cellar_id(), 'e6000000-2222-0000-0000-000000000001', 'unplaced', 'https://old.example.com');

select set_config('test.undo', ai_edit_wine('e6000000-2222-0000-0000-000000000001', '{e6000000-3333-0000-0000-000000000001}', '{"link_url": "https://shop.example.com/forest"}')::text, true);
select is((select link_url from bottles where id = 'e6000000-3333-0000-0000-000000000001'), 'https://shop.example.com/forest', 'the AI sets the link');
select throws_ok($$select ai_edit_wine('e6000000-2222-0000-0000-000000000001', '{e6000000-3333-0000-0000-000000000001}', '{"link_url": "javascript:alert(1)"}')$$, '23514', null, 'a link that is not http(s) is refused');
select undo_ai_change(pg_temp.logged(current_setting('test.undo')::jsonb));
select is((select link_url from bottles where id = 'e6000000-3333-0000-0000-000000000001'), 'https://old.example.com', 'undo: the old link is back');
select ok((select note is null from bottles where id = 'e6000000-3333-0000-0000-000000000001'), 'undo leaves the note as it was');

select * from finish();
rollback;
