-- =====================================================================
-- Label photos are stored whole, once, with the frame the app shows in the
-- name (row 124): an AI client may also add `web-<uuid>-f<l>-<t>-<r>-<b>.webp`,
-- so the user can move the frame later (also wider). Nothing else, no deletes.
-- =====================================================================

drop policy "labels: editors insert" on storage.objects;
create policy "labels: editors insert"
  on storage.objects for insert to authenticated
  with check (
    bucket_id = 'labels'
    and public.is_cellar_editor(((storage.foldername(name))[1])::uuid)
    and ((auth.jwt() ->> 'client_id') is null
      or storage.filename(name) ~ '^web-[0-9a-f-]{36}(-f[0-9]{1,4}-[0-9]{1,4}-[0-9]{1,4}-[0-9]{1,4})?\.webp$')
  );
