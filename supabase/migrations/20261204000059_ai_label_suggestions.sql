-- =====================================================================
-- An AI with edit rights may suggest label photos (row 110).
--
-- Migration 58 made an AI's label photo a suggestion (label_suggestions),
-- but AI clients may only write what limit_oauth_clients lists, and the new
-- table was not on the list: every suggestion was refused in production.
-- (Local checks ran as the user, not as an AI client, so they passed.)
-- Now: adding a suggestion, and deleting the AI's older pending one. RLS
-- still limits both to the user's own cellar.
-- =====================================================================

create or replace function public.limit_oauth_clients()
returns void
language plpgsql
stable
set search_path = ''
as $$
declare
  v_claims jsonb := nullif(current_setting('request.jwt.claims', true), '')::jsonb;
  v_client text := v_claims ->> 'client_id';
  v_method text := current_setting('request.method', true);
  v_path   text := current_setting('request.path', true);
begin
  if v_client is null then
    return; -- the user themself (or anon): RLS as usual
  end if;
  if v_method in ('GET', 'HEAD') then
    return;
  end if;
  if v_method = 'POST' and v_path in (
    '/drafts',
    '/rpc/my_cellar_id', '/rpc/my_friends', '/rpc/is_cellar_editor', '/rpc/is_cellar_member', '/rpc/can_read_cellar'
  ) then
    return;
  end if;
  if exists (select 1 from public.ai_edit_grants g where g.user_id::text = v_claims ->> 'sub' and g.client_id = v_client)
     and ((v_method = 'POST' and v_path in (
            '/rpc/add_bottles', '/rpc/drink_bottle', '/rpc/move_bottle', '/rpc/set_rating',
            '/rpc/update_wine_details', '/rpc/ai_delete_bottle',
            '/rpc/ai_edit_wine', '/rpc/add_to_wishlist', '/rpc/log_tasting', '/rpc/update_fridge',
            '/rpc/ai_create_fridge', '/rpc/ai_remove_wishlist_item', '/rpc/ai_edit_tasting',
            '/label_suggestions'))
          or (v_method = 'PATCH' and v_path in ('/drafts', '/wines'))
          or (v_method = 'DELETE' and v_path = '/label_suggestions')) then
    return;
  end if;
  raise exception 'AI clients can only read and suggest drafts'
    using errcode = 'insufficient_privilege', hint = 'oauth_read_only';
end;
$$;
