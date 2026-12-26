begin;
do $$
declare u uuid; v uuid; intent uuid; tok uuid:=gen_random_uuid(); tok2 uuid:=gen_random_uuid(); r jsonb; s text;
begin
  select id into u from auth.users order by id limit 1;
  select id into v from auth.users where id<>u order by id limit 1;
  if u is null or v is null then raise exception 'need test accounts'; end if;
  if exists(select 1 from public.poupa_stripe_teste_v39_intents) or exists(select 1 from public.poupa_premium_teste_v39_entitlements) or exists(select 1 from public.poupa_stripe_teste_v39_events where event_id in ('evt_testfixture','evt_testother','evt_wrong','evt_user','evt_refundfixture')) then raise exception 'sandbox no longer empty'; end if;
  insert into public.poupa_stripe_teste_v39_intents(user_id,stripe_checkout_id) values(u,'cs_test_fixture') returning intent_id into intent;
  set local role service_role;
  r:=public.poupa_stripe_teste_v39_claim(u,intent,'evt_testfixture',tok);
  if r->>'result'<>'claimed' then raise exception 'claim failed'; end if;
  r:=public.poupa_stripe_teste_v39_claim(u,intent,'evt_testother',tok2);
  if r->>'result'<>'busy' then raise exception 'lease not exclusive'; end if;
  r:=public.poupa_stripe_teste_v39_claim(v,intent,'evt_wrong',tok2);
  if r->>'result'<>'unbound' then raise exception 'cross account'; end if;
  begin
    perform public.poupa_stripe_teste_v39_finish(u,intent,tok2,'evt_wrong','invoice.paid','sub_fixture','cus_fixture','active',now()-interval '1 day',now()+interval '29 days','in_fixture','ch_fixture');
    raise exception 'wrong token accepted';
  exception when raise_exception then
    if sqlerrm='wrong token accepted' then raise; end if;
  end;
  r:=public.poupa_stripe_teste_v39_finish(u,intent,tok,'evt_testfixture','invoice.paid','sub_fixture','cus_fixture','active',now()-interval '1 day',now()+interval '29 days','in_fixture','ch_fixture');
  if r->>'result'<>'applied' then raise exception 'apply failed'; end if;
  r:=public.poupa_stripe_teste_v39_claim(u,intent,'evt_testfixture',tok2);
  if r->>'result'<>'duplicate' then raise exception 'duplicate not blocked'; end if;
  reset role;
  perform set_config('request.jwt.claim.sub',u::text,true);
  perform set_config('request.jwt.claims',json_build_object('sub',u,'role','authenticated')::text,true);
  set local role authenticated;
  select plan into s from public.poupa_premium_teste_v39_status();
  if s<>'premium' then raise exception 'premium not authorized'; end if;
  begin
    perform public.poupa_stripe_teste_v39_claim(u,intent,'evt_user',tok2);
    raise exception 'client claim permitted';
  exception when insufficient_privilege then null; end;
  begin
    perform * from public.poupa_stripe_teste_v39_events;
    raise exception 'client events read permitted';
  exception when insufficient_privilege then null; end;
  reset role;
  set local role service_role;
  r:=public.poupa_stripe_teste_v39_claim(u,intent,'evt_refundfixture',tok2);
  if r->>'result'<>'claimed' then raise exception 'second claim failed';end if;
  r:=public.poupa_stripe_teste_v39_finish(u,intent,tok2,'evt_refundfixture','charge.refunded','sub_fixture','cus_fixture','refunded',null,null,null,null);
  if r->>'result'<>'applied' then raise exception 'refund failed';end if;
  reset role;
  set local role authenticated;
  select plan into s from public.poupa_premium_teste_v39_status();
  if s<>'free' then raise exception 'refund did not revoke'; end if;
  reset role;
end $$;
rollback;
select 'PASS: exclusive lease, account binding, invalid token denied, idempotency, authenticated grant blocked, premium, refund revocation; rollback' as result,
 (select count(*) from public.poupa_stripe_teste_v39_intents) as intents,
 (select count(*) from public.poupa_stripe_teste_v39_events) as events,
 (select count(*) from public.poupa_premium_teste_v39_entitlements) as entitlements;
