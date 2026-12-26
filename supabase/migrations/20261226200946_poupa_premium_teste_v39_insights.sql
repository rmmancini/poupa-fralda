-- Sandbox only: read-only fictional price data, no official tables.
create function public.poupa_premium_teste_v39_insights(p_offer text, p_units integer)
returns jsonb
language plpgsql
stable
security invoker
set search_path = ''
as $$
declare
  v_plan text;
  v_paid_through timestamptz;
  v_prices integer[];
  v_avg integer;
  v_current integer;
begin
  if auth.uid() is null then
    raise exception using errcode='42501', message='authentication_required';
  end if;
  select s.plan,s.paid_through into v_plan,v_paid_through
    from public.poupa_premium_teste_v39_status() s;
  if v_plan is distinct from 'premium' or v_paid_through is null or v_paid_through <= now() then
    raise exception using errcode='42501', message='premium_required';
  end if;
  if p_units is null or p_units < 1 or p_units > 1000 then
    raise exception using errcode='22023', message='invalid_units';
  end if;
  case p_offer
    when 'm80' then v_prices:=array[115,110,107,105,99,95];
    when 'g64' then v_prices:=array[108,110,112,110,115,119];
    when 'xg48' then v_prices:=array[155,148,145,140,136,125];
    else raise exception using errcode='22023', message='invalid_offer';
  end case;
  select round(avg(p))::int into v_avg from unnest(v_prices[1:5]) p;
  v_current:=v_prices[6];
  return jsonb_build_object(
    'mode','test','fixture',true,'offer',p_offer,'units',p_units,
    'prices_cents',to_jsonb(v_prices),'current_cents',v_current,
    'average_cents',v_avg,'variation_percent',round((v_current-v_avg)*100.0/v_avg,1),
    'estimated_savings_cents',greatest(0,(v_avg-v_current)*p_units),
    'paid_through',v_paid_through
  );
end;
$$;
revoke all on function public.poupa_premium_teste_v39_insights(text,integer) from public, anon;
grant execute on function public.poupa_premium_teste_v39_insights(text,integer) to authenticated;
comment on function public.poupa_premium_teste_v39_insights(text,integer) is 'Sandbox only. Premium entitlement checked per invocation; synthetic price series; read-only.';
