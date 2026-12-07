-- =====================================================================
-- An AI's changes (decided drafts) are kept 7 days, not 30 (owner's call,
-- 7 Dec 2026): undo is for the days right after a change, and the old rows
-- were about a third of all user data. Same trigger as migration 42, only
-- the window changes; rows already older than 7 days are cleared now.
-- Waiting drafts are never touched.
-- =====================================================================

create or replace function public.tidy_drafts()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  delete from public.drafts
   where cellar_id = new.cellar_id
     and status <> 'pending'
     and coalesce(decided_at, created_at) < now() - interval '7 days';
  delete from public.drafts
   where id in (
     select id from public.drafts
      where cellar_id = new.cellar_id and status <> 'pending'
      order by coalesce(decided_at, created_at) desc
      offset 200
   );
  return null;
end;
$$;
revoke execute on function public.tidy_drafts() from public, anon, authenticated;

delete from public.drafts
 where status <> 'pending'
   and coalesce(decided_at, created_at) < now() - interval '7 days';
