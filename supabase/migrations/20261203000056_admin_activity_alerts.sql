-- =====================================================================
-- Admin page, three additions, and email alerts (ADR 0011, update 1).
--
-- 1. Who was most active in the last 24 hours: bottles added to their
--    cellar, label photos uploaded, AI changes. Counts only, as everywhere
--    on the admin page.
-- 2. AI changes per assistant this week. Drafts now remember which OAuth
--    client made them (client_id, filled in from the token by itself).
-- 3. A snapshot for the alert job (a scheduled GitHub Action that signs in
--    with the database password): quota use and unusual activity. The job
--    decides what to send; admin_alerts remembers what was already sent, so
--    the same alert never goes out twice.
-- =====================================================================

-- ---------- Which AI made a draft ----------
-- Filled in from the token: null for the site itself, the OAuth client's id
-- for an AI. No code has to remember to set it.
alter table public.drafts
  add column client_id text
    default (auth.jwt() ->> 'client_id')
    check (char_length(client_id) <= 200);

-- ---------- Activity per user, last 24 hours (internal) ----------
create function public.user_activity_24h()
returns table (user_id uuid, bottles_added int, photos int, ai_changes int)
language sql
stable
security definer
set search_path = ''
as $$
  select u.id,
         (select count(*)::int from public.bottles b
           where b.cellar_id = m.cellar_id and b.created_at > now() - interval '24 hours'),
         (select count(*)::int from storage.objects o
           where o.bucket_id = 'labels' and o.owner_id = u.id::text and o.created_at > now() - interval '24 hours'),
         (select count(*)::int from public.drafts d
           where d.source = 'mcp' and d.created_by = u.id and d.created_at > now() - interval '24 hours')
    from auth.users u
    left join public.cellar_members m on m.user_id = u.id;
$$;
revoke execute on function public.user_activity_24h() from public, anon, authenticated;

-- ---------- 1. The five most active users ----------
create function public.admin_top_users()
returns table (user_id uuid, display_name text, bottles_added int, photos int, ai_changes int)
language plpgsql
stable
security definer
set search_path = ''
as $$
begin
  perform public.require_app_admin();
  return query
    select a.user_id, coalesce(p.display_name, '—'), a.bottles_added, a.photos, a.ai_changes
      from public.user_activity_24h() a
      left join public.profiles p on p.id = a.user_id
     where a.bottles_added + a.photos + a.ai_changes > 0
     order by a.bottles_added + a.photos + a.ai_changes desc
     limit 5;
end;
$$;

-- ---------- 2. AI changes per assistant, last 7 days ----------
-- The client's own name as it registered ("Claude", "Google", ...); the page
-- turns it into a display name. Drafts from before this migration have no
-- client and are counted under null.
create function public.admin_ai_by_client()
returns table (client_name text, changes int)
language plpgsql
stable
security definer
set search_path = ''
as $$
begin
  perform public.require_app_admin();
  return query
    select c.client_name::text, count(*)::int
      from public.drafts d
      left join auth.oauth_clients c on c.id::text = d.client_id
     where d.source = 'mcp' and d.created_at > now() - interval '7 days'
     group by c.client_name
     order by count(*) desc;
end;
$$;

grant execute on function public.admin_top_users() to authenticated;
grant execute on function public.admin_ai_by_client() to authenticated;

-- ---------- 3. Alerts ----------
-- What was already sent, by key (for example 'db:2026-12' or
-- 'busy:<user>:2026-12-03'). RLS on and no policies: invisible to the API,
-- like app_admins. Only the alert job (database password) touches it.
create table public.admin_alerts (
  key     text primary key check (char_length(key) <= 100),
  sent_at timestamptz not null default now()
);
alter table public.admin_alerts enable row level security;

-- Everything the alert job needs, in one call. Users appear only above a
-- low floor, so the job never pulls the whole user list.
create function public.alert_snapshot()
returns jsonb
language sql
stable
security definer
set search_path = ''
as $$
  select jsonb_build_object(
    'db_bytes',     pg_database_size(current_database()),
    'label_bytes',  (select coalesce(sum((metadata ->> 'size')::bigint), 0) from storage.objects where bucket_id = 'labels'),
    'new_users_24h', (select count(*) from auth.users where created_at > now() - interval '24 hours'),
    'busy', coalesce((
      select jsonb_agg(jsonb_build_object(
               'user_id', a.user_id, 'name', coalesce(p.display_name, '—'),
               'bottles_added', a.bottles_added, 'photos', a.photos, 'ai_changes', a.ai_changes))
        from public.user_activity_24h() a
        left join public.profiles p on p.id = a.user_id
       where a.bottles_added >= 50 or a.photos >= 30 or a.ai_changes >= 50
    ), '[]'::jsonb),
    'sent', coalesce((select jsonb_agg(key) from public.admin_alerts where sent_at > now() - interval '40 days'), '[]'::jsonb)
  );
$$;
revoke execute on function public.alert_snapshot() from public, anon, authenticated;
