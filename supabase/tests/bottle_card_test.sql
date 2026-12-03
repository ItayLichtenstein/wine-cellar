-- =====================================================================
-- bottle_card (migration 57): the whole bottle card in one request, read
-- through the usual RLS. The owner sees everything, a friend sees it
-- read-only and without the price, a stranger gets null. Rolled back.
-- =====================================================================
begin;
create extension if not exists pgtap with schema extensions;
select plan(10);

create function pg_temp.login_as(p_user uuid) returns void language sql as $$
  select set_config('role', 'authenticated', true),
         set_config('request.jwt.claims', json_build_object('sub', p_user)::text, true);
$$;

insert into auth.users (id, email, raw_user_meta_data) values
  ('eeeeeeee-0000-0000-0000-00000000000a', 'a@example.com', '{"full_name":"Owner"}'),
  ('eeeeeeee-0000-0000-0000-00000000000b', 'b@example.com', '{"full_name":"Friend"}'),
  ('eeeeeeee-0000-0000-0000-00000000000c', 'c@example.com', '{"full_name":"Stranger"}');
select set_config('test.a', (select cellar_id::text from cellar_members where user_id = 'eeeeeeee-0000-0000-0000-00000000000a'), true);
select set_config('test.b', (select cellar_id::text from cellar_members where user_id = 'eeeeeeee-0000-0000-0000-00000000000b'), true);
-- A shares its cellar with B, without prices.
insert into friend_links (owner_cellar_id, friend_cellar_id) values (current_setting('test.a')::uuid, current_setting('test.b')::uuid);

insert into wines (cellar_id, winery, name) values (current_setting('test.a')::uuid, 'Yatir', 'Forest');
insert into wine_vintages (cellar_id, wine_id, year)
select current_setting('test.a')::uuid, id, y from wines, (values (2018), (2019)) t(y) where cellar_id = current_setting('test.a')::uuid;
insert into bottles (cellar_id, vintage_id, status, note)
select current_setting('test.a')::uuid, id, 'unplaced', 'gift from dad' from wine_vintages where cellar_id = current_setting('test.a')::uuid;
select set_config('test.bottle', (select b.id::text from bottles b join wine_vintages v on v.id = b.vintage_id where v.year = 2019 and b.cellar_id = current_setting('test.a')::uuid), true);
insert into bottle_prices (bottle_id, cellar_id, paid, regular) values (current_setting('test.bottle')::uuid, current_setting('test.a')::uuid, 90, 110);
insert into critic_scores (vintage_id, cellar_id, critic, score)
select id, current_setting('test.a')::uuid, 'Suckling', 93 from wine_vintages where year = 2019 and cellar_id = current_setting('test.a')::uuid;
insert into ratings (cellar_id, wine_id, vintage_id, score)
select current_setting('test.a')::uuid, wine_id, id, 4.5 from wine_vintages where year = 2019 and cellar_id = current_setting('test.a')::uuid;

select pg_temp.login_as('eeeeeeee-0000-0000-0000-00000000000a');
select set_config('test.card', bottle_card(current_setting('test.bottle')::uuid)::text, true);
select is(current_setting('test.card')::jsonb #>> '{wine,winery}', 'Yatir', 'the owner gets the wine');
select is((current_setting('test.card')::jsonb #>> '{bottle,price,paid}')::numeric, 90::numeric, 'the owner sees the price');
select is(current_setting('test.card')::jsonb #>> '{vintage,critics,0,score}', '93', 'the critics come with the vintage');
select is(jsonb_array_length(current_setting('test.card')::jsonb -> 'years'), 2, 'both bottles of the wine are listed');
select is((current_setting('test.card')::jsonb ->> 'can_edit')::boolean, true, 'the owner can edit');

select pg_temp.login_as('eeeeeeee-0000-0000-0000-00000000000b');
select set_config('test.card', bottle_card(current_setting('test.bottle')::uuid)::text, true);
select is((current_setting('test.card')::jsonb ->> 'is_friend')::boolean, true, 'a friend gets the card, marked as a friend');
select is((current_setting('test.card')::jsonb ->> 'can_edit')::boolean, false, 'a friend cannot edit');
select is(current_setting('test.card')::jsonb #> '{bottle,price}', 'null'::jsonb, 'a friend without prices sees no price');

select pg_temp.login_as('eeeeeeee-0000-0000-0000-00000000000c');
select is(bottle_card(current_setting('test.bottle')::uuid), null, 'a stranger gets nothing');

select set_config('role', 'anon', true);
select throws_ok(format('select public.bottle_card(%L)', current_setting('test.bottle')), '42501', null, 'anon cannot call it');

select * from finish();
rollback;
