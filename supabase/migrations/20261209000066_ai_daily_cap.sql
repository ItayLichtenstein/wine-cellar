-- =====================================================================
-- How much each cellar uses its AI, and a cap (ADR 0019, update 1).
-- Counting drafts was wrong: a cellar keeps at most 200 decided drafts
-- (migration 42), so the "500 AI changes a day" alert could never fire.
-- ai_usage keeps one small row per cellar per day (UTC), 60 days:
--   changes: every AI change (a draft from the AI, applied or waiting);
--            past 5,000 in a day the change is refused. A real user
--            filling two fridges made ~200, so only a runaway loop gets there.
--   calls:   every tool call, counted by /api/mcp after it answers.
-- Nobody reads the table through the API (no policies).
-- =====================================================================

create table public.ai_usage (
  cellar_id uuid not null references public.cellars (id) on delete cascade,
  day       date not null default current_date,
  calls     int not null default 0,
  changes   int not null default 0,
  primary key (cellar_id, day)
);
alter table public.ai_usage enable row level security;

create function public.count_ai_change()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  n int;
begin
  if new.source <> 'mcp' then
    return new;
  end if;
  insert into public.ai_usage as u (cellar_id, changes) values (new.cellar_id, 1)
  on conflict (cellar_id, day) do update set changes = u.changes + 1
  returning changes into n;
  if n = 1 then -- first change of the day: clear this cellar's old days
    delete from public.ai_usage where cellar_id = new.cellar_id and day < current_date - 60;
  end if;
  if n > 5000 then
    raise exception 'daily AI limit reached' using errcode = 'check_violation', hint = 'ai_daily_limit';
  end if;
  return new;
end;
$$;
revoke execute on function public.count_ai_change() from public, anon, authenticated;
create trigger drafts_count_ai before insert on public.drafts
  for each row execute function public.count_ai_change();

create function public.count_ai_call()
returns void
language sql
security definer
set search_path = ''
as $$
  insert into public.ai_usage as u (cellar_id, calls)
  select public.my_cellar_id(), 1 where public.my_cellar_id() is not null
  on conflict (cellar_id, day) do update set calls = u.calls + 1;
$$;
revoke execute on function public.count_ai_call() from public, anon;
grant execute on function public.count_ai_call() to authenticated;

-- The alert and the admin page read today's count, not the trimmed drafts.
create or replace function public.user_activity_24h()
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
         coalesce((select a.changes from public.ai_usage a
           where a.cellar_id = m.cellar_id and a.day = current_date), 0)
    from auth.users u
    left join public.cellar_members m on m.user_id = u.id;
$$;
