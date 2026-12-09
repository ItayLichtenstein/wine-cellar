-- =====================================================================
-- Server time per route (ADR 0020). Vercel Hobby shows the per-route
-- breakdown only for the last 30 minutes, so a scheduled job
-- (.github/workflows/usage.yml, every 15 minutes) reads a 30-minute window
-- with `vercel metrics` and saves it here, one row per route per minute.
-- The windows overlap: a minute seen twice is replaced, never added, so
-- the later (complete) number wins. Rows stay 90 days.
-- Nobody reads the table through the API (no policies); the admin page
-- reads it through admin_server_usage().
-- =====================================================================

create table public.server_usage (
  route       text not null check (char_length(route) <= 200),
  minute      timestamptz not null,
  invocations int not null default 0,
  cpu_ms      bigint not null default 0,
  duration_ms bigint not null default 0,
  primary key (route, minute)
);
alter table public.server_usage enable row level security;
create index server_usage_minute on public.server_usage (minute);

-- Takes the `vercel metrics --json` output as it is: its "data" array of
-- { timestamp, route, invocations, cpu_ms, duration_ms }. Empty minutes are
-- skipped. Only the job (database password) calls it.
create function public.record_server_usage(p jsonb)
returns int
language plpgsql
security definer
set search_path = ''
as $$
declare
  n int;
begin
  insert into public.server_usage as s (route, minute, invocations, cpu_ms, duration_ms)
  select left(coalesce(nullif(d.route, ''), '(none)'), 200), d."timestamp",
         coalesce(d.invocations, 0), coalesce(round(d.cpu_ms), 0), coalesce(round(d.duration_ms), 0)
    from jsonb_to_recordset(coalesce(p -> 'data', '[]'::jsonb))
         as d("timestamp" timestamptz, route text, invocations int, cpu_ms numeric, duration_ms numeric)
   where d."timestamp" is not null
     and (coalesce(d.invocations, 0) > 0 or coalesce(d.cpu_ms, 0) > 0)
  on conflict (route, minute) do update
    set invocations = excluded.invocations, cpu_ms = excluded.cpu_ms, duration_ms = excluded.duration_ms;
  get diagnostics n = row_count;
  delete from public.server_usage where minute < now() - interval '90 days';
  return n;
end;
$$;
revoke execute on function public.record_server_usage(jsonb) from public, anon, authenticated;

-- The admin page: server time per route, last day and last week.
create function public.admin_server_usage()
returns table (route text, invocations_1d int, cpu_ms_1d bigint, invocations_7d int, cpu_ms_7d bigint)
language plpgsql
stable
security definer
set search_path = ''
as $$
begin
  perform public.require_app_admin();
  return query
    select s.route,
           (sum(s.invocations) filter (where s.minute > now() - interval '1 day'))::int,
           coalesce(sum(s.cpu_ms) filter (where s.minute > now() - interval '1 day'), 0)::bigint,
           sum(s.invocations)::int,
           sum(s.cpu_ms)::bigint
      from public.server_usage s
     where s.minute > now() - interval '7 days'
     group by s.route
     order by sum(s.cpu_ms) desc
     limit 30;
end;
$$;
revoke execute on function public.admin_server_usage() from public, anon;
grant execute on function public.admin_server_usage() to authenticated;

-- The admin page: today's AI use per cellar (migration 66). The cellar's
-- name only, as the users list already shows names; never its contents.
create function public.admin_ai_usage_today()
returns table (cellar_name text, calls int, changes int)
language plpgsql
stable
security definer
set search_path = ''
as $$
begin
  perform public.require_app_admin();
  return query
    select c.name, a.calls, a.changes
      from public.ai_usage a
      join public.cellars c on c.id = a.cellar_id
     where a.day = current_date
     order by a.changes desc, a.calls desc
     limit 20;
end;
$$;
revoke execute on function public.admin_ai_usage_today() from public, anon;
grant execute on function public.admin_ai_usage_today() to authenticated;
