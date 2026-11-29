-- "Cheers!" pressed by mistake: a few seconds of "Undo" put the bottle back.
-- drink_bottle forgets where the bottle stood, so the app sends the place it
-- had before (status, zone, slot). Only within 10 minutes of the drink, only
-- for a bottle still marked as drunk. If the old place was taken meanwhile,
-- the bottle comes back outside the fridge. A score given in the same form
-- stays (it describes the wine, and is easy to change).
-- security invoker: RLS decides who may change bottles and delete tastings.

create function public.undo_drink(
  p_tasting_id uuid,
  p_status     public.bottle_status,
  p_zone_id    uuid default null,
  p_slot       int default null
)
returns void
language plpgsql
security invoker
set search_path = ''
as $$
declare
  v_tasting public.tastings;
  v_status  public.bottle_status := p_status;
  v_zone    uuid := p_zone_id;
  v_slot    int := p_slot;
begin
  select * into v_tasting from public.tastings
   where id = p_tasting_id and created_at > now() - interval '10 minutes';
  if not found or v_tasting.bottle_id is null or p_status = 'consumed' then
    raise exception 'cannot undo' using errcode = 'no_data_found';
  end if;

  if v_status <> 'stored' then
    v_zone := null;
    v_slot := null;
  elsif v_zone is null or exists (select 1 from public.bottles where zone_id = v_zone and slot is not distinct from v_slot) then
    v_status := 'unplaced';
    v_zone := null;
    v_slot := null;
  end if;

  update public.bottles
     set status = v_status, zone_id = v_zone, slot = v_slot, consumed_on = null
   where id = v_tasting.bottle_id and status = 'consumed';
  if not found then
    raise exception 'cannot undo' using errcode = 'no_data_found';
  end if;

  delete from public.tastings where id = v_tasting.id;
  if not found then
    raise exception 'cannot undo' using errcode = 'insufficient_privilege';
  end if;
end;
$$;

revoke execute on function public.undo_drink(uuid, public.bottle_status, uuid, int) from public, anon;
grant execute on function public.undo_drink(uuid, public.bottle_status, uuid, int) to authenticated;
