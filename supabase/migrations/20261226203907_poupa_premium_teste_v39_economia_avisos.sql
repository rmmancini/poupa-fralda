-- Sandbox only: simulated purchase ledger and read receipts for active notices.
create table public.poupa_economia_premium_teste_v39 (
  user_id uuid not null default auth.uid() references auth.users(id) on delete cascade,
  purchase_id uuid not null,
  offer_id text not null check (offer_id in ('m80','g64','xg48')),
  packs integer not null check(packs between 1 and 100),
  purchased_on date not null check(purchased_on between date '2020-01-01' and date '2100-01-01'),
  created_at timestamptz not null default now(),
  primary key(user_id,purchase_id)
);
create index poupa_economia_premium_teste_v39_user_date_idx on public.poupa_economia_premium_teste_v39(user_id,purchased_on desc,created_at desc);
create table public.poupa_avisos_lidos_premium_teste_v39 (
  user_id uuid not null default auth.uid() references auth.users(id) on delete cascade,
  notice_key text not null check(length(notice_key) between 1 and 140),
  read_at timestamptz not null default now(),
  primary key(user_id,notice_key)
);
alter table public.poupa_economia_premium_teste_v39 enable row level security;
alter table public.poupa_avisos_lidos_premium_teste_v39 enable row level security;
revoke all on public.poupa_economia_premium_teste_v39,public.poupa_avisos_lidos_premium_teste_v39 from public,anon,authenticated;
grant select,insert,delete on public.poupa_economia_premium_teste_v39 to authenticated;
grant select,insert on public.poupa_avisos_lidos_premium_teste_v39 to authenticated;
create policy premium_own_ledger on public.poupa_economia_premium_teste_v39 for all to authenticated
using(user_id=(select auth.uid()) and (select exists(select 1 from public.poupa_premium_teste_v39_status() s where s.plan='premium')))
with check(user_id=(select auth.uid()) and (select exists(select 1 from public.poupa_premium_teste_v39_status() s where s.plan='premium')));
create policy premium_own_receipts on public.poupa_avisos_lidos_premium_teste_v39 for all to authenticated
using(user_id=(select auth.uid()) and (select exists(select 1 from public.poupa_premium_teste_v39_status() s where s.plan='premium')))
with check(user_id=(select auth.uid()) and (select exists(select 1 from public.poupa_premium_teste_v39_status() s where s.plan='premium')));
create function public.poupa_premium_teste_v39_dashboard(
  p_action text, p_id uuid default null,p_offer text default null,p_packs integer default null,p_day date default null,p_notice text default null
) returns jsonb language plpgsql security invoker set search_path='' as $$
declare
  uid uuid:=auth.uid();
  expiry timestamptz;
  today date:=timezone('America/Sao_Paulo',now())::date;
  start_month date:=date_trunc('month',today::timestamp)::date;
  manage jsonb;
  notices jsonb;
  out_data jsonb;
begin
  if uid is null then raise exception using errcode='42501',message='authentication_required';end if;
  select s.paid_through into expiry from public.poupa_premium_teste_v39_status() s where s.plan='premium';
  if expiry is null or expiry<=now() then raise exception using errcode='42501',message='premium_required';end if;
  manage:=public.poupa_premium_teste_v39_manage('read');
  -- The central displays current active conditions, not push delivery or a background feed.
  with active as (
    select 'price:'||(a->>'offer_id')||':'||(a->>'target_cents')||':'||(a->>'current_cents') as key,
      jsonb_build_object('kind','price','offer_id',a->>'offer_id','target_cents',a->'target_cents','current_cents',a->'current_cents') as body
      from jsonb_array_elements(manage->'alerts') a where (a->>'reached')::boolean
    union all
    select 'stock:'||(s->>'size')||':'||(s->>'recorded_on')||':'||(s->>'units')||':'||(s->>'daily_use')||':'||(s->>'reorder_days'),
      jsonb_build_object('kind','stock','size',s->>'size','estimated_units',s->'estimated_units','days_remaining',s->'days_remaining','depletion_date',s->'depletion_date')
      from jsonb_array_elements(manage->'stock') s where (s->>'needs_reorder')::boolean
  )
  select coalesce(jsonb_agg(body||jsonb_build_object('key',key) order by key),'[]'::jsonb) into notices from active;
  case p_action
  when 'read' then null;
  when 'record' then
    if p_id is null or p_offer is null or p_offer not in ('m80','g64','xg48') or p_packs is null or p_packs not between 1 and 100 or p_day is null or p_day>today or p_day<(today-interval '12 months')::date then raise exception using errcode='22023',message='invalid_purchase'; end if;
    insert into public.poupa_economia_premium_teste_v39(user_id,purchase_id,offer_id,packs,purchased_on)
    values(uid,p_id,p_offer,p_packs,p_day) on conflict(user_id,purchase_id) do nothing;
    if not exists(select 1 from public.poupa_economia_premium_teste_v39 e where e.user_id=uid and e.purchase_id=p_id and e.offer_id=p_offer and e.packs=p_packs and e.purchased_on=p_day) then raise exception using errcode='22023',message='idempotency_conflict';end if;
  when 'delete_record' then
    if p_id is null then raise exception using errcode='22023',message='invalid_purchase';end if;
    delete from public.poupa_economia_premium_teste_v39 where user_id=uid and purchase_id=p_id;
  when 'mark_read' then
    if p_notice is null or not exists(select 1 from jsonb_array_elements(notices) n where n->>'key'=p_notice) then raise exception using errcode='22023',message='invalid_notice';end if;
    insert into public.poupa_avisos_lidos_premium_teste_v39(user_id,notice_key) values(uid,p_notice) on conflict(user_id,notice_key) do nothing;
  else raise exception using errcode='22023',message='invalid_action';
  end case;
  select coalesce(jsonb_agg(n||jsonb_build_object('read',exists(select 1 from public.poupa_avisos_lidos_premium_teste_v39 a where a.user_id=uid and a.notice_key=n->>'key')) order by n->>'key'),'[]'::jsonb)
    into notices from jsonb_array_elements(notices) n;
  with ledger as (
    select e.purchase_id,e.offer_id,e.packs,e.purchased_on,e.created_at,f.pack_units*e.packs as units,
      (f.pack_units*e.packs*f.current_cents)::bigint as spent_cents,
      (f.pack_units*e.packs*greatest(0,f.reference_cents-f.current_cents))::bigint as saved_cents
    from public.poupa_economia_premium_teste_v39 e
    join (values('m80',80,95,107),('g64',64,119,111),('xg48',48,125,145)) f(offer_id,pack_units,current_cents,reference_cents) on f.offer_id=e.offer_id
    where e.user_id=uid and e.purchased_on<=today
  ), recent as (select * from ledger order by purchased_on desc,created_at desc,purchase_id limit 30),
  months as (select (start_month - n*interval '1 month')::date as month from generate_series(0,5) n),
  monthly as (
    select m.month,coalesce(sum(l.spent_cents),0)::bigint as spent_cents,coalesce(sum(l.saved_cents),0)::bigint as saved_cents
      from months m left join ledger l on l.purchased_on>=m.month and l.purchased_on<(m.month+interval '1 month') group by m.month
  )
  select jsonb_build_object('mode','test','fixture',true,'today',today,'paid_through',expiry,
      'month',jsonb_build_object('spent_cents',coalesce(sum(spent_cents) filter(where purchased_on>=start_month),0),'saved_cents',coalesce(sum(saved_cents) filter(where purchased_on>=start_month),0),'units',coalesce(sum(units) filter(where purchased_on>=start_month),0)),
      'total',jsonb_build_object('spent_cents',coalesce(sum(spent_cents),0),'saved_cents',coalesce(sum(saved_cents),0),'units',coalesce(sum(units),0),'records',count(*)),
      'history',(select jsonb_agg(to_jsonb(m) order by month) from monthly),
      'records',(select coalesce(jsonb_agg(to_jsonb(r)-'created_at' order by purchased_on desc,created_at desc,purchase_id),'[]'::jsonb) from recent r),
      'notices',notices)
    into out_data from ledger;
  return out_data;
end;
$$;
revoke all on function public.poupa_premium_teste_v39_dashboard(text,uuid,text,integer,date,text) from public,anon;
grant execute on function public.poupa_premium_teste_v39_dashboard(text,uuid,text,integer,date,text) to authenticated;
comment on function public.poupa_premium_teste_v39_dashboard(text,uuid,text,integer,date,text) is 'Sandbox only. Synthetic purchase savings and current notices; owner+entitlement RLS; no real purchases, push or emails.';
