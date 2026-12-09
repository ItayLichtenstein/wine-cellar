-- =====================================================================
-- Errors on users' devices (ADR 0019). The browser reports a crash, an
-- unhandled promise and a bottle card that could not load; the owner gets
-- an email from the alert job (alerts.yml, now every 10 minutes).
-- No outside service: rows stay here 30 days. A user writes only through
-- report_client_error(), which caps the flood (20 an hour per user, 300 a
-- day in all); nobody reads the table through the API.
-- =====================================================================

create table public.client_errors (
  id         bigint generated always as identity primary key,
  created_at timestamptz not null default now(),
  user_id    uuid references auth.users (id) on delete cascade,
  kind       text not null check (kind in ('error', 'rejection', 'boundary', 'load')),
  message    text not null check (char_length(message) <= 300),
  detail     text check (char_length(detail) <= 2000),
  page       text check (char_length(page) <= 200),
  device     text check (char_length(device) <= 200),
  version    text check (char_length(version) <= 40)
);
alter table public.client_errors enable row level security;
create index client_errors_created_at on public.client_errors (created_at);
create index client_errors_user on public.client_errors (user_id, created_at);

create function public.report_client_error(
  p_kind text, p_message text, p_detail text, p_page text, p_device text, p_version text)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_user uuid := auth.uid();
begin
  if v_user is null or p_kind not in ('error', 'rejection', 'boundary', 'load') then
    return;
  end if;
  if (select count(*) from public.client_errors
       where user_id = v_user and created_at > now() - interval '1 hour') >= 20
     or (select count(*) from public.client_errors
          where created_at > now() - interval '1 day') >= 300 then
    return; -- a flood: the first ones already told the owner
  end if;
  delete from public.client_errors where created_at < now() - interval '30 days';
  insert into public.client_errors (user_id, kind, message, detail, page, device, version)
  values (v_user, p_kind, left(coalesce(nullif(p_message, ''), '?'), 300), left(p_detail, 2000),
          left(p_page, 200), left(p_device, 200), left(p_version, 40));
end;
$$;
revoke execute on function public.report_client_error(text, text, text, text, text, text) from public, anon;
grant execute on function public.report_client_error(text, text, text, text, text, text) to authenticated;

-- The alert snapshot (migration 56) also carries the errors not emailed yet:
-- the newest sent "errors:<id>" key is the cursor.
create or replace function public.alert_snapshot()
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
    'sent', coalesce((select jsonb_agg(key) from public.admin_alerts where sent_at > now() - interval '40 days'), '[]'::jsonb),
    'errors', coalesce((
      select jsonb_agg(e order by e.id) from (
        select c.id, c.created_at, c.kind, c.message, c.page, c.device, c.version,
               coalesce(p.display_name, '—') as name
          from public.client_errors c
          left join public.profiles p on p.id = c.user_id
         where c.id > coalesce((select max(split_part(key, ':', 2)::bigint) from public.admin_alerts
                                 where key ~ '^errors:[0-9]+$'), 0)
         order by c.id desc
         limit 20
      ) e
    ), '[]'::jsonb)
  );
$$;
