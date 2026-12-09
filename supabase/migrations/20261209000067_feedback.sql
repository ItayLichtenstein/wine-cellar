-- =====================================================================
-- "Report a problem" (ADR 0019, update 1). A user writes what went wrong;
-- the page, the device and the version come along. The owner gets an email
-- from the alert job (alerts.yml, every 10 minutes), like the errors of
-- migration 65. Rows stay 90 days. A user writes only through
-- report_feedback() (5 an hour each, 200 a day
-- in all); nobody reads the table through the API.
-- =====================================================================

create table public.feedback (
  id         bigint generated always as identity primary key,
  created_at timestamptz not null default now(),
  user_id    uuid references auth.users (id) on delete cascade,
  message    text not null check (char_length(message) between 1 and 2000),
  page       text check (char_length(page) <= 200),
  device     text check (char_length(device) <= 200),
  version    text check (char_length(version) <= 40)
);
alter table public.feedback enable row level security;
create index feedback_created_at on public.feedback (created_at);
create index feedback_user on public.feedback (user_id, created_at);

-- True when saved; false when the text is empty or the user already sent 5
-- this hour (or 200 came in today), so the sheet can say "try again later".
create function public.report_feedback(p_message text, p_page text, p_device text, p_version text)
returns boolean
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_user uuid := auth.uid();
  v_message text := left(btrim(coalesce(p_message, '')), 2000);
begin
  if v_user is null or v_message = '' then
    return false;
  end if;
  if (select count(*) from public.feedback
       where user_id = v_user and created_at > now() - interval '1 hour') >= 5
     or (select count(*) from public.feedback
          where created_at > now() - interval '1 day') >= 200 then
    return false; -- 5 an hour each, 200 a day in all (many accounts at once)
  end if;
  delete from public.feedback where created_at < now() - interval '90 days';
  insert into public.feedback (user_id, message, page, device, version)
  values (v_user, v_message, left(p_page, 200), left(p_device, 200), left(p_version, 40));
  return true;
end;
$$;
revoke execute on function public.report_feedback(text, text, text, text) from public, anon;
grant execute on function public.report_feedback(text, text, text, text) to authenticated;

-- The alert snapshot (migration 65) also carries the reports not emailed
-- yet: the newest sent "feedback:<id>" key is the cursor.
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
    ), '[]'::jsonb),
    'feedback', coalesce((
      select jsonb_agg(f order by f.id) from (
        select b.id, b.created_at, b.message, b.page, b.device, b.version,
               coalesce(p.display_name, '—') as name
          from public.feedback b
          left join public.profiles p on p.id = b.user_id
         where b.id > coalesce((select max(split_part(key, ':', 2)::bigint) from public.admin_alerts
                                 where key ~ '^feedback:[0-9]+$'), 0)
         order by b.id desc
         limit 20
      ) f
    ), '[]'::jsonb)
  );
$$;
