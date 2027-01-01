-- Diário exclusivo da única prova autorizada V5.0.
-- Sem acesso via clientes, sem mudanças em dados ou políticas existentes.
create table public.poupa_shopee_short_link_teste_v50_journal (
 entry_key text primary key check(entry_key in ('claim','result')),
 payload jsonb not null check(jsonb_typeof(payload)='object' and octet_length(payload::text)<=8192),
 created_at timestamptz not null default now()
);
alter table public.poupa_shopee_short_link_teste_v50_journal enable row level security;
revoke all on public.poupa_shopee_short_link_teste_v50_journal from public,anon,authenticated,service_role;
grant insert(entry_key,payload) on public.poupa_shopee_short_link_teste_v50_journal to service_role;
