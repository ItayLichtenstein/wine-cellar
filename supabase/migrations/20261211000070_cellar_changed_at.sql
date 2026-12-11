-- =====================================================================
-- Catch up after the app was in the background (user report, 11 Dec).
--
-- Live sync (migration 55) only reaches a screen while its connection is
-- open. A phone closes it as soon as the app goes to the background, so a
-- change made then (the AI adding bottles while the user is in the chat
-- app) was never seen: back in the app, the fridge showed the old data.
--
-- Now each cellar keeps one timestamp of its last change, set by the same
-- trigger that announces changes, and every announcement carries it. When
-- the app comes back to the screen it reads only this timestamp (a few
-- bytes) and reloads the page only if the cellar changed since the last
-- version it knows. No new table and no copy of any data.
-- =====================================================================

alter table public.cellars
  add column changed_at timestamptz not null default now();

create or replace function public.announce_cellar_change()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_row     record := case when tg_op = 'DELETE' then old else new end;
  v_session text := auth.jwt() ->> 'session_id';
begin
  -- now() is the transaction's start time, so adding 6 bottles at once
  -- writes the cellar row once, and the time never moves backwards.
  update public.cellars
     set changed_at = now()
   where id = v_row.cellar_id
     and changed_at < now();

  perform realtime.send(
    jsonb_build_object(
      'table', tg_table_name,
      -- 16 hex characters of SHA-256: enough to tell sessions apart, and
      -- says nothing about the session itself. Null for changes without a
      -- user session (scheduled jobs, the service key).
      'by', left(encode(sha256(convert_to(v_session, 'UTF8')), 'hex'), 16),
      -- The cellar's new changed_at, so an open screen knows it is current.
      'at', now()
    ),
    'change',
    'cellar:' || v_row.cellar_id,
    true
  );
  return null;
end;
$$;

revoke execute on function public.announce_cellar_change() from public, anon, authenticated;
