-- Isolated checkout reservations. Only the service role can read/write.
create table public.poupa_stripe_teste_v39_intents (
  user_id uuid primary key references auth.users(id) on delete cascade,
  intent_id uuid not null default gen_random_uuid() unique,
  stripe_checkout_id text unique check (stripe_checkout_id is null or stripe_checkout_id ~ '^cs_test_[A-Za-z0-9_]+$'),
  created_at timestamptz not null default now()
);
alter table public.poupa_stripe_teste_v39_intents enable row level security;
revoke all on table public.poupa_stripe_teste_v39_intents from public, anon, authenticated;
grant select, insert, update, delete on table public.poupa_stripe_teste_v39_intents to service_role;
comment on table public.poupa_stripe_teste_v39_intents is 'Sandbox only. One persistent idempotency reservation per account. Never grant direct client access. No live charges.';
