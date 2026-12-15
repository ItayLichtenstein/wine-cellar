-- =====================================================================
-- Moving several bottles at once, as an action of its own.
-- Migration 72 swapped rows through update_fridge(), so its undo record held
-- the whole fridge: undoing the swap would also have taken back any later
-- change to the shelves. Now:
-- 1. move_bottles() moves a list of bottles in one step, from anywhere (also
--    from outside the fridge) to any place, and its undo is the same call
--    with the old places. The shelves are never touched.
-- 2. Undoing a change to the shelves is refused when they were changed again
--    since, or when bottles would have to leave the fridge.
-- undo_ai_change is copied from 72 with only the 'fridge' branches changed.
-- =====================================================================

-- p_moves: [{ "bottle": "<id>", "zone": "<id>" or null (outside), "slot": 2 or null }]
create function public.move_bottles(p_moves jsonb)
returns void
language plpgsql
security invoker
set search_path = ''
as $$
declare
  v_ids uuid[];
  m jsonb;
begin
  if jsonb_typeof(p_moves) is distinct from 'array' or jsonb_array_length(p_moves) not between 1 and 100 then
    raise exception 'bad moves' using errcode = 'check_violation';
  end if;
  select array_agg(distinct (x ->> 'bottle')::uuid) into v_ids from jsonb_array_elements(p_moves) x;
  -- All are lifted first, so they never compete with each other for a place.
  -- A bottle that is gone, drunk, not the user's or listed twice stops the whole step.
  update public.bottles set status = 'unplaced', zone_id = null, slot = null
   where id = any (v_ids) and status <> 'consumed';
  if not found or (select count(*) from public.bottles where id = any (v_ids) and status = 'unplaced') <> jsonb_array_length(p_moves) then
    raise exception 'a bottle cannot be moved' using errcode = 'check_violation';
  end if;
  for m in select * from jsonb_array_elements(p_moves) loop
    continue when m ->> 'zone' is null;
    update public.bottles set status = 'stored', zone_id = (m ->> 'zone')::uuid, slot = (m ->> 'slot')::int
     where id = (m ->> 'bottle')::uuid;
  end loop;
end;
$$;
revoke execute on function public.move_bottles(jsonb) from public, anon;
grant  execute on function public.move_bottles(jsonb) to authenticated;

-- A fridge's shelves in one line ("1.1 row 6, 2.1 stack 5, ..."), to tell whether they changed.
create function public.fridge_shape(p_fridge_id uuid)
returns text
language sql
stable
security invoker
set search_path = ''
as $$
  select string_agg(s.position || '.' || z.position || ' ' || z.kind || ' ' || z.capacity, ', ' order by s.position, z.position)
    from public.shelves s join public.shelf_zones z on z.shelf_id = s.id
   where s.fridge_id = p_fridge_id;
$$;
revoke execute on function public.fridge_shape(uuid) from public, anon;
grant  execute on function public.fridge_shape(uuid) to authenticated;

create or replace function public.undo_ai_change(p_draft_id uuid)
returns void
language plpgsql
security invoker
set search_path = ''
as $$
declare
  d public.drafts;
  u jsonb;
  b public.bottles;
  v_stored int;
begin
  select * into d from public.drafts where id = p_draft_id and applied_by_ai and undone_at is null for update;
  if not found then
    raise exception 'nothing to undo' using errcode = 'no_data_found';
  end if;
  u := d.undo;

  if d.kind = 'add_bottles' then
    delete from public.bottles
     where cellar_id = d.cellar_id and status <> 'consumed'
       and id in (select jsonb_array_elements_text(u -> 'bottles')::uuid);

  elsif d.kind = 'move' then
    perform public.move_bottle((u ->> 'bottle')::uuid, (u ->> 'zone_id')::uuid, (u ->> 'slot')::int);

  elsif d.kind = 'drink' then
    delete from public.tastings where id = (u ->> 'tasting')::uuid and cellar_id = d.cellar_id;
    update public.bottles
       set status = (u ->> 'status')::public.bottle_status, zone_id = (u ->> 'zone_id')::uuid,
           slot = (u ->> 'slot')::int, consumed_on = null
     where id = (u ->> 'bottle')::uuid and cellar_id = d.cellar_id and status = 'consumed';
    if not found then
      raise exception 'cannot undo' using errcode = 'check_violation';
    end if;

  elsif d.kind = 'delete' then
    b := jsonb_populate_record(null::public.bottles, u -> 'bottle');
    if b.cellar_id <> d.cellar_id then
      raise exception 'cannot undo' using errcode = 'check_violation';
    end if;
    begin
      insert into public.bottles select b.*;
    exception when unique_violation then
      -- Its place was taken in the meantime: back, but outside the fridge.
      b.status := 'unplaced'; b.zone_id := null; b.slot := null;
      insert into public.bottles select b.*;
    end;
    if jsonb_typeof(u -> 'price') = 'object' and (u -> 'price' ->> 'bottle_id') is not null then
      insert into public.bottle_prices select (jsonb_populate_record(null::public.bottle_prices, u -> 'price')).*;
    end if;

  elsif d.kind = 'edit' then
    -- Kosher, shape, alcohol and notes exist only in undo records from migration 47 on, the body from 48.
    -- The winery and name exist only in undo records from migration 64 on.
    update public.wines set winery = coalesce(u -> 'wine' ->> 'winery', winery), name = coalesce(u -> 'wine' ->> 'name', name),
           type = (u -> 'wine' ->> 'type')::public.wine_type, grape = u -> 'wine' ->> 'grape',
           country = u -> 'wine' ->> 'country', region = u -> 'wine' ->> 'region',
           kosher = coalesce((u -> 'wine' ->> 'kosher')::public.kosher_status, kosher),
           shape = coalesce((u -> 'wine' ->> 'shape')::public.bottle_shape, shape),
           body = case when u -> 'wine' ? 'body' then (u -> 'wine' ->> 'body')::public.wine_body else body end
     where id = (u -> 'wine' ->> 'id')::uuid and cellar_id = d.cellar_id;
    update public.wine_vintages set drink_from = (u -> 'vintage' ->> 'drink_from')::int, drink_to = (u -> 'vintage' ->> 'drink_to')::int,
           peak_from = (u -> 'vintage' ->> 'peak_from')::int, peak_to = (u -> 'vintage' ->> 'peak_to')::int,
           alcohol = case when u -> 'vintage' ? 'alcohol' then (u -> 'vintage' ->> 'alcohol')::numeric else alcohol end
     where id = (u -> 'vintage' ->> 'id')::uuid and cellar_id = d.cellar_id;
    -- A corrected vintage exists only in undo records from migration 72 on.
    if u -> 'year' ? 'vintage' then
      update public.bottles set vintage_id = (u -> 'year' ->> 'vintage')::uuid
       where id in (select jsonb_array_elements_text(u -> 'bottles')::uuid)
         and vintage_id = (u -> 'vintage' ->> 'id')::uuid and cellar_id = d.cellar_id;
    elsif u -> 'year' ? 'was' then
      update public.wine_vintages set year = (u -> 'year' ->> 'was')::int
       where id = (u -> 'vintage' ->> 'id')::uuid and cellar_id = d.cellar_id;
    end if;
    -- The link exists only in undo records from migration 50 on, the size from 62.
    update public.bottles x set note = n ->> 'note',
           link_url = case when n ? 'link_url' then n ->> 'link_url' else x.link_url end,
           size = case when n ? 'size' then (n ->> 'size')::public.bottle_size else x.size end
      from jsonb_array_elements(coalesce(u -> 'notes', '[]')) n
     where x.id = (n ->> 'id')::uuid and x.cellar_id = d.cellar_id;
    -- Prices: back to what they were (no row before = no price).
    delete from public.bottle_prices
     where cellar_id = d.cellar_id and bottle_id in (select jsonb_array_elements_text(u -> 'bottles')::uuid);
    insert into public.bottle_prices
    select (jsonb_populate_record(null::public.bottle_prices, p)).*
      from jsonb_array_elements(coalesce(u -> 'prices', '[]')) p
     where (p ->> 'cellar_id')::uuid = d.cellar_id
       and exists (select 1 from public.bottles x where x.id = (p ->> 'bottle_id')::uuid);

  elsif d.kind = 'wishlist' and u ? 'removed' then
    -- A wish the AI removed: back, as it was.
    insert into public.wishlist_items
    select (jsonb_populate_record(null::public.wishlist_items, u -> 'removed')).*
     where (u -> 'removed' ->> 'cellar_id')::uuid = d.cellar_id
    on conflict (id) do nothing;

  elsif d.kind = 'wishlist' then
    delete from public.wishlist_items where id = (u ->> 'item')::uuid and cellar_id = d.cellar_id;

  elsif d.kind = 'taste' and u ? 'edited' then
    -- A past tasting the AI corrected: its date, place and notes, and the household score.
    update public.tastings set tasted_on = (u -> 'edited' ->> 'tasted_on')::date, place = u -> 'edited' ->> 'place', notes = u -> 'edited' ->> 'notes'
     where id = (u -> 'edited' ->> 'id')::uuid and cellar_id = d.cellar_id;
    if not found then
      raise exception 'cannot undo' using errcode = 'check_violation';
    end if;
    if u -> 'edited' ? 'score' then
      delete from public.ratings
       where cellar_id = d.cellar_id and wine_id = (u -> 'edited' ->> 'wine_id')::uuid
         and vintage_id is not distinct from (u -> 'edited' ->> 'vintage_id')::uuid and rater_id is null;
      if u -> 'edited' ->> 'score' is not null then
        perform public.set_rating((u -> 'edited' ->> 'wine_id')::uuid, (u -> 'edited' ->> 'score')::numeric, (u -> 'edited' ->> 'vintage_id')::uuid);
      end if;
    end if;

  elsif d.kind = 'taste' then
    delete from public.tastings where id = (u ->> 'tasting')::uuid and cellar_id = d.cellar_id;

  elsif d.kind = 'fridge' and u ? 'created' then
    -- A fridge the AI made: removed again, but only while it is empty
    -- (bottles already in it stay, and the user deletes it on the site).
    if exists (select 1 from public.bottles b2
                 join public.shelf_zones z on z.id = b2.zone_id
                 join public.shelves s on s.id = z.shelf_id
                where s.fridge_id = (u ->> 'created')::uuid and b2.status = 'stored') then
      raise exception 'cannot undo' using errcode = 'check_violation';
    end if;
    delete from public.fridges where id = (u ->> 'created')::uuid and cellar_id = d.cellar_id;
    if not found then
      raise exception 'cannot undo' using errcode = 'check_violation';
    end if;

  elsif d.kind = 'fridge' and u ? 'moves' then
    -- Bottles that traded places: only they go back, the shelves stay as they are now.
    perform public.move_bottles(u -> 'moves');

  elsif d.kind = 'fridge' and d.payload ? 'moved' then
    -- Logged on 15 Dec 2026 with the whole fridge: undoing it would also take back later changes to the shelves.
    raise exception 'cannot undo' using errcode = 'check_violation';

  elsif d.kind = 'fridge' then
    if not exists (select 1 from public.fridges where id = (u ->> 'fridge')::uuid and cellar_id = d.cellar_id) then
      raise exception 'cannot undo' using errcode = 'check_violation';
    end if;
    -- The shelves were changed again since (on the site, say): never over that.
    if u ? 'after' and u ->> 'after' is distinct from public.fridge_shape((u ->> 'fridge')::uuid) then
      raise exception 'cannot undo' using errcode = 'check_violation';
    end if;
    select count(*) into v_stored from public.bottles x
      join public.shelf_zones z on z.id = x.zone_id join public.shelves s on s.id = z.shelf_id
     where s.fridge_id = (u ->> 'fridge')::uuid;
    perform public.update_fridge((u ->> 'fridge')::uuid, u ->> 'name', u -> 'shelves', u ->> 'brand', u ->> 'model', u -> 'places');
    -- Nor when bottles put in since would have no place and leave the fridge.
    if (select count(*) from public.bottles x
          join public.shelf_zones z on z.id = x.zone_id join public.shelves s on s.id = z.shelf_id
         where s.fridge_id = (u ->> 'fridge')::uuid) < v_stored then
      raise exception 'cannot undo' using errcode = 'check_violation';
    end if;

  elsif d.kind = 'label' then
    -- Back to the photo before (or none); the wines check keeps the path in the cellar's folder.
    update public.wines set label_image_path = u ->> 'path', label_thumb = u ->> 'thumb'
     where id = (u ->> 'wine')::uuid and cellar_id = d.cellar_id;
    if not found then
      raise exception 'cannot undo' using errcode = 'check_violation';
    end if;
  end if;

  update public.drafts set undone_at = now() where id = p_draft_id;
end;
$$;
