-- Sandbox-only billing reconciliation; existing production data is untouched.
alter table public.poupa_stripe_teste_v39_intents
  add column stripe_subscription_id text unique check (stripe_subscription_id is null or stripe_subscription_id ~ '^sub_[A-Za-z0-9]+$'),
  add column stripe_customer_id text check (stripe_customer_id is null or stripe_customer_id ~ '^cus_[A-Za-z0-9]+$'),
  add column stripe_paid_invoice_id text check (stripe_paid_invoice_id is null or stripe_paid_invoice_id ~ '^in_[A-Za-z0-9]+$'),
  add column stripe_paid_charge_id text check (stripe_paid_charge_id is null or stripe_paid_charge_id ~ '^ch_[A-Za-z0-9]+$'),
  add column lease_token uuid,
  add column lease_until timestamptz;
create table public.poupa_stripe_teste_v39_events (
  event_id text primary key check (event_id ~ '^evt_[A-Za-z0-9]+$'),
  event_type text not null check (length(event_type) <= 100),
  outcome text not null check (outcome in ('applied','ignored')),
  received_at timestamptz not null default now()
);
alter table public.poupa_stripe_teste_v39_events enable row level security;
revoke all on table public.poupa_stripe_teste_v39_events from public, anon, authenticated;
grant select, insert on table public.poupa_stripe_teste_v39_events to service_role;

create function public.poupa_stripe_teste_v39_claim(p_user_id uuid,p_intent_id uuid,p_event_id text,p_token uuid)
returns jsonb language plpgsql security invoker set search_path = '' as $$
declare i public.poupa_stripe_teste_v39_intents%rowtype;
begin
  if exists(select 1 from public.poupa_stripe_teste_v39_events where event_id=p_event_id) then
    return jsonb_build_object('result','duplicate');
  end if;
  select * into i from public.poupa_stripe_teste_v39_intents where user_id=p_user_id and intent_id=p_intent_id for update;
  if not found or i.stripe_checkout_id is null then return jsonb_build_object('result','unbound'); end if;
  if exists(select 1 from public.poupa_stripe_teste_v39_events where event_id=p_event_id) then
    return jsonb_build_object('result','duplicate');
  end if;
  if i.lease_until > now() then return jsonb_build_object('result','busy'); end if;
  update public.poupa_stripe_teste_v39_intents set lease_token=p_token,lease_until=now()+interval '90 seconds' where user_id=p_user_id;
  return jsonb_build_object('result','claimed','checkout_id',i.stripe_checkout_id,'subscription_id',i.stripe_subscription_id,'customer_id',i.stripe_customer_id,'paid_invoice_id',i.stripe_paid_invoice_id,'paid_charge_id',i.stripe_paid_charge_id);
end $$;
revoke all on function public.poupa_stripe_teste_v39_claim(uuid,uuid,text,uuid) from public,anon,authenticated;
grant execute on function public.poupa_stripe_teste_v39_claim(uuid,uuid,text,uuid) to service_role;

create function public.poupa_stripe_teste_v39_finish(p_user_id uuid,p_intent_id uuid,p_token uuid,p_event_id text,p_event_type text,p_subscription_id text,p_customer_id text,p_status text,p_paid_from timestamptz,p_paid_through timestamptz,p_invoice_id text,p_charge_id text)
returns jsonb language plpgsql security invoker set search_path = '' as $$
declare i public.poupa_stripe_teste_v39_intents%rowtype;
begin
  select * into i from public.poupa_stripe_teste_v39_intents where user_id=p_user_id and intent_id=p_intent_id for update;
  if not found or i.lease_token is distinct from p_token or i.lease_until is null or i.lease_until<=now() then raise exception 'lease invalid'; end if;
  if (i.stripe_subscription_id is not null and i.stripe_subscription_id<>p_subscription_id) or (i.stripe_customer_id is not null and i.stripe_customer_id<>p_customer_id) or p_subscription_id is null or p_customer_id is null then raise exception 'binding mismatch'; end if;
  if p_status in ('active','cancel_at_period_end','past_due') and (p_invoice_id is null or p_charge_id is null or p_paid_from is null or p_paid_through is null or p_paid_through<=p_paid_from) then raise exception 'paid proof missing'; end if;
  insert into public.poupa_stripe_teste_v39_events(event_id,event_type,outcome) values(p_event_id,p_event_type,'applied') on conflict(event_id) do nothing;
  if not found then
    update public.poupa_stripe_teste_v39_intents set lease_token=null,lease_until=null where user_id=p_user_id;
    return jsonb_build_object('result','duplicate');
  end if;
  insert into public.poupa_premium_teste_v39_entitlements(user_id,status,paid_from,paid_through,price_cents,currency,updated_at)
    values(p_user_id,p_status,p_paid_from,p_paid_through,990,'BRL',now())
    on conflict(user_id) do update set status=excluded.status,paid_from=excluded.paid_from,paid_through=excluded.paid_through,updated_at=now();
  update public.poupa_stripe_teste_v39_intents set stripe_subscription_id=p_subscription_id,stripe_customer_id=p_customer_id,stripe_paid_invoice_id=p_invoice_id,stripe_paid_charge_id=p_charge_id,lease_token=null,lease_until=null where user_id=p_user_id;
  return jsonb_build_object('result','applied');
end $$;
revoke all on function public.poupa_stripe_teste_v39_finish(uuid,uuid,uuid,text,text,text,text,text,timestamptz,timestamptz,text,text) from public,anon,authenticated;
grant execute on function public.poupa_stripe_teste_v39_finish(uuid,uuid,uuid,text,text,text,text,text,timestamptz,timestamptz,text,text) to service_role;

create function public.poupa_stripe_teste_v39_release(p_user_id uuid,p_intent_id uuid,p_token uuid)
returns void language sql security invoker set search_path = '' as $$
  update public.poupa_stripe_teste_v39_intents set lease_token=null,lease_until=null where user_id=p_user_id and intent_id=p_intent_id and lease_token=p_token;
$$;
revoke all on function public.poupa_stripe_teste_v39_release(uuid,uuid,uuid) from public,anon,authenticated;
grant execute on function public.poupa_stripe_teste_v39_release(uuid,uuid,uuid) to service_role;
