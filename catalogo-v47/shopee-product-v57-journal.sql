-- New test-only append-only journal; no change to previous tables.
create table public.poupa_shopee_product_teste_v57_journal (
 entry_key text primary key check(entry_key ~ '^(claim|result)_p[1-8]$'),
 payload jsonb not null check(jsonb_typeof(payload)='object' and octet_length(payload::text)<=8192),
 created_at timestamptz not null default now()
);
alter table public.poupa_shopee_product_teste_v57_journal enable row level security;
revoke all on public.poupa_shopee_product_teste_v57_journal from public,anon,authenticated,service_role;
grant select,insert on public.poupa_shopee_product_teste_v57_journal to service_role;
