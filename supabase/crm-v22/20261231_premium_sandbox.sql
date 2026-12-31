-- CRM V2.2: sandbox only. No changes to existing tables, RLS, or billing.
create schema crm_v22_private;
revoke all on schema crm_v22_private from public, anon, authenticated;
grant usage on schema crm_v22_private to authenticated;

create function crm_v22_private.premium_summary(p_inicio date, p_fim date)
returns jsonb language plpgsql stable security definer set search_path = '' as $$
declare
  result jsonb;
  today date := (now() at time zone 'America/Sao_Paulo')::date;
begin
  if auth.uid() is null or public.crm_is_admin() is distinct from true then
    raise exception 'Acesso nao autorizado' using errcode='42501';
  end if;
  if p_inicio is null or p_fim is null or p_inicio > p_fim or p_fim > today or p_fim-p_inicio > 365 then
    raise exception 'Periodo invalido' using errcode='22023';
  end if;
  with ent as (
    select status, paid_from, paid_through, price_cents
    from public.poupa_premium_teste_v39_entitlements
  ), ev as (
    select event_type,outcome,(received_at at time zone 'America/Sao_Paulo')::date dia
    from public.poupa_stripe_teste_v39_events
    where received_at >= (p_inicio::timestamp at time zone 'America/Sao_Paulo')
      and received_at < ((p_fim+1)::timestamp at time zone 'America/Sao_Paulo')
  ), daily as (
    select dia,count(*) total,count(*) filter(where outcome='applied') applied,count(*) filter(where outcome='ignored') ignored
    from ev group by dia
  ), types as (
    select event_type,outcome,count(*) n from ev group by event_type,outcome
  ), renewals as (
    select (paid_through at time zone 'America/Sao_Paulo')::date dia,status,count(*) n
    from ent where status in ('active','cancel_at_period_end') and paid_from<=now() and paid_through>now()
      and (paid_through at time zone 'America/Sao_Paulo')::date <= today+30
    group by 1,2
  ), statuses as (
    select status,count(*) n from ent group by status
  )
  select jsonb_build_object(
    'environment','sandbox','start',p_inicio,'end',p_fim,'snapshot_date',today,'price_cents',990,
    'accounts',(select count(*) from ent),
    'access_active',(select count(*) from ent where status in ('active','cancel_at_period_end') and paid_from<=now() and paid_through>now()),
    'recurring_active',(select count(*) from ent where status='active' and paid_from<=now() and paid_through>now()),
    'mrr_cents',(select coalesce(sum(price_cents),0) from ent where status='active' and paid_from<=now() and paid_through>now()),
    'statuses',coalesce((select jsonb_agg(to_jsonb(s) order by status) from statuses s),'[]'::jsonb),
    'intents',(select count(*) from public.poupa_stripe_teste_v39_intents),
    'intents_with_invoice',(select count(*) from public.poupa_stripe_teste_v39_intents where stripe_paid_invoice_id is not null),
    'events',(select count(*) from ev),
    'applied',(select count(*) from ev where outcome='applied'),
    'ignored',(select count(*) from ev where outcome='ignored'),
    'invoice_paid_applied',(select count(*) from ev where event_type='invoice.paid' and outcome='applied'),
    'invoice_failed_applied',(select count(*) from ev where event_type='invoice.payment_failed' and outcome='applied'),
    'invoice_failed_ignored',(select count(*) from ev where event_type='invoice.payment_failed' and outcome='ignored'),
    'daily',coalesce((select jsonb_agg(to_jsonb(d) order by dia) from daily d),'[]'::jsonb),
    'types',coalesce((select jsonb_agg(to_jsonb(t) order by event_type,outcome) from types t),'[]'::jsonb),
    'renewals',coalesce((select jsonb_agg(to_jsonb(r) order by dia,status) from renewals r),'[]'::jsonb),
    'coverage_start',(select min(received_at) from public.poupa_stripe_teste_v39_events)
  ) into result;
  return result;
end;
$$;
revoke all on function crm_v22_private.premium_summary(date,date) from public, anon, authenticated, service_role;
grant execute on function crm_v22_private.premium_summary(date,date) to authenticated;

create function public.crm_premium_sandbox_v22(p_inicio date,p_fim date)
returns jsonb language sql stable security invoker set search_path = '' as $$
  select crm_v22_private.premium_summary(p_inicio,p_fim);
$$;
revoke all on function public.crm_premium_sandbox_v22(date,date) from public, anon, authenticated, service_role;
grant execute on function public.crm_premium_sandbox_v22(date,date) to authenticated;
