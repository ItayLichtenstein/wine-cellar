-- =====================================================================
-- Admin activity and alerts (migration 56): the top users and AI-per-client
-- lists are for admins only, a draft remembers which AI made it, the alert
-- snapshot is for the alert job only, and the sent-alerts table is invisible.
-- Runs in one transaction that is rolled back.
-- =====================================================================
begin;
create extension if not exists pgtap with schema extensions;

select plan(14);

create function pg_temp.login_as(p_user uuid, p_client text default null) returns void language sql as $$
  select set_config('role', 'authenticated', true),
         set_config('request.jwt.claims',
                    case when p_client is null then json_build_object('sub', p_user)::text
                         else json_build_object('sub', p_user, 'client_id', p_client)::text end, true);
$$;
create function pg_temp.logout() returns void language sql as $$
  select set_config('role', 'postgres', true),
         set_config('request.jwt.claims', '', true);
$$;

insert into auth.users (id, email, raw_user_meta_data) values
  ('a0000000-0000-0000-0000-000000000001', 'boss@example.com', '{"full_name":"בוס"}'),
  ('b0000000-0000-0000-0000-000000000001', 'busy@example.com', '{"full_name":"עסוק"}');
insert into app_admins (user_id) values ('a0000000-0000-0000-0000-000000000001');
insert into auth.oauth_clients (id, client_name, registration_type, redirect_uris, grant_types, client_type, token_endpoint_auth_method)
values ('c1000000-0000-0000-0000-000000000001', 'pgTAP test client', 'dynamic', 'https://claude.ai/cb', 'authorization_code', 'public', 'none');

-- ---------- Structure ----------
select ok((select relrowsecurity from pg_class where oid = 'public.admin_alerts'::regclass), 'admin_alerts has RLS');
select is((select count(*)::int from pg_policies where tablename = 'admin_alerts'), 0, 'admin_alerts has no policies: invisible to the API');

-- ---------- A draft remembers which AI made it ----------
select pg_temp.login_as('b0000000-0000-0000-0000-000000000001', 'c1000000-0000-0000-0000-000000000001');
-- At most 50 pending drafts per cellar: add 40, decide them, then 20 more.
insert into drafts (cellar_id, kind, payload, source)
  select my_cellar_id(), 'move', '{}', 'mcp' from generate_series(1, 40);
select pg_temp.logout();
update drafts set status = 'approved', decided_at = now();
select pg_temp.login_as('b0000000-0000-0000-0000-000000000001', 'c1000000-0000-0000-0000-000000000001');
insert into drafts (cellar_id, kind, payload, source)
  select my_cellar_id(), 'move', '{}', 'mcp' from generate_series(1, 20);
select pg_temp.login_as('b0000000-0000-0000-0000-000000000001');
insert into drafts (cellar_id, kind, payload, source) values (my_cellar_id(), 'move', '{}', 'paste');
select pg_temp.logout();
select is((select count(*)::int from drafts where client_id = 'c1000000-0000-0000-0000-000000000001'), 60, 'a draft from an AI stores its client');
select is((select client_id from drafts where source = 'paste'), null, 'a draft from the site has no client');

-- ---------- A regular user ----------
select pg_temp.login_as('b0000000-0000-0000-0000-000000000001');
select throws_ok($$ select * from admin_top_users() $$, '42501', null, 'a regular user cannot list the most active users');
select throws_ok($$ select * from admin_ai_by_client() $$, '42501', null, 'nor the AI changes per assistant');
select throws_ok($$ select alert_snapshot() $$, '42501', null, 'nor read the alert snapshot');
select throws_ok($$ select * from user_activity_24h() $$, '42501', null, 'nor the raw activity per user');
select is((select count(*)::int from admin_alerts), 0, 'and sees nothing of the sent alerts');

-- ---------- The admin ----------
select pg_temp.login_as('a0000000-0000-0000-0000-000000000001');
select is((select ai_changes from admin_top_users() where user_id = 'b0000000-0000-0000-0000-000000000001'), 60,
          'the most active list counts the AI changes');
select is((select changes from admin_ai_by_client() where client_name = 'pgTAP test client'), 60, 'AI changes are counted per assistant');
select throws_ok($$ select alert_snapshot() $$, '42501', null, 'even the admin cannot call the alert snapshot from the site');

-- ---------- The alert job (database password) ----------
select pg_temp.logout();
insert into admin_alerts (key) values ('db:2026-12');
select ok(alert_snapshot() -> 'busy' @> '[{"user_id": "b0000000-0000-0000-0000-000000000001", "ai_changes": 60}]',
          'the snapshot lists a user above the floor');
select ok(alert_snapshot() -> 'sent' ? 'db:2026-12', 'and the alerts already sent');

select * from finish();
rollback;
