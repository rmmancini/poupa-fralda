-- Separate sandbox tables; never read or mutate the official catalog, purchases or stock.
create table public.poupa_alertas_premium_teste_v39 (
  user_id uuid not null default auth.uid() references auth.users(id) on delete cascade,
  offer_id text not null check (offer_id in ('m80','g64','xg48')),
  target_cents integer not null check (target_cents between 1 and 2000),
  primary key(user_id,offer_id)
);
create table public.poupa_estoque_premium_teste_v39 (
  user_id uuid not null default auth.uid() references auth.users(id) on delete cascade,
  size text not null check (size in ('RN','P','M','G','XG','XXG')),
  units integer not null check(units between 0 and 100000),
  daily_use integer not null check(daily_use between 1 and 50),
  reorder_days integer not null check(reorder_days between 1 and 30),
  recorded_on date not null default (timezone('America/Sao_Paulo',now())::date),
  primary key(user_id,size)
);
alter table public.poupa_alertas_premium_teste_v39 enable row level security;
alter table public.poupa_estoque_premium_teste_v39 enable row level security;
revoke all on public.poupa_alertas_premium_teste_v39,public.poupa_estoque_premium_teste_v39 from public,anon,authenticated;
grant select,insert,update,delete on public.poupa_alertas_premium_teste_v39,public.poupa_estoque_premium_teste_v39 to authenticated;
create policy premium_own_alerts on public.poupa_alertas_premium_teste_v39
for all to authenticated using (
  user_id=(select auth.uid()) and (select exists(select 1 from public.poupa_premium_teste_v39_status() s where s.plan='premium'))
) with check (
  user_id=(select auth.uid()) and (select exists(select 1 from public.poupa_premium_teste_v39_status() s where s.plan='premium'))
);
create policy premium_own_stock on public.poupa_estoque_premium_teste_v39
for all to authenticated using (
  user_id=(select auth.uid()) and (select exists(select 1 from public.poupa_premium_teste_v39_status() s where s.plan='premium'))
) with check (
  user_id=(select auth.uid()) and (select exists(select 1 from public.poupa_premium_teste_v39_status() s where s.plan='premium'))
);
create function public.poupa_premium_teste_v39_manage(
  p_action text, p_key text default null, p_target integer default null,
  p_units integer default null, p_daily integer default null, p_reorder integer default null
) returns jsonb language plpgsql security invoker set search_path='' as $$
declare
  uid uuid := auth.uid();
  expiry timestamptz;
  today date := timezone('America/Sao_Paulo',now())::date;
  alerts jsonb;
  stock jsonb;
begin
  if uid is null then raise exception using errcode='42501',message='authentication_required'; end if;
  select s.paid_through into expiry from public.poupa_premium_teste_v39_status() s where s.plan='premium';
  if expiry is null or expiry<=now() then raise exception using errcode='42501',message='premium_required'; end if;
  case p_action
  when 'read' then null;
  when 'save_alert' then
    if p_key is null or p_key not in ('m80','g64','xg48') or p_target is null or p_target not between 1 and 2000 then raise exception using errcode='22023',message='invalid_alert'; end if;
    insert into public.poupa_alertas_premium_teste_v39(user_id,offer_id,target_cents) values(uid,p_key,p_target)
    on conflict(user_id,offer_id) do update set target_cents=excluded.target_cents;
  when 'delete_alert' then
    if p_key is null or p_key not in ('m80','g64','xg48') then raise exception using errcode='22023',message='invalid_alert'; end if;
    delete from public.poupa_alertas_premium_teste_v39 where user_id=uid and offer_id=p_key;
  when 'save_stock' then
    if p_key is null or p_key not in ('RN','P','M','G','XG','XXG') or p_units is null or p_units not between 0 and 100000 or p_daily is null or p_daily not between 1 and 50 or p_reorder is null or p_reorder not between 1 and 30 then raise exception using errcode='22023',message='invalid_stock'; end if;
    insert into public.poupa_estoque_premium_teste_v39(user_id,size,units,daily_use,reorder_days,recorded_on)
      values(uid,p_key,p_units,p_daily,p_reorder,today)
      on conflict(user_id,size) do update set units=excluded.units,daily_use=excluded.daily_use,reorder_days=excluded.reorder_days,recorded_on=excluded.recorded_on;
  when 'delete_stock' then
    if p_key is null or p_key not in ('RN','P','M','G','XG','XXG') then raise exception using errcode='22023',message='invalid_stock'; end if;
    delete from public.poupa_estoque_premium_teste_v39 where user_id=uid and size=p_key;
  else raise exception using errcode='22023',message='invalid_action';
  end case;
  select coalesce(jsonb_agg(jsonb_build_object('offer_id',a.offer_id,'target_cents',a.target_cents,'current_cents',f.cents,'reached',f.cents<=a.target_cents) order by a.offer_id),'[]'::jsonb)
    into alerts from public.poupa_alertas_premium_teste_v39 a
    join (values('m80',95),('g64',119),('xg48',125)) f(offer,cents) on f.offer=a.offer_id where a.user_id=uid;
  select coalesce(jsonb_agg(jsonb_build_object('size',s.size,'units',s.units,'daily_use',s.daily_use,'reorder_days',s.reorder_days,
    'recorded_on',s.recorded_on,'estimated_units',q.remaining,'days_remaining',q.remaining/s.daily_use,'depletion_date',today+(q.remaining/s.daily_use),
    'needs_reorder',q.remaining<=s.daily_use*s.reorder_days) order by array_position(array['RN','P','M','G','XG','XXG'],s.size)),'[]'::jsonb)
    into stock from public.poupa_estoque_premium_teste_v39 s
    cross join lateral (select greatest(0,s.units - greatest(0,least(100000,today-s.recorded_on))*s.daily_use) as remaining) q where s.user_id=uid;
  return jsonb_build_object('mode','test','fixture',true,'alerts',alerts,'stock',stock,'paid_through',expiry);
end;
$$;
revoke all on function public.poupa_premium_teste_v39_manage(text,text,integer,integer,integer,integer) from public,anon;
grant execute on function public.poupa_premium_teste_v39_manage(text,text,integer,integer,integer,integer) to authenticated;
comment on function public.poupa_premium_teste_v39_manage(text,text,integer,integer,integer,integer) is 'Sandbox only. Owner and paid entitlement checked on every request; fictional catalog and test preferences.';
