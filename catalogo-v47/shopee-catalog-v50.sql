-- V5.0 — área de preparação de candidatos, sem ofertas publicáveis.
-- Nenhuma gravação via cliente; nova autorização e contrato confirmado antes de ingestão.
create table public.poupa_shopee_catalog_teste_v50 (
 shop_id text not null check (shop_id ~ '^[1-9][0-9]{0,19}$'),
 item_id text not null check (item_id ~ '^[1-9][0-9]{0,19}$'),
 nome text not null check (length(nome) between 1 and 300),
 marca text not null check (marca in ('Babysec','Pampers','Huggies','MamyPoko','Turma da Mônica','Pom Pom','Personal','Cremer')),
 tamanho text not null check (tamanho in ('RN','P','M','G','GG','XG','XGG','XXG')),
 quantidade integer not null check (quantidade between 1 and 2000),
 -- Valores provisórios escalados por 100; moeda e semântica não confirmadas.
 preco_catalogo_centavos integer not null check (preco_catalogo_centavos between 1 and 999999999),
 preco_venda_centavos integer not null check (preco_venda_centavos between 1 and preco_catalogo_centavos),
 product_url text not null check (product_url='https://shopee.com.br/product/'||shop_id||'/'||item_id),
 imagem_url text not null check (length(imagem_url) between 10 and 1500 and imagem_url like 'https://%'),
 estado text not null default 'aguardando_validacao' check (estado='aguardando_validacao'),
 publicavel boolean generated always as (false) stored,
 snapshot_at timestamptz not null,
 primary key (shop_id,item_id)
);
alter table public.poupa_shopee_catalog_teste_v50 enable row level security;
revoke all on public.poupa_shopee_catalog_teste_v50 from public, anon, authenticated;
grant select (publicavel) on public.poupa_shopee_catalog_teste_v50 to authenticated;
create policy shopee_catalog_v50_admin_status on public.poupa_shopee_catalog_teste_v50
 for select to authenticated using ((select auth.uid()) is not null and (select public.crm_is_admin()));
comment on table public.poupa_shopee_catalog_teste_v50 is 'Homologação V5.0, sem ingestão liberada nem link comercial. Apenas contagem administrativa; nenhum catálogo publicado.';
