begin;
create table public.poupa_push_teste_v35_keys (
 id integer primary key check(id=1), public_key text not null check(length(public_key)=87), private_key text not null check(length(private_key)=43)
);
create table public.poupa_push_teste_v35_devices (
 user_id uuid primary key references auth.users(id) on delete cascade,
 endpoint text not null unique check(length(endpoint) between 20 and 2048),
 p256dh text not null check(length(p256dh)=87), auth text not null check(length(auth)=22),
 updated_at timestamptz not null default now()
);
create table public.poupa_push_teste_v35_rate (
 user_id uuid not null references auth.users(id) on delete cascade,
 day date not null, sent_count integer not null check(sent_count between 1 and 3),
 last_at timestamptz not null, primary key(user_id,day)
);
alter table public.poupa_push_teste_v35_keys enable row level security;
alter table public.poupa_push_teste_v35_devices enable row level security;
alter table public.poupa_push_teste_v35_rate enable row level security;
revoke all on public.poupa_push_teste_v35_keys,public.poupa_push_teste_v35_devices,public.poupa_push_teste_v35_rate from public,anon,authenticated;
grant select,insert on public.poupa_push_teste_v35_keys to service_role;
grant select,insert,update,delete on public.poupa_push_teste_v35_devices,public.poupa_push_teste_v35_rate to service_role;
commit;