-- =====================================================================
-- A level of a pile has numbered places, just like a row.
-- Until now a pile only knew how many bottles lie in each level, so nobody
-- could say "in the middle": not the site (it drew them in any order) and not
-- an AI. One rule for both kinds now: a bottle in a zone has a slot from 1 to
-- the zone's capacity, and no two share one. The kind only says how the zone
-- is drawn (a pile's levels lie in the grooves of each other).
-- A bottle put in a pile without a slot takes the first free one, so the
-- site's older version and older undo records keep working.
-- =====================================================================

create or replace function public.check_bottle_placement()
returns trigger
language plpgsql
set search_path = ''
as $$
declare
  v_kind     public.zone_kind;
  v_capacity int;
begin
  if new.zone_id is null then
    return new;
  end if;

  select kind, capacity into v_kind, v_capacity
  from public.shelf_zones where id = new.zone_id;

  if v_kind = 'stack' and new.slot is null then
    select min(n) into new.slot
      from generate_series(1, v_capacity) n
     where not exists (select 1 from public.bottles where zone_id = new.zone_id and slot = n and id <> new.id);
    if new.slot is null then
      raise exception 'stack is full (capacity %)', v_capacity
        using errcode = 'check_violation';
    end if;
  end if;

  -- A zone this user cannot see has no capacity here: refused as well.
  if new.slot is null or new.slot > coalesce(v_capacity, 0) then
    raise exception 'slot % is outside this zone (capacity %)', new.slot, v_capacity
      using errcode = 'check_violation';
  end if;

  return new;
end;
$$;

-- A bottle leaves only when its place is gone. A row that becomes a pile's
-- level (or the other way round) keeps its bottles where they are.
create or replace function public.unplace_bottles_of_zone()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  if tg_op = 'DELETE' then
    update public.bottles
       set status = 'unplaced', zone_id = null, slot = null
     where zone_id = old.id;
    return old;
  end if;

  update public.bottles
     set status = 'unplaced', zone_id = null, slot = null
   where zone_id = new.id and slot > new.capacity;
  return new;
end;
$$;

-- The bottles already in piles get their numbers, in the order they came in.
update public.bottles b
   set slot = o.n
  from (select b2.id, row_number() over (partition by b2.zone_id order by b2.added_on, b2.created_at, b2.id) n
          from public.bottles b2 join public.shelf_zones z on z.id = b2.zone_id
         where z.kind = 'stack') o
 where b.id = o.id and b.slot is null;
