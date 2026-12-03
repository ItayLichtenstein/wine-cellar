-- =====================================================================
-- Label photos an AI found wait for the user's approval (row 107).
--
-- An AI's web photo used to replace the wine's label at once, and many were
-- wrong (a logo, a marketing photo, another wine). No wine app puts a web
-- image in the catalogue without someone approving it, so now the photo is
-- a suggestion: the user sees it (and how it looks in the fridge) on
-- /labels and approves or rejects it with one tap.
--
-- A rejected suggestion keeps only its link, so the AI does not offer the
-- same photo again. One pending suggestion per wine: a new one replaces it.
-- =====================================================================

create table public.label_suggestions (
  id uuid primary key default gen_random_uuid(),
  wine_id uuid not null references public.wines (id) on delete cascade,
  cellar_id uuid not null references public.cellars (id) on delete cascade,
  status text not null default 'pending' check (status in ('pending', 'rejected')),
  -- The photo in the cellar's own folder, like a web label (null once rejected).
  path text check (path is null or (char_length(path) <= 200 and path like cellar_id::text || '/web-%.webp')),
  -- The fridge thumbnail, the same format as wines.label_thumb.
  thumb text check (thumb is null
                    or (char_length(thumb) <= 40000
                        and (thumb like 'data:image/webp;base64,%' or thumb like 'data:image/jpeg;base64,%'))),
  source text not null check (char_length(source) <= 2000),
  match text not null check (match in ('exact', 'other_vintage', 'similar')),
  created_at timestamptz not null default now(),
  check (status = 'rejected' or path is not null)
);

create unique index label_suggestions_one_pending on public.label_suggestions (wine_id) where status = 'pending';
create index label_suggestions_cellar on public.label_suggestions (cellar_id);

alter table public.label_suggestions enable row level security;

create policy "members read their cellar's suggestions"
  on public.label_suggestions for select to authenticated
  using (public.is_cellar_member(cellar_id));

-- Only editors write, and only for a wine of the same cellar.
create policy "editors add suggestions"
  on public.label_suggestions for insert to authenticated
  with check (public.is_cellar_editor(cellar_id)
              and exists (select 1 from public.wines w where w.id = wine_id and w.cellar_id = label_suggestions.cellar_id));

create policy "editors change suggestions"
  on public.label_suggestions for update to authenticated
  using (public.is_cellar_editor(cellar_id))
  with check (public.is_cellar_editor(cellar_id)
              and exists (select 1 from public.wines w where w.id = wine_id and w.cellar_id = label_suggestions.cellar_id));

create policy "editors remove suggestions"
  on public.label_suggestions for delete to authenticated
  using (public.is_cellar_editor(cellar_id));

-- Approving: the photo and its thumbnail become the wine's label, and the
-- suggestion is gone. security invoker: the same RLS as editing the wine
-- by hand. Returns the wine's previous photo path (kept in storage), or
-- null; raises when there is no such pending suggestion.
create function public.approve_label_suggestion(p_id uuid)
returns text
language plpgsql
security invoker
set search_path = ''
as $$
declare
  s public.label_suggestions;
  old_path text;
begin
  select * into s from public.label_suggestions where id = p_id and status = 'pending';
  if not found then
    raise exception 'no such suggestion' using errcode = 'P0002';
  end if;
  select label_image_path into old_path from public.wines where id = s.wine_id;
  update public.wines set label_image_path = s.path, label_thumb = s.thumb where id = s.wine_id;
  if not found then
    raise exception 'no such suggestion' using errcode = 'P0002';
  end if;
  delete from public.label_suggestions where id = p_id;
  return old_path;
end;
$$;

revoke execute on function public.approve_label_suggestion(uuid) from public, anon;
grant execute on function public.approve_label_suggestion(uuid) to authenticated;
