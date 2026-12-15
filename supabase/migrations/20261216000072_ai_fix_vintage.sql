-- =====================================================================
-- Two gaps a user met while filling a fridge with ChatGPT:
-- 1. ai_edit_wine can correct the vintage ('year', null = no vintage). A
--    bottle added without a year could not get one later from the chat.
-- 2. undo_ai_change puts the bottles back when the AI rearranged a shelf or
--    moved a whole row: the undo record may hold 'places' (update_fridge's
--    p_places, migration 71).
-- Both functions are copied from 64 with only these additions.
-- =====================================================================

create or replace function public.ai_edit_wine(p_vintage_id uuid, p_bottle_ids uuid[], p_changes jsonb)
returns jsonb
language plpgsql
security invoker
set search_path = ''
as $$
declare
  v public.wine_vintages;
  w public.wines;
  v_prices jsonb;
  v_notes jsonb;
  v_year jsonb;
  v_new_year int;
  v_target uuid;
begin
  if jsonb_typeof(p_changes) is distinct from 'object' then
    raise exception 'changes must be an object' using errcode = 'check_violation';
  end if;
  select * into v from public.wine_vintages where id = p_vintage_id;
  if not found then
    raise exception 'wine not found' using errcode = 'no_data_found';
  end if;
  select * into w from public.wines where id = v.wine_id;
  select coalesce(jsonb_agg(to_jsonb(p)), '[]') into v_prices
    from public.bottle_prices p where p.bottle_id = any (coalesce(p_bottle_ids, '{}'));
  select coalesce(jsonb_agg(jsonb_build_object('id', b.id, 'note', b.note, 'link_url', b.link_url, 'size', b.size)), '[]') into v_notes
    from public.bottles b where b.id = any (coalesce(p_bottle_ids, '{}')) and b.vintage_id = v.id;

  if p_changes ?| array['winery', 'name', 'type', 'grape', 'country', 'region', 'kosher', 'shape', 'body'] then
    update public.wines set
      winery  = case when p_changes ? 'winery' and trim(p_changes ->> 'winery') <> '' then trim(p_changes ->> 'winery') else winery end,
      name    = case when p_changes ? 'name' and trim(p_changes ->> 'name') <> '' then trim(p_changes ->> 'name') else name end,
      type    = case when p_changes ? 'type' then (p_changes ->> 'type')::public.wine_type else type end,
      grape   = case when p_changes ? 'grape' then nullif(trim(p_changes ->> 'grape'), '') else grape end,
      country = case when p_changes ? 'country' then nullif(trim(p_changes ->> 'country'), '') else country end,
      region  = case when p_changes ? 'region' then nullif(trim(p_changes ->> 'region'), '') else region end,
      kosher  = case when p_changes ? 'kosher' then (p_changes ->> 'kosher')::public.kosher_status else kosher end,
      shape   = case when p_changes ? 'shape' then (p_changes ->> 'shape')::public.bottle_shape else shape end,
      body    = case when p_changes ? 'body' then (p_changes ->> 'body')::public.wine_body else body end
     where id = w.id;
    if not found then
      raise exception 'not allowed' using errcode = 'insufficient_privilege';
    end if;
  end if;
  -- The vintage corrected. When these are all its bottles (drunk ones
  -- included) and that year is not there yet, the vintage itself gets the
  -- year and keeps its ratings and tastings; otherwise the bottles move to
  -- that year's vintage (found, or made with the same drinking window).
  v_new_year := (p_changes ->> 'year')::int;
  if p_changes ? 'year' and v_new_year is distinct from v.year then
    select id into v_target from public.wine_vintages
     where wine_id = v.wine_id and year is not distinct from v_new_year;
    if v_target is null and not exists (
         select 1 from public.bottles b
          where b.vintage_id = v.id and not (b.id = any (coalesce(p_bottle_ids, '{}')))) then
      update public.wine_vintages set year = v_new_year where id = v.id;
      if not found then
        raise exception 'not allowed' using errcode = 'insufficient_privilege';
      end if;
      v_year := jsonb_build_object('was', v.year);
    else
      if v_target is null then
        insert into public.wine_vintages (wine_id, cellar_id, year, drink_from, drink_to, peak_from, peak_to, alcohol)
        values (v.wine_id, v.cellar_id, v_new_year, v.drink_from, v.drink_to, v.peak_from, v.peak_to, v.alcohol)
        returning id into v_target;
      end if;
      update public.bottles set vintage_id = v_target
       where id = any (coalesce(p_bottle_ids, '{}')) and vintage_id = v.id;
      if not found then
        raise exception 'not allowed' using errcode = 'insufficient_privilege';
      end if;
      v_year := jsonb_build_object('vintage', v.id);
      -- The rest of the changes are for the vintage the bottles are in now.
      select * into v from public.wine_vintages where id = v_target;
    end if;
  end if;
  if p_changes ?| array['drink_from', 'drink_to', 'peak_from', 'peak_to', 'alcohol'] then
    update public.wine_vintages set
      drink_from = case when p_changes ? 'drink_from' then (p_changes ->> 'drink_from')::int else drink_from end,
      drink_to   = case when p_changes ? 'drink_to' then (p_changes ->> 'drink_to')::int else drink_to end,
      peak_from  = case when p_changes ? 'peak_from' then (p_changes ->> 'peak_from')::int else peak_from end,
      peak_to    = case when p_changes ? 'peak_to' then (p_changes ->> 'peak_to')::int else peak_to end,
      alcohol    = case when p_changes ? 'alcohol' then (p_changes ->> 'alcohol')::numeric else alcohol end
     where id = v.id;
    if not found then
      raise exception 'not allowed' using errcode = 'insufficient_privilege';
    end if;
  end if;
  if p_changes ? 'price' then
    insert into public.bottle_prices (bottle_id, cellar_id, paid)
    select b.id, b.cellar_id, (p_changes ->> 'price')::numeric
      from public.bottles b where b.id = any (coalesce(p_bottle_ids, '{}')) and b.vintage_id = v.id
    on conflict (bottle_id) do update set paid = excluded.paid;
  end if;
  if p_changes ? 'note' then
    update public.bottles set note = nullif(trim(p_changes ->> 'note'), '')
     where id = any (coalesce(p_bottle_ids, '{}')) and vintage_id = v.id;
  end if;
  -- Empty clears it (a regular bottle that says nothing about its size).
  if p_changes ? 'size' then
    update public.bottles set size = nullif(p_changes ->> 'size', '')::public.bottle_size
     where id = any (coalesce(p_bottle_ids, '{}')) and vintage_id = v.id;
  end if;
  -- The column's own checks (http(s) only, up to 2048 characters) still apply.
  if p_changes ? 'link_url' then
    update public.bottles set link_url = nullif(trim(p_changes ->> 'link_url'), '')
     where id = any (coalesce(p_bottle_ids, '{}')) and vintage_id = v.id;
  end if;

  return jsonb_build_object(
    'wine', jsonb_build_object('id', w.id, 'winery', w.winery, 'name', w.name, 'type', w.type, 'grape', w.grape, 'country', w.country, 'region', w.region, 'kosher', w.kosher, 'shape', w.shape, 'body', w.body),
    'vintage', jsonb_build_object('id', v.id, 'drink_from', v.drink_from, 'drink_to', v.drink_to, 'peak_from', v.peak_from, 'peak_to', v.peak_to, 'alcohol', v.alcohol),
    'bottles', to_jsonb(coalesce(p_bottle_ids, '{}')),
    'prices', v_prices,
    'notes', v_notes)
    || case when v_year is null then '{}'::jsonb else jsonb_build_object('year', v_year) end;
end;
$$;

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

  elsif d.kind = 'fridge' then
    if not exists (select 1 from public.fridges where id = (u ->> 'fridge')::uuid and cellar_id = d.cellar_id) then
      raise exception 'cannot undo' using errcode = 'check_violation';
    end if;
    perform public.update_fridge((u ->> 'fridge')::uuid, u ->> 'name', u -> 'shelves', u ->> 'brand', u ->> 'model', u -> 'places');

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
