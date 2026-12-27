create table public.poupa_compras_vinculos_reais_teste_v39 (
 user_id uuid not null,
 purchase_id uuid not null,
 offer_key text not null check (offer_key ~ '^[a-f0-9]{64}$'),
 pack_units integer not null check (pack_units between 1 and 10000),
 primary key(user_id,purchase_id),
 foreign key(user_id,purchase_id) references public.poupa_compras_gratis_teste_v39(user_id,purchase_id) on delete cascade
);
alter table public.poupa_compras_vinculos_reais_teste_v39 enable row level security;
revoke all on public.poupa_compras_vinculos_reais_teste_v39 from public,anon,authenticated;
grant select,insert on public.poupa_compras_vinculos_reais_teste_v39 to service_role;

create function public.poupa_economia_real_teste_v39_record(p_uid uuid,p_id uuid,p_key text,p_pack integer,p_data date,p_produto text,p_loja text,p_tamanho text,p_units integer,p_cents integer)
returns void language plpgsql security invoker set search_path = '' as $$
begin
 if not exists(select 1 from public.poupa_premium_teste_v39_entitlements e where e.user_id=p_uid and e.status in ('active','cancel_at_period_end','past_due') and e.price_cents=990 and e.currency='BRL' and e.paid_from<=now() and e.paid_through>now()) then raise exception 'premium required' using errcode='42501'; end if;
 if p_pack is null or p_pack<1 or p_units is null or p_units<1 or p_units%p_pack<>0 or not exists(select 1 from public.poupa_precos_reais_teste_v39 o where o.offer_key=p_key and o.unidades=p_pack and o.produto=p_produto and o.loja=p_loja) then raise exception 'invalid offer'; end if;
 insert into public.poupa_compras_gratis_teste_v39(user_id,purchase_id,data,produto,loja,tamanho,unidades,preco_centavos)
 values(p_uid,p_id,p_data,p_produto,p_loja,p_tamanho,p_units,p_cents) on conflict(user_id,purchase_id) do nothing;
 if not exists(select 1 from public.poupa_compras_gratis_teste_v39 b where b.user_id=p_uid and b.purchase_id=p_id and b.data=p_data and b.produto=p_produto and b.loja=p_loja and b.tamanho=p_tamanho and b.unidades=p_units and b.preco_centavos=p_cents) then raise exception 'purchase conflict'; end if;
 insert into public.poupa_compras_vinculos_reais_teste_v39(user_id,purchase_id,offer_key,pack_units)
 values(p_uid,p_id,p_key,p_pack) on conflict(user_id,purchase_id) do nothing;
 if not exists(select 1 from public.poupa_compras_vinculos_reais_teste_v39 v where v.user_id=p_uid and v.purchase_id=p_id and v.offer_key=p_key and v.pack_units=p_pack) then raise exception 'link conflict'; end if;
end $$;
revoke all on function public.poupa_economia_real_teste_v39_record(uuid,uuid,text,integer,date,text,text,text,integer,integer) from public,anon,authenticated;
grant execute on function public.poupa_economia_real_teste_v39_record(uuid,uuid,text,integer,date,text,text,text,integer,integer) to service_role;

create function public.poupa_economia_real_teste_v39_report(p_uid uuid)
returns jsonb language sql stable security invoker set search_path='' as $$
 with eligible as (select 1 from public.poupa_premium_teste_v39_entitlements e where e.user_id=p_uid and e.status in ('active','cancel_at_period_end','past_due') and e.price_cents=990 and e.currency='BRL' and e.paid_from<=now() and e.paid_through>now()),
 base as (
  select b.purchase_id,b.data,b.produto,b.loja,b.unidades,b.preco_centavos,
  count(o.collected_at) as observations,
  case when count(o.collected_at)>=2 then round(avg(o.total_cents::numeric)*b.unidades/v.pack_units)::bigint end as reference_cents
  from public.poupa_compras_gratis_teste_v39 b
  left join public.poupa_compras_vinculos_reais_teste_v39 v on v.user_id=b.user_id and v.purchase_id=b.purchase_id
  left join public.poupa_precos_reais_teste_v39 o on o.offer_key=v.offer_key and o.unidades=v.pack_units and o.produto=b.produto and o.loja=b.loja
    and o.collected_at>=((b.data-30)::timestamp at time zone 'America/Sao_Paulo') and o.collected_at<(b.data::timestamp at time zone 'America/Sao_Paulo')
  where b.user_id=p_uid and exists(select 1 from eligible)
  group by b.purchase_id,b.data,b.produto,b.loja,b.unidades,b.preco_centavos,v.pack_units
 ),
 diff as (select *,reference_cents-preco_centavos as difference_cents from base),
 totals as (select count(*) as purchases,count(reference_cents) as comparable,coalesce(sum(preco_centavos),0) as spent_cents,sum(difference_cents) as net_cents from diff),
 month as (select count(*) as purchases,count(reference_cents) as comparable,coalesce(sum(preco_centavos),0) as spent_cents,sum(difference_cents) as net_cents from diff where data>=date_trunc('month',timezone('America/Sao_Paulo',now()))::date),
 recent as (select * from diff order by data desc,purchase_id limit 50)
 select case when exists(select 1 from eligible) then jsonb_build_object('total',(select to_jsonb(t) from totals t),'month',(select to_jsonb(m) from month m),'recent',coalesce((select jsonb_agg(to_jsonb(r) order by r.data desc,r.purchase_id) from recent r),'[]'::jsonb)) else null end
$$;
revoke all on function public.poupa_economia_real_teste_v39_report(uuid) from public,anon,authenticated;
grant execute on function public.poupa_economia_real_teste_v39_report(uuid) to service_role;