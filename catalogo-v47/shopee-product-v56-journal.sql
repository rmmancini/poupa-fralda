-- Diário exclusivo da única consulta por produto autorizada para V5.6.
create table public.poupa_shopee_product_teste_v56_journal (
 entry_key text primary key check(entry_key in ('claim','result')),
 payload jsonb not null check(jsonb_typeof(payload)='object' and octet_length(payload::text)<=8192),
 created_at timestamptz not null default now()
);
alter table public.poupa_shopee_product_teste_v56_journal enable row level security;
revoke all on public.poupa_shopee_product_teste_v56_journal from public,anon,authenticated,service_role;
grant select,insert on public.poupa_shopee_product_teste_v56_journal to service_role;
