-- =====================================================================
-- A friend no longer reads the cellar's drinking history (what was drunk,
-- when, where, and the tasting notes). It is too personal to share with
-- friends, so the site doesn't show it, and the database must not hand it
-- out either. Only the cellar's own members read their tastings.
-- Friends still see the bottles, the wines and the ratings (the scores).
-- The view link (shared_cellar) never returned history (migration 27).
-- =====================================================================

drop policy "tastings: members and friends read" on public.tastings;

create policy "tastings: members read" on public.tastings
  for select to authenticated
  using (public.is_cellar_member(cellar_id));
