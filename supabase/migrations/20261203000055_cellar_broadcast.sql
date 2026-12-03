-- =====================================================================
-- Live sync, take 2 (rows 95–96): the database itself announces every
-- change, deletes included, on a private channel per cellar.
--
-- Before: the app listened to row changes (postgres_changes) filtered by
-- cellar_id. Supabase cannot filter deletes, so a filtered listener got
-- none at all, and a bottle deleted on one phone stayed on the other until
-- its next load. And a change by another household member that arrived
-- within 1.5s of your own refresh was skipped as if it were yours.
--
-- Now: a trigger on each cellar table sends one small message to the topic
-- 'cellar:<cellar id>' on insert, update and delete. The message holds only
-- the table name and a short hash of the session that made the change
-- (never row data), so the app can tell its own changes from anyone else's.
-- Only members of that cellar may receive it (policy on realtime.messages).
-- The page then re-reads its data through the normal RLS queries, as before.
-- =====================================================================

create function public.announce_cellar_change()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_row     record := case when tg_op = 'DELETE' then old else new end;
  v_session text := auth.jwt() ->> 'session_id';
begin
  perform realtime.send(
    jsonb_build_object(
      'table', tg_table_name,
      -- 16 hex characters of SHA-256: enough to tell sessions apart, and
      -- says nothing about the session itself. Null for changes without a
      -- user session (scheduled jobs, the service key).
      'by', left(encode(sha256(convert_to(v_session, 'UTF8')), 'hex'), 16)
    ),
    'change',
    'cellar:' || v_row.cellar_id,
    true
  );
  return null;
end;
$$;

revoke execute on function public.announce_cellar_change() from public, anon, authenticated;

do $$
declare
  t text;
begin
  foreach t in array array[
    'bottles', 'bottle_prices', 'wines', 'wine_vintages', 'critic_scores', 'ratings',
    'tastings', 'fridges', 'shelves', 'shelf_zones', 'cellar_members', 'wishlist_items', 'drafts'
  ] loop
    execute format(
      'create trigger announce_change after insert or update or delete on public.%I
         for each row execute function public.announce_cellar_change()', t);
    -- The app no longer listens to these tables' row changes.
    execute format('alter publication supabase_realtime drop table public.%I', t);
  end loop;
end;
$$;

-- Who may hear a cellar's channel: its own members, nobody else (friends
-- read the cellar but do not get its live updates, as before).
create policy "members hear their cellar's changes"
  on realtime.messages
  for select
  to authenticated
  using (
    realtime.messages.extension = 'broadcast'
    and realtime.messages.topic = realtime.topic()
    and realtime.topic() = 'cellar:' || (select public.my_cellar_id())
  );
