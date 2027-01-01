-- Test-only latest manual observations. Existing tables/functions are not altered.
create table public.poupa_shopee_catalog_teste_v54_reviews (
  user_id uuid not null,
  product_url text not null check (product_url ~ '^https://shopee[.]com[.]br/product/[1-9][0-9]{0,19}/[1-9][0-9]{0,19}$'),
  tamanho text not null check (tamanho in ('RN','P','M','G','GG','XG','XGG','XXG')),
  quantidade integer not null check (quantidade between 1 and 2000),
  preco_centavos integer not null check (preco_centavos between 1 and 999999999),
  moeda text not null default 'BRL' check (moeda = 'BRL'),
  conferido_em timestamptz not null default now(),
  primary key (user_id, product_url)
);
alter table public.poupa_shopee_catalog_teste_v54_reviews enable row level security;
revoke all on public.poupa_shopee_catalog_teste_v54_reviews from public, anon, authenticated, service_role;
grant select, insert, update on public.poupa_shopee_catalog_teste_v54_reviews to service_role;
