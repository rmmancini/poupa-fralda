create table public.poupa_push_premium_teste_v39_rate (
 user_id uuid not null references auth.users(id) on delete cascade,
 day date not null,
 attempts integer not null check(attempts between 1 and 5),
 primary key(user_id,day)
);
alter table public.poupa_push_premium_teste_v39_rate enable row level security;
revoke all on public.poupa_push_premium_teste_v39_rate from public,anon,authenticated;
grant select,insert,update on public.poupa_push_premium_teste_v39_rate to service_role;
