-- =====================================================================
-- Label photos keep their uncut original (row 124): an AI client may also
-- add `web-<uuid>-orig.webp` (the whole photo) and name the cut photo
-- `web-<uuid>-f<l>-<t>-<r>-<b>.webp` (where the cut sits in the original),
-- so the user can widen a cut by hand. Still nothing else, and no deletes.
-- =====================================================================

drop policy "labels: editors insert" on storage.objects;
create policy "labels: editors insert"
  on storage.objects for insert to authenticated
  with check (
    bucket_id = 'labels'
    and public.is_cellar_editor(((storage.foldername(name))[1])::uuid)
    and ((auth.jwt() ->> 'client_id') is null
      or storage.filename(name) ~ '^web-[0-9a-f-]{36}(-orig|-f[0-9]{1,4}-[0-9]{1,4}-[0-9]{1,4}-[0-9]{1,4})?\.webp$')
  );
