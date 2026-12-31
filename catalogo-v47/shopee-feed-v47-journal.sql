-- Diário de diagnóstico V4.7, apenas ambiente de teste.
-- Sem URLs, identificadores de catálogo, nomes de produtos, dados pessoais ou preços individuais.
create table public.poupa_shopee_feed_teste_v47_journal (
 entry_key text primary key check (entry_key in ('claim','stage-1','stage-2','stage-3','stage-4','stage-5','result')),
 payload jsonb not null check (jsonb_typeof(payload)='object' and octet_length(payload::text)<=12000),
 created_at timestamptz not null default now()
);
alter table public.poupa_shopee_feed_teste_v47_journal enable row level security;
revoke all on table public.poupa_shopee_feed_teste_v47_journal from public, anon, authenticated;
grant select on table public.poupa_shopee_feed_teste_v47_journal to authenticated;
grant insert (entry_key,payload) on table public.poupa_shopee_feed_teste_v47_journal to authenticated;
create policy shopee_feed_v47_admin_read on public.poupa_shopee_feed_teste_v47_journal
 for select to authenticated using ((select auth.uid()) is not null and (select public.crm_is_admin()));
create policy shopee_feed_v47_admin_insert on public.poupa_shopee_feed_teste_v47_journal
 for insert to authenticated with check ((select auth.uid()) is not null and (select public.crm_is_admin()));
