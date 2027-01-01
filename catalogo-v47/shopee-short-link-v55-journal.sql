-- Exclusive V5.5 test journal, append-only, two fixed products.
create table public.poupa_shopee_short_link_teste_v55_journal (
 entry_key text primary key check(entry_key in ('claim_huggies','result_huggies','destination_huggies','claim_personal','result_personal','destination_personal')),
 payload jsonb not null check(jsonb_typeof(payload)='object' and octet_length(payload::text)<=8192),
 created_at timestamptz not null default now()
);
alter table public.poupa_shopee_short_link_teste_v55_journal enable row level security;
revoke all on public.poupa_shopee_short_link_teste_v55_journal from public,anon,authenticated,service_role;
grant select, insert on public.poupa_shopee_short_link_teste_v55_journal to service_role;
