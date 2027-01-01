-- Diário de diagnóstico V4.9, apenas ambiente de teste.
-- Sem URLs, identificadores de catálogo, nomes de produtos, dados pessoais ou preços individuais.
create table public.poupa_shopee_category_teste_v49_journal (
 entry_key text primary key check (entry_key in ('claim-1','result-1','claim-2','result-2')),
 payload jsonb not null check (jsonb_typeof(payload)='object' and octet_length(payload::text)<=12000),
 created_at timestamptz not null default now()
);
alter table public.poupa_shopee_category_teste_v49_journal enable row level security;
revoke all on table public.poupa_shopee_category_teste_v49_journal from public, anon, authenticated;
grant select on table public.poupa_shopee_category_teste_v49_journal to authenticated;
grant insert (entry_key,payload) on table public.poupa_shopee_category_teste_v49_journal to authenticated;
create policy shopee_category_v49_admin_read on public.poupa_shopee_category_teste_v49_journal
 for select to authenticated using ((select auth.uid()) is not null and (select public.crm_is_admin()));
create policy shopee_category_v49_admin_insert on public.poupa_shopee_category_teste_v49_journal
 for insert to authenticated with check ((select auth.uid()) is not null and (select public.crm_is_admin()));
