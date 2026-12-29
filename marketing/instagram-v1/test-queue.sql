begin;
do $$
declare d uuid; a uuid; claimed uuid; blocked boolean:=false;
begin
 insert into marketing_fralda_ig_v1.posts(caption,image_url,scheduled_at) values('TEST ONLY','https://example.invalid/test.jpg',now()) returning id into d;
 if exists(select 1 from marketing_fralda_ig_v1.claim_due()) then raise exception 'disabled queue claimed'; end if;
 update marketing_fralda_ig_v1.posts set status='approved',approved_at=now(),approved_by='TEST ONLY' where id=d;
 if exists(select 1 from marketing_fralda_ig_v1.claim_due()) then raise exception 'disabled approved post claimed'; end if;
 update marketing_fralda_ig_v1.settings set publishing_enabled=true;
 insert into marketing_fralda_ig_v1.posts(caption,image_url,scheduled_at) values('TEST ONLY DRAFT','https://example.invalid/never.jpg',now()-interval '1 minute') returning id into a;
 begin
 update marketing_fralda_ig_v1.posts set caption='Changed after approval' where id=d;
 exception when raise_exception then blocked:=true;
 end;
 if not blocked then raise exception 'approved content changed'; end if;
 select id into claimed from marketing_fralda_ig_v1.claim_due();
 if claimed is distinct from d then raise exception 'incorrect claim'; end if;
 if exists(select 1 from marketing_fralda_ig_v1.claim_due()) then raise exception 'duplicate or draft claimed'; end if;
 update marketing_fralda_ig_v1.posts set status='review_required' where id=d;
 if exists(select 1 from marketing_fralda_ig_v1.claim_due()) then raise exception 'ambiguous result retried'; end if;
 if has_schema_privilege('anon','marketing_fralda_ig_v1','USAGE') or has_schema_privilege('authenticated','marketing_fralda_ig_v1','USAGE') or has_schema_privilege('service_role','marketing_fralda_ig_v1','USAGE') then raise exception 'unexpected schema grants'; end if;
end $$;
rollback;