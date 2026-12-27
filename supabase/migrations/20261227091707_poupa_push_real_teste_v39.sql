grant select,insert on public.poupa_compras_gratis_teste_v39 to service_role;

create function public.poupa_push_reais_teste_v39_keys(p_uid uuid)
returns text[] language sql stable security invoker set search_path='' as $$
 select array(
  select 'real:'||a.offer_key||':'||a.target_cents::text
  from public.poupa_alertas_reais_premium_teste_v39 a
  cross join lateral (
   select o.total_cents,o.unidades,o.collected_at,o.expires_at
   from public.poupa_precos_reais_teste_v39 o where o.offer_key=a.offer_key order by o.collected_at desc limit 1
  ) latest
  where a.user_id=p_uid and latest.collected_at<=now() and latest.collected_at>=now()-interval '48 hours' and latest.expires_at>now()
  and latest.total_cents::bigint<=a.target_cents::bigint*latest.unidades
  order by a.offer_key limit 20
 )
$$;
revoke all on function public.poupa_push_reais_teste_v39_keys(uuid) from public,anon,authenticated;
grant execute on function public.poupa_push_reais_teste_v39_keys(uuid) to service_role;

create function public.poupa_push_reais_teste_v39_candidates()
returns table(user_id uuid,endpoint text,enabled_at timestamptz,background_enabled_at timestamptz,last_auto_at timestamptz,sent_keys text[],pending_keys text[])
language sql stable security invoker set search_path='' as $$
 with active as (
  select d.user_id,d.endpoint,d.enabled_at,d.background_enabled_at,d.last_auto_at,d.sent_keys
  from public.poupa_push_premium_teste_v39_devices d
  join public.poupa_premium_teste_v39_entitlements e on e.user_id=d.user_id
  where d.background_enabled_at is not null and d.background_enabled_at<=now()
  and e.status in ('active','cancel_at_period_end','past_due') and e.price_cents=990 and e.currency='BRL' and e.paid_from<=now() and e.paid_through>now()
  and (d.last_auto_at is null or timezone('America/Sao_Paulo',d.last_auto_at)::date < timezone('America/Sao_Paulo',now())::date)
  and not exists(select 1 from public.poupa_push_premium_teste_v39_rate r where r.user_id=d.user_id and r.day=timezone('America/Sao_Paulo',now())::date and r.attempts>=5)
 ), candidates as (
  select a.*,array(select k from unnest(public.poupa_push_reais_teste_v39_keys(a.user_id)) k where not(k=any(a.sent_keys))) pending_keys from active a
 )
 select c.user_id,c.endpoint,c.enabled_at,c.background_enabled_at,c.last_auto_at,c.sent_keys,c.pending_keys from candidates c where cardinality(c.pending_keys)>0 order by c.last_auto_at nulls first,c.enabled_at,c.endpoint limit 8;
$$;
revoke all on function public.poupa_push_reais_teste_v39_candidates() from public,anon,authenticated;
grant execute on function public.poupa_push_reais_teste_v39_candidates() to service_role;