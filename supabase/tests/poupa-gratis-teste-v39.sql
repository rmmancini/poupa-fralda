begin;
do $$
declare uid uuid; other uuid; rid uuid:=gen_random_uuid(); key text:=replace(gen_random_uuid()::text,'-','')||replace(gen_random_uuid()::text,'-',''); today date:=timezone('America/Sao_Paulo',now())::date; denied boolean;
begin
 select u.id into strict uid from auth.users u where not exists(select 1 from public.poupa_premium_teste_v39_entitlements e where e.user_id=u.id and e.paid_through>now() and e.status in ('active','past_due','cancel_at_period_end')) limit 1;
 select id into strict other from auth.users where id<>uid limit 1;
 if has_table_privilege('anon','public.poupa_favoritos_gratis_teste_v39','select,insert,delete') or has_table_privilege('anon','public.poupa_compras_gratis_teste_v39','select,insert,delete') then raise exception 'anon grant';end if;
 perform set_config('request.jwt.claim.sub',uid::text,true);execute 'set local role authenticated';
 insert into public.poupa_favoritos_gratis_teste_v39(user_id,offer_key,produto,marca,loja,tamanho,tipo,unidades,preco_centavos,url,coletado_em) values(uid,key,'Fralda teste','Marca teste','Loja teste','M','Descartável',80,7600,'https://example.com/fralda',now());
 insert into public.poupa_compras_gratis_teste_v39(user_id,purchase_id,data,produto,loja,tamanho,unidades,preco_centavos) values(uid,rid,today,'Fralda teste','Loja teste','M',80,7600) on conflict(user_id,purchase_id) do nothing;
 insert into public.poupa_compras_gratis_teste_v39(user_id,purchase_id,data,produto,loja,tamanho,unidades,preco_centavos) values(uid,rid,today,'Fralda teste','Loja teste','M',80,7600) on conflict(user_id,purchase_id) do nothing;
 if (select count(*) from public.poupa_compras_gratis_teste_v39 where purchase_id=rid)<>1 or not exists(select 1 from public.poupa_favoritos_gratis_teste_v39 where offer_key=key) then raise exception 'free save or duplicate';end if;
 denied:=false;begin insert into public.poupa_compras_gratis_teste_v39(user_id,purchase_id,data,produto,loja,tamanho,unidades,preco_centavos) values(other,gen_random_uuid(),today,'Teste','Teste','M',80,7600);exception when insufficient_privilege then denied:=true;end;if not denied then raise exception 'cross insert';end if;
 denied:=false;begin insert into public.poupa_compras_gratis_teste_v39(user_id,purchase_id,data,produto,loja,tamanho,unidades,preco_centavos) values(uid,gen_random_uuid(),today+1,'Teste','Teste','M',80,7600);exception when check_violation then denied:=true;end;if not denied then raise exception 'future date';end if;
 execute 'reset role';perform set_config('request.jwt.claim.sub',other::text,true);execute 'set local role authenticated';
 if exists(select 1 from public.poupa_compras_gratis_teste_v39 where purchase_id=rid) or exists(select 1 from public.poupa_favoritos_gratis_teste_v39 where offer_key=key) then raise exception 'cross read';end if;
 delete from public.poupa_compras_gratis_teste_v39 where purchase_id=rid;delete from public.poupa_favoritos_gratis_teste_v39 where offer_key=key;
 execute 'reset role';perform set_config('request.jwt.claim.sub',uid::text,true);execute 'set local role authenticated';
 if not exists(select 1 from public.poupa_compras_gratis_teste_v39 where purchase_id=rid) or not exists(select 1 from public.poupa_favoritos_gratis_teste_v39 where offer_key=key) then raise exception 'cross delete';end if;
 delete from public.poupa_compras_gratis_teste_v39 where purchase_id=rid;delete from public.poupa_favoritos_gratis_teste_v39 where offer_key=key;
 if exists(select 1 from public.poupa_compras_gratis_teste_v39 where purchase_id=rid) or exists(select 1 from public.poupa_favoritos_gratis_teste_v39 where offer_key=key) then raise exception 'owner delete';end if;
 execute 'reset role';
end $$;
rollback;
select 'PASS: free account, idempotent purchase, constraints, cross-account read/write/delete denial, owner deletion, rollback' as result;