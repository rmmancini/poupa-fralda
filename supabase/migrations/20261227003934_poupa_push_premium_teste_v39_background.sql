alter table public.poupa_push_premium_teste_v39_devices add column background_enabled_at timestamptz;
comment on column public.poupa_push_premium_teste_v39_devices.background_enabled_at is 'Explicit opt-in to scheduled sandbox notices; null means no background delivery.';
create or replace function public.poupa_push_premium_teste_v39_candidates()
returns table(user_id uuid, endpoint text, enabled_at timestamptz, background_enabled_at timestamptz, last_auto_at timestamptz, sent_keys text[], pending_keys text[])
language sql stable security invoker set search_path='' as $$
 with terms as (select timezone('America/Sao_Paulo',now())::date as today),
 active as (
 select d.user_id,d.endpoint,d.enabled_at,d.background_enabled_at,d.last_auto_at,d.sent_keys,t.today
 from public.poupa_push_premium_teste_v39_devices d
 join public.poupa_premium_teste_v39_entitlements e on e.user_id=d.user_id
 cross join terms t
 where d.background_enabled_at is not null and d.background_enabled_at<=now()
 and e.status in ('active','cancel_at_period_end','past_due') and e.price_cents=990 and e.currency='BRL' and e.paid_from<=now() and e.paid_through>now()
 and (d.last_auto_at is null or timezone('America/Sao_Paulo',d.last_auto_at)::date<t.today)
 and not exists (select 1 from public.poupa_push_premium_teste_v39_rate r where r.user_id=d.user_id and r.day=t.today and r.attempts>=5)
 ), candidates as (
 select a.user_id,a.endpoint,a.enabled_at,a.background_enabled_at,a.last_auto_at,a.sent_keys,
 array(select n.key from (
   select 'price:'||p.offer_id||':'||p.target_cents||':'||f.cents as key from public.poupa_alertas_premium_teste_v39 p
    join (values ('m80',95),('g64',119),('xg48',125)) f(offer,cents) on p.offer_id=f.offer where p.user_id=a.user_id and f.cents<=p.target_cents
   union all
   select 'stock:'||s.size||':'||s.recorded_on||':'||s.units||':'||s.daily_use||':'||s.reorder_days from public.poupa_estoque_premium_teste_v39 s
    where s.user_id=a.user_id and greatest(0,s.units-greatest(0,least(100000,a.today-s.recorded_on))*s.daily_use)<=s.daily_use*s.reorder_days
 ) n where not (n.key=any(a.sent_keys)) and not exists(select 1 from public.poupa_avisos_lidos_premium_teste_v39 l where l.user_id=a.user_id and l.notice_key=n.key) order by n.key) pending_keys
 from active a)
 select c.user_id,c.endpoint,c.enabled_at,c.background_enabled_at,c.last_auto_at,c.sent_keys,c.pending_keys from candidates c
 where cardinality(c.pending_keys)>0 order by c.last_auto_at nulls first,c.enabled_at,c.endpoint limit 8;
$$;
revoke all on function public.poupa_push_premium_teste_v39_candidates() from public,anon,authenticated;
grant execute on function public.poupa_push_premium_teste_v39_candidates() to service_role;
