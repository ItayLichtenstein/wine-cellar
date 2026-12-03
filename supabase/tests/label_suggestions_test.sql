-- =====================================================================
-- label_suggestions (migration 58): an AI's label photo waits for the
-- user's approval. Editors write, a friend sees nothing, approving moves
-- the photo onto the wine. Rolled back.
-- =====================================================================
begin;
create extension if not exists pgtap with schema extensions;
select plan(11);

create function pg_temp.login_as(p_user uuid) returns void language sql as $$
  select set_config('role', 'authenticated', true),
         set_config('request.jwt.claims', json_build_object('sub', p_user)::text, true);
$$;

insert into auth.users (id, email, raw_user_meta_data) values
  ('ffffffff-0000-0000-0000-00000000000a', 'a@example.com', '{"full_name":"Owner"}'),
  ('ffffffff-0000-0000-0000-00000000000b', 'b@example.com', '{"full_name":"Friend"}');
select set_config('test.a', (select cellar_id::text from cellar_members where user_id = 'ffffffff-0000-0000-0000-00000000000a'), true);
select set_config('test.b', (select cellar_id::text from cellar_members where user_id = 'ffffffff-0000-0000-0000-00000000000b'), true);
insert into friend_links (owner_cellar_id, friend_cellar_id) values (current_setting('test.a')::uuid, current_setting('test.b')::uuid);
insert into wines (cellar_id, winery, name) values (current_setting('test.a')::uuid, 'Yatir', 'Forest');
insert into wines (cellar_id, winery, name) values (current_setting('test.b')::uuid, 'Other', 'Wine');
select set_config('test.wine', (select id::text from wines where cellar_id = current_setting('test.a')::uuid), true);
select set_config('test.bwine', (select id::text from wines where cellar_id = current_setting('test.b')::uuid), true);

select pg_temp.login_as('ffffffff-0000-0000-0000-00000000000a');
select lives_ok(
  format($q$insert into label_suggestions (wine_id, cellar_id, path, thumb, source, match)
            values (%L, %L, %L, 'data:image/webp;base64,AAA', 'https://shop.example/w', 'exact')$q$,
         current_setting('test.wine'), current_setting('test.a'), current_setting('test.a') || '/web-11111111-1111-1111-1111-111111111111.webp'),
  'the owner suggests a photo for their wine');
select throws_ok(
  format($q$insert into label_suggestions (wine_id, cellar_id, path, source, match)
            values (%L, %L, %L, 'https://shop.example/w2', 'exact')$q$,
         current_setting('test.wine'), current_setting('test.a'), current_setting('test.a') || '/web-22222222-2222-2222-2222-222222222222.webp'),
  '23505', null, 'one pending suggestion per wine');
select throws_ok(
  format($q$insert into label_suggestions (wine_id, cellar_id, path, source, match)
            values (%L, %L, %L, 'https://shop.example/w', 'exact')$q$,
         current_setting('test.wine'), current_setting('test.a'), current_setting('test.b') || '/web-33333333-3333-3333-3333-333333333333.webp'),
  '23514', null, 'the photo must be in the cellar''s own folder');
select throws_ok(
  format($q$insert into label_suggestions (wine_id, cellar_id, path, source, match)
            values (%L, %L, %L, 'https://shop.example/w', 'exact')$q$,
         current_setting('test.bwine'), current_setting('test.a'), current_setting('test.a') || '/web-44444444-4444-4444-4444-444444444444.webp'),
  '42501', null, 'not for a wine of another cellar');

select pg_temp.login_as('ffffffff-0000-0000-0000-00000000000b');
select is((select count(*) from label_suggestions where cellar_id = current_setting('test.a')::uuid), 0::bigint, 'a friend does not see the suggestions');
select throws_ok(
  format('select approve_label_suggestion(%L)', (select id from label_suggestions limit 1)),
  'P0002', null, 'a friend cannot approve');

select pg_temp.login_as('ffffffff-0000-0000-0000-00000000000a');
select set_config('test.s', (select id::text from label_suggestions where wine_id = current_setting('test.wine')::uuid), true);
select is(approve_label_suggestion(current_setting('test.s')::uuid), null, 'approving returns the old photo (none)');
select is((select label_image_path from wines where id = current_setting('test.wine')::uuid),
          current_setting('test.a') || '/web-11111111-1111-1111-1111-111111111111.webp', 'the photo is now the wine''s label');
select is((select label_thumb from wines where id = current_setting('test.wine')::uuid), 'data:image/webp;base64,AAA', 'with its fridge thumbnail');
select is((select count(*) from label_suggestions), 0::bigint, 'the suggestion is gone');
select lives_ok(
  format($q$insert into label_suggestions (wine_id, cellar_id, status, source, match)
            values (%L, %L, 'rejected', 'https://shop.example/bad', 'exact')$q$,
         current_setting('test.wine'), current_setting('test.a')),
  'a rejected suggestion keeps only its link');

select * from finish();
rollback;
