-- Read-only check: sandbox V3.9. No user data, secrets, writes or production objects.
with sandbox_tables as (
  select c.oid,c.relname,c.relrowsecurity from pg_class c
  join pg_namespace n on n.oid=c.relnamespace
  where n.nspname='public' and c.relkind='r' and c.relname like '%teste_v39%'
), sandbox_functions as (
  select p.oid,p.proname,p.prosecdef,p.proconfig from pg_proc p
  join pg_namespace n on n.oid=p.pronamespace
  where n.nspname='public' and p.proname like '%teste_v39%'
), checks as (
 select 'all sandbox tables have RLS and no anon privileges' as check_name,
  count(*)>=14 and coalesce(bool_and(relrowsecurity and not has_table_privilege('anon',oid,'SELECT,INSERT,UPDATE,DELETE,TRUNCATE,REFERENCES,TRIGGER')),false) as passed
  from sandbox_tables
 union all
 select 'authenticated has no privileges bypassing row policies',
  count(*)>=14 and coalesce(bool_and(not has_table_privilege('authenticated',oid,'TRUNCATE,REFERENCES,TRIGGER')),false) from sandbox_tables
 union all
 select 'Stripe internal tables and subscription status are not writable by clients',
  count(*)=3 and coalesce(bool_and(not has_table_privilege('authenticated',oid,'INSERT,UPDATE,DELETE,TRUNCATE,REFERENCES,TRIGGER')),false)
  from sandbox_tables where relname in ('poupa_stripe_teste_v39_events','poupa_stripe_teste_v39_intents','poupa_premium_teste_v39_entitlements')
 union all
 select 'Stripe event and intent tables are not readable by clients',
  count(*)=2 and coalesce(bool_and(not has_table_privilege('authenticated',oid,'SELECT')),false)
  from sandbox_tables where relname in ('poupa_stripe_teste_v39_events','poupa_stripe_teste_v39_intents')
 union all
 select 'sandbox RPCs are invoker, fixed search path, no anonymous execution',
  count(*)>=12 and coalesce(bool_and(not prosecdef and 'search_path=""'=any(proconfig) and not has_function_privilege('anon',oid,'EXECUTE')),false) from sandbox_functions
 union all
 select 'internal RPCs callable only by service role, not clients',
  count(*)>=8 and coalesce(bool_and(has_function_privilege('service_role',oid,'EXECUTE') and not has_function_privilege('authenticated',oid,'EXECUTE')),false)
  from sandbox_functions where proname not in ('poupa_premium_teste_v39_status','poupa_premium_teste_v39_insights','poupa_premium_teste_v39_manage','poupa_premium_teste_v39_dashboard')
 union all
 select 'four user-facing RPCs available to authenticated role',
  count(*)=4 and coalesce(bool_and(has_function_privilege('authenticated',oid,'EXECUTE')),false)
  from sandbox_functions where proname in ('poupa_premium_teste_v39_status','poupa_premium_teste_v39_insights','poupa_premium_teste_v39_manage','poupa_premium_teste_v39_dashboard')
)
select check_name,passed from checks order by check_name;
