-- Isolated test entitlement only. No existing app tables or billing accounts are changed.
create table public.poupa_premium_teste_v39_entitlements (
  user_id uuid primary key references auth.users(id) on delete cascade,
  status text not null default 'pending' check (status in ('pending','active','cancel_at_period_end','past_due','cancelled','expired','refunded','disputed')),
  paid_from timestamptz,
  paid_through timestamptz,
  price_cents integer not null default 990 check (price_cents = 990),
  currency text not null default 'BRL' check (currency = 'BRL'),
  updated_at timestamptz not null default now(),
  check ((paid_from is null and paid_through is null) or
         (paid_from is not null and paid_through is not null and paid_through > paid_from)),
  check (status not in ('active','cancel_at_period_end') or (paid_from is not null and paid_through is not null))
);
alter table public.poupa_premium_teste_v39_entitlements enable row level security;
revoke all on table public.poupa_premium_teste_v39_entitlements from public, anon, authenticated;
grant select on table public.poupa_premium_teste_v39_entitlements to authenticated;
grant select, insert, update, delete on table public.poupa_premium_teste_v39_entitlements to service_role;
create policy premium_test_read_own on public.poupa_premium_teste_v39_entitlements
for select to authenticated using ((select auth.uid()) = user_id);

create function public.poupa_premium_teste_v39_status()
returns table (plan text, subscription_status text, paid_through timestamptz, price_cents integer, currency text)
language sql stable security invoker set search_path = ''
as $$
  select
    case when e.status in ('active','cancel_at_period_end','past_due')
        and e.paid_from <= now() and e.paid_through > now()
      then 'premium' else 'free' end,
    case when e.status in ('active','cancel_at_period_end','past_due') and e.paid_through <= now()
      then 'expired' else coalesce(e.status,'none') end,
    e.paid_through, 990, 'BRL'
  from (select auth.uid() as uid) u
  left join public.poupa_premium_teste_v39_entitlements e on e.user_id = u.uid
  where u.uid is not null;
$$;
revoke all on function public.poupa_premium_teste_v39_status() from public, anon, authenticated;
grant execute on function public.poupa_premium_teste_v39_status() to authenticated;
comment on table public.poupa_premium_teste_v39_entitlements is 'Sandbox entitlement only. Never use in production. Only a trusted verified payment integration may write rows. No payment provider connected yet.';
