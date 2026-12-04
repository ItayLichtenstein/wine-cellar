-- =====================================================================
-- Two admin functions from migration 56 could be called by anon.
--
-- Postgres lets PUBLIC execute every new function. Migration 56 granted
-- admin_top_users() and admin_ai_by_client() to authenticated but never
-- revoked the default from PUBLIC, so anon could call them too (found by
-- Supabase's security advisor, 2026-12-04). Nothing leaked: both start with
-- require_app_admin(), which refuses anyone who is not an app admin. Still,
-- an admin function has no business being reachable without signing in.
--
-- database_test.sql now fails if any SECURITY DEFINER function in public is
-- executable by anon, except the two the view link needs.
-- =====================================================================

revoke execute on function public.admin_top_users() from public, anon;
revoke execute on function public.admin_ai_by_client() from public, anon;
grant execute on function public.admin_top_users() to authenticated;
grant execute on function public.admin_ai_by_client() to authenticated;
