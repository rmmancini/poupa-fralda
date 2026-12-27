create table public.poupa_precos_reais_teste_v39 (
 offer_key text not null check (offer_key ~ '^[a-f0-9]{64}$'),
 collected_at timestamptz not null, expires_at timestamptz not null check (expires_at>collected_at),
 produto text not null check (length(produto) between 1 and 160),
 loja text not null check (length(loja) between 1 and 160),
 unidades integer not null check (unidades between 1 and 10000),
 total_cents integer not null check (total_cents between 1 and 10000000),
 primary key(offer_key,collected_at)
);
create table public.poupa_alertas_reais_premium_teste_v39 (
 user_id uuid not null references auth.users(id) on delete cascade,
 offer_key text not null check (offer_key ~ '^[a-f0-9]{64}$'),
 target_cents integer not null check (target_cents between 1 and 100000),
 primary key(user_id,offer_key)
);
alter table public.poupa_precos_reais_teste_v39 enable row level security;
alter table public.poupa_alertas_reais_premium_teste_v39 enable row level security;
revoke all on public.poupa_precos_reais_teste_v39, public.poupa_alertas_reais_premium_teste_v39 from public,anon,authenticated;
grant select,insert on public.poupa_precos_reais_teste_v39 to service_role;
grant select,insert,update,delete on public.poupa_alertas_reais_premium_teste_v39 to service_role;