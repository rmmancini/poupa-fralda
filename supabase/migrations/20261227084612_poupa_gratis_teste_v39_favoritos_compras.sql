create table public.poupa_favoritos_gratis_teste_v39 (
 user_id uuid not null references auth.users(id) on delete cascade,
 offer_key text not null check(offer_key ~ '^[0-9a-f]{64}$'),
 produto text not null check(length(trim(produto)) between 1 and 160),
 marca text not null check(length(trim(marca)) between 1 and 160),
 loja text not null check(length(trim(loja)) between 1 and 160),
 tamanho text not null check(tamanho in ('RN','P','M','G','XG','XXG')),
 tipo text not null check(tipo in ('Descartável','Ecológica/premium','Calça (pants)')),
 unidades integer not null check(unidades between 1 and 10000),
 preco_centavos integer not null check(preco_centavos between 1 and 10000000),
 url text not null check(length(url) between 12 and 2000 and url ~ '^https://[^/@[:space:]]+(/|$)' and url !~ '[[:cntrl:]]'),
 coletado_em timestamptz not null,
 criado_em timestamptz not null default now(),
 primary key(user_id,offer_key)
);
create table public.poupa_compras_gratis_teste_v39 (
 user_id uuid not null references auth.users(id) on delete cascade,
 purchase_id uuid not null,
 data date not null check(data>=date '2000-01-01' and data<=timezone('America/Sao_Paulo',now())::date),
 produto text not null check(length(trim(produto)) between 1 and 160),
 loja text not null check(length(trim(loja)) between 1 and 160),
 tamanho text not null check(tamanho in ('RN','P','M','G','XG','XXG')),
 unidades integer not null check(unidades between 1 and 10000),
 preco_centavos integer not null check(preco_centavos between 1 and 10000000),
 criado_em timestamptz not null default now(),
 primary key(user_id,purchase_id)
);
create index poupa_compras_gratis_teste_v39_data_idx on public.poupa_compras_gratis_teste_v39(user_id,data desc,criado_em desc);
alter table public.poupa_favoritos_gratis_teste_v39 enable row level security;
alter table public.poupa_compras_gratis_teste_v39 enable row level security;
revoke all on public.poupa_favoritos_gratis_teste_v39,public.poupa_compras_gratis_teste_v39 from public,anon,authenticated;
grant select,insert,delete on public.poupa_favoritos_gratis_teste_v39,public.poupa_compras_gratis_teste_v39 to authenticated;
create policy favoritos_own_select on public.poupa_favoritos_gratis_teste_v39 for select to authenticated using ((select auth.uid())=user_id);
create policy favoritos_own_insert on public.poupa_favoritos_gratis_teste_v39 for insert to authenticated with check ((select auth.uid())=user_id);
create policy favoritos_own_delete on public.poupa_favoritos_gratis_teste_v39 for delete to authenticated using ((select auth.uid())=user_id);
create policy compras_gratis_own_select on public.poupa_compras_gratis_teste_v39 for select to authenticated using ((select auth.uid())=user_id);
create policy compras_gratis_own_insert on public.poupa_compras_gratis_teste_v39 for insert to authenticated with check ((select auth.uid())=user_id);
create policy compras_gratis_own_delete on public.poupa_compras_gratis_teste_v39 for delete to authenticated using ((select auth.uid())=user_id);
comment on table public.poupa_favoritos_gratis_teste_v39 is 'Sandbox only; saved price snapshots, not current or verified prices.';
comment on table public.poupa_compras_gratis_teste_v39 is 'Sandbox only; manually recorded test purchases, no financial transactions or official history.';
