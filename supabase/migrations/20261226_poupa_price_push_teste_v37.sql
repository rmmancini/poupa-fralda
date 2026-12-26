begin;
create table public.poupa_price_push_teste_v37_consent(
 user_id uuid primary key references auth.users(id) on delete cascade,
 device_updated_at timestamptz not null,
 enabled_at timestamptz not null default now()
);
create table public.poupa_price_push_teste_v37_receipts(
 user_id uuid not null references auth.users(id) on delete cascade,
 alert_id uuid not null, revision bigint not null check(revision>0),
 reserved_at timestamptz not null default now(),
 primary key(user_id,alert_id,revision)
);
alter table public.poupa_price_push_teste_v37_consent enable row level security;
alter table public.poupa_price_push_teste_v37_receipts enable row level security;
revoke all on public.poupa_price_push_teste_v37_consent, public.poupa_price_push_teste_v37_receipts from public,anon,authenticated;
grant select,insert,update,delete on public.poupa_price_push_teste_v37_consent to service_role;
grant select,insert on public.poupa_price_push_teste_v37_receipts to service_role;
commit;