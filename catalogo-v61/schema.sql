-- V6.1 isolated homologation. No existing objects altered.
create table public.poupa_catalogo_teste_v61 (
 owner_id uuid primary key references auth.users(id) on delete cascade,
 revision integer not null default 1 check (revision >= 1),
 records jsonb not null default '[]'::jsonb,
 updated_at timestamptz not null default now(),
 constraint v61_records_bounded check (
   case when jsonb_typeof(records)='array'
   then jsonb_array_length(records) <= 1000 and octet_length(records::text) <= 2000000
   else false end
 )
);
alter table public.poupa_catalogo_teste_v61 enable row level security;
revoke all on table public.poupa_catalogo_teste_v61 from public, anon, authenticated;
grant select on table public.poupa_catalogo_teste_v61 to authenticated;
grant insert(owner_id,revision,records),update(revision,records) on table public.poupa_catalogo_teste_v61 to authenticated;
create policy v61_admin_owner_read on public.poupa_catalogo_teste_v61
 for select to authenticated using ((select auth.uid())=owner_id and (select public.crm_is_admin()));
create policy v61_admin_owner_insert on public.poupa_catalogo_teste_v61
 for insert to authenticated with check ((select auth.uid())=owner_id and (select public.crm_is_admin()) and revision=1);
create policy v61_admin_owner_update on public.poupa_catalogo_teste_v61
 for update to authenticated using ((select auth.uid())=owner_id and (select public.crm_is_admin()))
 with check ((select auth.uid())=owner_id and (select public.crm_is_admin()));
create function public.poupa_catalogo_teste_v61_revision()
 returns trigger language plpgsql security invoker set search_path=''
as $$
begin
 if new.owner_id is distinct from old.owner_id or new.revision <> old.revision+1 then
  raise exception 'revision conflict' using errcode='40001';
 end if;
 new.updated_at:=clock_timestamp();
 return new;
end
$$;
revoke all on function public.poupa_catalogo_teste_v61_revision() from public, anon, authenticated;
create trigger poupa_catalogo_teste_v61_revision
 before update on public.poupa_catalogo_teste_v61
 for each row execute function public.poupa_catalogo_teste_v61_revision();
