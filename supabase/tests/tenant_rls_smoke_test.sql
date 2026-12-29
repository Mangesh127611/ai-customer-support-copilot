-- Tenant isolation smoke test for Supabase SQL Editor.
-- Run the inventory query first as the SQL Editor owner. Use two test users
-- from different organizations for the impersonation checks below.
--
-- 1) Confirm RLS is enabled on every tenant-owned table.
select
  c.relname as table_name,
  c.relrowsecurity as rls_enabled,
  c.relforcerowsecurity as force_rls
from pg_class c
join pg_namespace n on n.oid = c.relnamespace
where n.nspname = 'public'
  and c.relname in (
    'organizations', 'profiles', 'conversations', 'messages',
    'kb_documents', 'kb_chunks', 'analytics_events'
  )
order by c.relname;
-- Expected: 7 rows; rls_enabled = true for every row.
--
-- 2) Inspect the installed policies.
select
  tablename,
  policyname,
  cmd,
  roles,
  qual,
  with_check
from pg_policies
where schemaname = 'public'
  and tablename in (
    'organizations', 'profiles', 'conversations', 'messages',
    'kb_documents', 'kb_chunks', 'analytics_events'
  )
order by tablename, policyname;
--
-- 3) Confirm signup created one owner profile and organization per test user.
-- Replace the two email addresses with the test accounts you control.
select
  u.id as user_id,
  p.organization_id,
  o.name as organization_name,
  p.role
from auth.users u
left join public.profiles p on p.id = u.id
left join public.organizations o on o.id = p.organization_id
where u.email in ('<TEST_USER_A_EMAIL>', '<TEST_USER_B_EMAIL>')
order by u.created_at;
-- Expected: both rows have a profile, different organization_id values,
-- and role = 'owner'. Do not use real customer accounts for this test.
--
-- 4) Test as User A. Replace UUID placeholders with IDs from query 3.
-- Run this block as one transaction in SQL Editor. It deliberately switches
-- to the authenticated database role so table owners cannot bypass RLS.
begin;
set local role authenticated;
select set_config('request.jwt.claim.sub', '<USER_A_UUID>', true);
select auth.uid() as simulated_user_a;
select count(*) as visible_organizations_a from public.organizations;
select count(*) as visible_profiles_a from public.profiles;
select count(*) as visible_conversations_a from public.conversations;
-- Expected: only User A's organization and profiles are visible.
-- If User B has known organization/profile UUIDs, these must return 0 rows:
select id from public.organizations where id = '<USER_B_ORGANIZATION_UUID>';
select id from public.profiles where id = '<USER_B_UUID>';
rollback;
--
-- 5) Repeat block 4 with User B's UUID as the simulated user and User A's
-- organization/profile UUIDs in the final two queries. The foreign lookups
-- must again return 0 rows.
--
-- Notes:
-- - Never run these checks using the service-role key; it bypasses RLS.
-- - SQL Editor must allow SET LOCAL ROLE authenticated. If it rejects the
--   role switch, stop and run the equivalent checks from an authenticated
--   client session instead; do not treat owner-role results as an RLS test.
