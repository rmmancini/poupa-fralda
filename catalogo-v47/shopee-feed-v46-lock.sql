-- Trava descartável de homologação. Sem dados de usuário ou de ofertas.
-- Único valor válido; clientes não podem ler, modificar, remover ou resetar.
create table public.poupa_shopee_feed_teste_v46_once (
 run_key text primary key check (run_key = 'v46-2026-12-31')
);
alter table public.poupa_shopee_feed_teste_v46_once enable row level security;
revoke all on table public.poupa_shopee_feed_teste_v46_once from public, anon, authenticated;
grant insert on table public.poupa_shopee_feed_teste_v46_once to authenticated;
create policy shopee_feed_v46_admin_claim on public.poupa_shopee_feed_teste_v46_once
 for insert to authenticated with check ((select auth.uid()) is not null and (select public.crm_is_admin()));
