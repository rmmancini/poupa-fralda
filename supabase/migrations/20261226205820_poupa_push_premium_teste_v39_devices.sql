create table public.poupa_push_premium_teste_v39_devices (
  endpoint text primary key check (length(endpoint) between 20 and 2048),
  user_id uuid not null references auth.users(id) on delete cascade,
  p256dh text not null check (length(p256dh)=87),
  auth text not null check (length(auth)=22),
  enabled_at timestamptz not null default now(),
  last_test_at timestamptz,
  last_auto_at timestamptz,
  sent_keys text[] not null default '{}' check (cardinality(sent_keys)<=64)
);
create index poupa_push_premium_teste_v39_devices_uid_idx on public.poupa_push_premium_teste_v39_devices(user_id);
alter table public.poupa_push_premium_teste_v39_devices enable row level security;
revoke all on public.poupa_push_premium_teste_v39_devices from public, anon, authenticated;
grant select,insert,update,delete on public.poupa_push_premium_teste_v39_devices to service_role;
comment on table public.poupa_push_premium_teste_v39_devices is 'Sandbox V3.9 only. Explicit per-device opt-in; service role only; never expose endpoints or key material.';
