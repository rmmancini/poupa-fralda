begin;
do $$
declare uid uuid; ep text; k text:='price:m80:2000:95'; n integer;
begin
 select d.user_id,d.endpoint into uid,ep from public.poupa_push_premium_teste_v39_devices d join public.poupa_premium_teste_v39_entitlements e on e.user_id=d.user_id where e.status='active' and e.paid_through>now() limit 1;
 if uid is null then raise exception 'registered test account required';end if;
 update public.poupa_push_premium_teste_v39_devices set background_enabled_at=null, last_auto_at=null,sent_keys='{}' where endpoint=ep;
 insert into public.poupa_alertas_premium_teste_v39(user_id,offer_id,target_cents) values(uid,'m80',2000) on conflict(user_id,offer_id) do update set target_cents=excluded.target_cents;
 delete from public.poupa_avisos_lidos_premium_teste_v39 where user_id=uid and notice_key=k;
 delete from public.poupa_push_premium_teste_v39_rate where user_id=uid and day=timezone('America/Sao_Paulo',now())::date;
 if exists(select 1 from public.poupa_push_premium_teste_v39_candidates() c where c.endpoint=ep) then raise exception 'consent gate';end if;
 update public.poupa_push_premium_teste_v39_devices set background_enabled_at=now() where endpoint=ep;
 if not exists(select 1 from public.poupa_push_premium_teste_v39_candidates() c where c.endpoint=ep and k=any(c.pending_keys)) then raise exception 'eligible notice';end if;
 insert into public.poupa_avisos_lidos_premium_teste_v39(user_id,notice_key) values(uid,k);
 if exists(select 1 from public.poupa_push_premium_teste_v39_candidates() c where c.endpoint=ep and k=any(c.pending_keys)) then raise exception 'read gate';end if;
 delete from public.poupa_avisos_lidos_premium_teste_v39 where user_id=uid and notice_key=k;
 update public.poupa_push_premium_teste_v39_devices set sent_keys=array[k] where endpoint=ep;
 if exists(select 1 from public.poupa_push_premium_teste_v39_candidates() c where c.endpoint=ep and k=any(c.pending_keys)) then raise exception 'duplicate gate';end if;
 update public.poupa_push_premium_teste_v39_devices set sent_keys='{}',last_auto_at=now() where endpoint=ep;
 if exists(select 1 from public.poupa_push_premium_teste_v39_candidates() c where c.endpoint=ep) then raise exception 'daily gate';end if;
 update public.poupa_push_premium_teste_v39_devices set last_auto_at=null where endpoint=ep;
 insert into public.poupa_push_premium_teste_v39_rate(user_id,day,attempts) values(uid,timezone('America/Sao_Paulo',now())::date,5);
 if exists(select 1 from public.poupa_push_premium_teste_v39_candidates() c where c.endpoint=ep) then raise exception 'budget gate';end if;
 delete from public.poupa_push_premium_teste_v39_rate where user_id=uid and day=timezone('America/Sao_Paulo',now())::date;
 update public.poupa_premium_teste_v39_entitlements set paid_from=now()-interval '2 days',paid_through=now()-interval '1 day' where user_id=uid;
 if exists(select 1 from public.poupa_push_premium_teste_v39_candidates() c where c.endpoint=ep) then raise exception 'expiry gate';end if;
end $$;
rollback;
select 'PASS: consent, unread, deduplication, budget, expiry' as result;