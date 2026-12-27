-- Read-only release audit: check sandbox grants and isolation. Never modifies user rows.
begin read only;
do $$
declare nm text; oidv oid; rpc record;
begin
 foreach nm in array array['poupa_alertas_premium_teste_v39','poupa_avisos_lidos_premium_teste_v39','poupa_economia_premium_teste_v39','poupa_estoque_premium_teste_v39','poupa_premium_teste_v39_entitlements','poupa_push_premium_teste_v39_devices','poupa_push_premium_teste_v39_rate','poupa_stripe_teste_v39_events','poupa_stripe_teste_v39_intents'] loop
  select c.oid into strict oidv from pg_class c where c.relnamespace='public'::regnamespace and c.relname=nm and c.relrowsecurity;
  if has_table_privilege('anon',oidv,'SELECT,INSERT,UPDATE,DELETE') then raise exception 'anon table grant: %',nm;end if;
  if nm in ('poupa_premium_teste_v39_entitlements','poupa_push_premium_teste_v39_devices','poupa_push_premium_teste_v39_rate','poupa_stripe_teste_v39_events','poupa_stripe_teste_v39_intents') and has_table_privilege('authenticated',oidv,'INSERT,UPDATE,DELETE') then raise exception 'client write to protected table: %',nm;end if;
  if nm in ('poupa_push_premium_teste_v39_devices','poupa_push_premium_teste_v39_rate','poupa_stripe_teste_v39_events','poupa_stripe_teste_v39_intents') and has_table_privilege('authenticated',oidv,'SELECT') then raise exception 'client read to server-only table: %',nm;end if;
 end loop;
 for rpc in select p.oid,p.proname,p.prosecdef from pg_proc p where p.pronamespace='public'::regnamespace and p.proname ~ '(poupa_premium_teste_v39|poupa_stripe_teste_v39|poupa_push_premium_teste_v39)' loop
  if rpc.prosecdef or has_function_privilege('anon',rpc.oid,'EXECUTE') then raise exception 'RPC privilege mismatch: %',rpc.proname;end if;
  if rpc.proname ~ '^(poupa_stripe|poupa_push)' and (has_function_privilege('authenticated',rpc.oid,'EXECUTE') or not has_function_privilege('service_role',rpc.oid,'EXECUTE')) then raise exception 'server-only RPC: %',rpc.proname;end if;
 end loop;
 if exists(select 1 from public.poupa_premium_teste_v39_entitlements where price_cents<>990 or currency<>'BRL') then raise exception 'test plan price mismatch';end if;
end $$;
select 'PASS: sandbox RLS, grants, server-only RPCs, price' as result;
rollback;
