-- Row 81: a bottle imported as drunk (CSV) had no tasting, so it never
-- showed in the history, in the app or for the AI ("what did I drink last
-- month?"). The import now writes the tasting, undoing an import removes it,
-- and bottles already imported as drunk get theirs.

create or replace function public.import_cellar(p_source text, p_file_hash text, p_bottles jsonb)
returns jsonb
language plpgsql
security invoker
set search_path = ''
as $$
declare
  v_cellar  uuid := public.my_cellar_id();
  v_import  uuid;
  b         jsonb;
  v_wine    uuid;
  v_vintage uuid;
  v_bottle  uuid;
  v_year    int;
  v_wines   int := 0;
  v_count   int := 0;
begin
  if v_cellar is null or not public.is_cellar_editor(v_cellar) then
    raise exception 'not allowed' using errcode = 'insufficient_privilege';
  end if;
  if jsonb_typeof(p_bottles) <> 'array' or jsonb_array_length(p_bottles) not between 1 and 2000 then
    raise exception 'between 1 and 2000 bottles' using errcode = '22023';
  end if;

  insert into public.imports (cellar_id, source, file_hash)
  values (v_cellar, p_source, p_file_hash)
  returning id into v_import;

  for b in select value from jsonb_array_elements(p_bottles) loop
    select w.id into v_wine
    from public.wines w
    where w.cellar_id = v_cellar
      and lower(w.winery) = lower(b ->> 'winery')
      and lower(w.name) = lower(b ->> 'name');

    if v_wine is null then
      insert into public.wines (cellar_id, winery, name, type, grape, country, region, kosher, body, import_id)
      values (
        v_cellar, b ->> 'winery', b ->> 'name',
        coalesce((b ->> 'type')::public.wine_type, 'red'),
        b ->> 'grape', b ->> 'country', b ->> 'region',
        coalesce((b ->> 'kosher')::public.kosher_status, 'unknown'),
        (b ->> 'body')::public.wine_body,
        v_import
      )
      returning id into v_wine;
      v_wines := v_wines + 1;
    end if;

    v_year := (b ->> 'year')::int;
    select v.id into v_vintage
    from public.wine_vintages v
    where v.wine_id = v_wine and v.year is not distinct from v_year;

    if v_vintage is null then
      insert into public.wine_vintages (wine_id, cellar_id, year, drink_from, drink_to, peak_from, peak_to, alcohol, import_id)
      values (
        v_wine, v_cellar, v_year,
        (b ->> 'drink_from')::int, (b ->> 'drink_to')::int,
        (b ->> 'peak_from')::int, (b ->> 'peak_to')::int,
        (b ->> 'alcohol')::numeric, v_import
      )
      returning id into v_vintage;
    end if;

    insert into public.bottles (cellar_id, vintage_id, status, added_on, consumed_on, note, link_url, import_id)
    values (
      v_cellar, v_vintage,
      coalesce((b ->> 'status')::public.bottle_status, 'unplaced'),
      coalesce((b ->> 'added_on')::date, current_date),
      (b ->> 'consumed_on')::date,
      b ->> 'note', b ->> 'link_url', v_import
    )
    returning id into v_bottle;

    -- A drunk bottle gets its tasting, like drinking it in the app does,
    -- so it shows in the history (the app's and the AI's).
    if b ->> 'status' = 'consumed' then
      insert into public.tastings (cellar_id, wine_id, vintage_id, bottle_id, tasted_on)
      values (v_cellar, v_wine, v_vintage, v_bottle,
              coalesce((b ->> 'consumed_on')::date, (b ->> 'added_on')::date, current_date));
    end if;

    if b ->> 'paid' is not null or b ->> 'regular' is not null or (b ->> 'is_gift')::boolean then
      insert into public.bottle_prices (bottle_id, cellar_id, paid, regular, is_gift)
      values (v_bottle, v_cellar, (b ->> 'paid')::numeric, (b ->> 'regular')::numeric, coalesce((b ->> 'is_gift')::boolean, false));
    end if;

    v_count := v_count + 1;
  end loop;

  update public.imports set wines = v_wines, bottles = v_count where id = v_import;
  return jsonb_build_object('import_id', v_import, 'wines', v_wines, 'bottles', v_count);
end;
$$;


create or replace function public.undo_last_import()
returns int
language plpgsql
security invoker
set search_path = ''
as $$
declare
  v_cellar uuid := public.my_cellar_id();
  v_import uuid;
  v_count  int;
begin
  if v_cellar is null or not public.is_cellar_editor(v_cellar) then
    raise exception 'not allowed' using errcode = 'insufficient_privilege';
  end if;

  select i.id into v_import
  from public.imports i
  where i.cellar_id = v_cellar and i.undone_at is null and i.created_at > now() - interval '7 days'
  order by i.created_at desc
  limit 1;
  if v_import is null then
    raise exception 'nothing to undo' using errcode = 'P0002';
  end if;

  -- Their tastings go too (deleting a bottle would only unlink its tasting,
  -- leaving it in the history as if drunk outside the cellar).
  delete from public.tastings t
  using public.bottles x
  where x.id = t.bottle_id and x.import_id = v_import and x.cellar_id = v_cellar;
  delete from public.bottles where import_id = v_import and cellar_id = v_cellar;
  get diagnostics v_count = row_count;
  delete from public.wine_vintages v
  where v.import_id = v_import and v.cellar_id = v_cellar
    and not exists (select 1 from public.bottles x where x.vintage_id = v.id);
  delete from public.wines w
  where w.import_id = v_import and w.cellar_id = v_cellar
    and not exists (select 1 from public.wine_vintages x where x.wine_id = w.id);
  update public.imports set undone_at = now() where id = v_import;
  return v_count;
end;
$$;

-- Bottles already imported as drunk, with no tasting yet.
insert into public.tastings (cellar_id, wine_id, vintage_id, bottle_id, tasted_on)
select b.cellar_id, v.wine_id, b.vintage_id, b.id, coalesce(b.consumed_on, b.added_on)
from public.bottles b
join public.wine_vintages v on v.id = b.vintage_id
where b.status = 'consumed'
  and b.import_id is not null
  and not exists (select 1 from public.tastings t where t.bottle_id = b.id);
