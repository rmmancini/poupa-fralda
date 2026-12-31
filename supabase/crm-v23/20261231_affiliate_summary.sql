-- V2.3 CRM: aggregate existing sources, read-only, no changes to existing RLS.
create schema crm_v23_private;
revoke all on schema crm_v23_private from public, anon, authenticated;
grant usage on schema crm_v23_private to authenticated;
create function crm_v23_private.affiliate_summary(p_ambiente text,p_inicio date,p_fim date)
returns jsonb language plpgsql stable security definer set search_path='' as $$
declare
  result jsonb;
  today date := (now() at time zone 'America/Sao_Paulo')::date;
begin
  if auth.uid() is null or public.crm_is_admin() is distinct from true then
    raise exception 'Acesso nao autorizado' using errcode='42501';
  end if;
  if p_ambiente is null or p_ambiente not in ('teste','producao') or p_inicio is null or p_fim is null
    or p_inicio>p_fim or p_fim>today or p_fim-p_inicio>365 then
    raise exception 'Parametros invalidos' using errcode='22023';
  end if;
  with partners as (
    select p.nome loja,p.situacao,p.consultado_em,
      (select count(*) from awin_teste_v40.catalogos c where c.parceiro_id=p.id) catalogos,
      (select count(*) from awin_teste_v40.catalogos c where c.parceiro_id=p.id and c.disponivel) catalogos_disponiveis,
      (select count(*) from awin_teste_v40.ofertas o join awin_teste_v40.catalogos c on c.id=o.catalogo_id where c.parceiro_id=p.id) ofertas,
      (select count(*) from awin_teste_v40.ofertas o join awin_teste_v40.catalogos c on c.id=o.catalogo_id where c.parceiro_id=p.id and o.moeda='BRL' and o.preco>0) precos_brl,
      (select count(*) from awin_teste_v40.ofertas o join awin_teste_v40.catalogos c on c.id=o.catalogo_id where c.parceiro_id=p.id and o.link ~* '^https://[^[:space:]]+$') links_https
    from awin_teste_v40.parceiros p where p_ambiente='teste'
  ), syncs as (
    select coalesce(p.nome,'Sem parceiro') loja,(s.inicio at time zone 'America/Sao_Paulo')::date dia,s.situacao,
      count(*) n, count(*) filter(where nullif(trim(s.erro),'') is not null) erros,max(s.fim) ultima
    from awin_teste_v40.sincronizacoes s left join awin_teste_v40.catalogos c on c.id=s.catalogo_id
    left join awin_teste_v40.parceiros p on p.id=c.parceiro_id
    where p_ambiente='teste' and s.inicio >= (p_inicio::timestamp at time zone 'America/Sao_Paulo')
      and s.inicio < ((p_fim+1)::timestamp at time zone 'America/Sao_Paulo') group by 1,2,3
  ), catalog as (
    select coalesce(nullif(trim(loja),''),'Não informada') loja,coalesce(nullif(trim(fonte),''),'Não informada') fonte,
      count(*) n,count(*) filter(where disponivel and publicacao_autorizada and valido_ate>now()) validas,
      count(*) filter(where preco_total>0 and preco_unitario>0 and unidades>0) precos,
      count(*) filter(where url_imagem ~* '^https://[^[:space:]]+$') imagens,
      count(*) filter(where url_produto ~* '^https://[^[:space:]]+$') links_produto,
      count(*) filter(where url_afiliado ~* '^https://[^[:space:]]+$') links_afiliado,max(verificado_em) ultima
    from public.catalogo_ofertas_teste where p_ambiente='teste' group by 1,2
  ), latest as (
    select distinct on(offer_key) offer_key,loja,expires_at,collected_at,total_cents,unidades
    from public.poupa_precos_reais_teste_v39 where p_ambiente='teste'
    order by offer_key,collected_at desc,expires_at desc,total_cents desc
  ), prices as (
    select coalesce(nullif(trim(loja),''),'Não informada') loja,count(*) n,
      count(*) filter(where expires_at>now()) validas,
      count(*) filter(where total_cents>0 and unidades>0) precos,max(collected_at) ultima
    from latest group by 1
  ), price_days as (
    select coalesce(nullif(trim(loja),''),'Não informada') loja,(collected_at at time zone 'America/Sao_Paulo')::date dia,count(*) n
    from public.poupa_precos_reais_teste_v39 where p_ambiente='teste'
      and collected_at >= (p_inicio::timestamp at time zone 'America/Sao_Paulo')
      and collected_at < ((p_fim+1)::timestamp at time zone 'America/Sao_Paulo') group by 1,2
  ), clicks as (
    select coalesce(nullif(trim(o.loja),''),'Não informada') loja,(o.clicado_em at time zone 'America/Sao_Paulo')::date dia,o.tipo_link,count(*) n
    from public.engajamento_ofertas o join public.engajamento_buscas b on b.id=o.busca_id
      join public.engajamento_preferencias p on p.user_id=b.user_id and p.permitir
    where b.ambiente=p_ambiente and o.clicado_em >= (p_inicio::timestamp at time zone 'America/Sao_Paulo')
      and o.clicado_em < ((p_fim+1)::timestamp at time zone 'America/Sao_Paulo') group by 1,2,3
  )
  select jsonb_build_object('environment',p_ambiente,'start',p_inicio,'end',p_fim,'snapshot_date',today,
    'partners',coalesce((select jsonb_agg(to_jsonb(p) order by loja) from partners p),'[]'::jsonb),
    'syncs',coalesce((select jsonb_agg(to_jsonb(s) order by dia,loja,situacao) from syncs s),'[]'::jsonb),
    'catalog',coalesce((select jsonb_agg(to_jsonb(c) order by loja,fonte) from catalog c),'[]'::jsonb),
    'prices',coalesce((select jsonb_agg(to_jsonb(p) order by loja) from prices p),'[]'::jsonb),
    'price_days',coalesce((select jsonb_agg(to_jsonb(p) order by dia,loja) from price_days p),'[]'::jsonb),
    'clicks',coalesce((select jsonb_agg(to_jsonb(c) order by dia,loja,tipo_link) from clicks c),'[]'::jsonb),
    'commission_brl',null,'sales_attributed',null,'epc_brl',null,'affiliate_clicks',null,
    'click_coverage',(select min(b.criado_em) from public.engajamento_buscas b join public.engajamento_preferencias p on p.user_id=b.user_id and p.permitir where b.ambiente=p_ambiente)
  ) into result;
  return result;
end;
$$;
revoke all on function crm_v23_private.affiliate_summary(text,date,date) from public,anon,authenticated,service_role;
grant execute on function crm_v23_private.affiliate_summary(text,date,date) to authenticated;
create function public.crm_affiliates_v23(p_ambiente text,p_inicio date,p_fim date)
returns jsonb language sql stable security invoker set search_path='' as $$
 select crm_v23_private.affiliate_summary(p_ambiente,p_inicio,p_fim);
$$;
revoke all on function public.crm_affiliates_v23(text,date,date) from public,anon,authenticated,service_role;
grant execute on function public.crm_affiliates_v23(text,date,date) to authenticated;
