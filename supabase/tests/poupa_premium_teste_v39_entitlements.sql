begin;
do $$
declare
  a uuid;
  b uuid;
  probe uuid := gen_random_uuid();
  s text;
  n integer;
  test_status text;
  expected_plan text;
begin
  select id into a from auth.users order by id limit 1;
  select id into b from auth.users where id <> a order by id limit 1;
  if a is null or b is null then raise exception 'Need two auth accounts for RLS test'; end if;
  if exists (select 1 from public.poupa_premium_teste_v39_entitlements) then raise exception 'Test requires empty table'; end if;
  insert into public.poupa_premium_teste_v39_entitlements(user_id,status,paid_from,paid_through)
    values(a,'active',now()-interval '1 day',now()+interval '29 days'),(b,'pending',null,null);
  perform set_config('request.jwt.claim.sub',a::text,true);
  perform set_config('request.jwt.claims',json_build_object('sub',a,'role','authenticated')::text,true);
  set local role authenticated;
  select plan into s from public.poupa_premium_teste_v39_status();
  if s is distinct from 'premium' then raise exception 'Active paid period not premium'; end if;
  select count(*) into n from public.poupa_premium_teste_v39_entitlements;
  if n <> 1 then raise exception 'Cross-account read'; end if;
  begin
    update public.poupa_premium_teste_v39_entitlements set status='active' where user_id=b;
    raise exception 'Unauthorized UPDATE succeeded';
  exception when insufficient_privilege then null; end;
  begin
    insert into public.poupa_premium_teste_v39_entitlements(user_id) values(probe);
    raise exception 'Unauthorized INSERT succeeded';
  exception when insufficient_privilege then null; end;
  begin
    delete from public.poupa_premium_teste_v39_entitlements where user_id=a;
    raise exception 'Unauthorized DELETE succeeded';
  exception when insufficient_privilege then null; end;
  reset role;
  perform set_config('request.jwt.claim.sub',b::text,true);
  perform set_config('request.jwt.claims',json_build_object('sub',b,'role','authenticated')::text,true);
  set local role authenticated;
  select plan into s from public.poupa_premium_teste_v39_status();
  if s is distinct from 'free' then raise exception 'Pending payment gave premium'; end if;
  select count(*) into n from public.poupa_premium_teste_v39_entitlements where user_id=a;
  if n<>0 then raise exception 'Cross-account access'; end if;
  reset role;
  perform set_config('request.jwt.claim.sub',a::text,true);
  perform set_config('request.jwt.claims',json_build_object('sub',a,'role','authenticated')::text,true);
  for test_status,expected_plan in select * from (values ('cancel_at_period_end','premium'),('past_due','premium'),('cancelled','free'),('refunded','free'),('disputed','free'),('expired','free')) t(st,pl)
  loop
    update public.poupa_premium_teste_v39_entitlements set status=test_status where user_id=a;
    set local role authenticated;
    select plan into s from public.poupa_premium_teste_v39_status();
    if s is distinct from expected_plan then raise exception 'Wrong result for %',test_status; end if;
    reset role;
  end loop;
  update public.poupa_premium_teste_v39_entitlements set status='active',paid_from=now()-interval '31 days',paid_through=now()-interval '1 day' where user_id=a;
  set local role authenticated;
  select plan into s from public.poupa_premium_teste_v39_status();
  if s is distinct from 'free' then raise exception 'Expired period gave premium'; end if;
  reset role;
  perform set_config('request.jwt.claim.sub',probe::text,true);
  perform set_config('request.jwt.claims',json_build_object('sub',probe,'role','authenticated')::text,true);
  set local role authenticated;
  select plan into s from public.poupa_premium_teste_v39_status();
  if s is distinct from 'free' then raise exception 'No subscription did not default to free'; end if;
  reset role;
  set local role anon;
  begin
    perform * from public.poupa_premium_teste_v39_status();
    raise exception 'Anonymous RPC succeeded';
  exception when insufficient_privilege then null; end;
  reset role;
end $$;
rollback;
select 'PASS: status, expiry, two-account isolation, denied client writes and anonymous RPC; fixtures rolled back' as result, (select count(*) from public.poupa_premium_teste_v39_entitlements) as permanent_test_rows;