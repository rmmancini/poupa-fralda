-- Somente homologação. Tabelas e funções anteriores não são modificadas.
create table public.poupa_shopee_catalog_teste_v52_snapshots (
 snapshot_key text primary key check (snapshot_key in ('v51-seed','v52-import-01')),
 source_observed_at timestamptz not null,
 payload jsonb not null check ((jsonb_typeof(payload)='object' and octet_length(payload::text)<=600000 and (payload->'ok')='true'::jsonb and (payload->'publicationAllowed')='false'::jsonb and jsonb_typeof(payload->'candidates')='array' and jsonb_array_length(payload->'candidates')<=300) is true),
 created_at timestamptz not null default now()
);
alter table public.poupa_shopee_catalog_teste_v52_snapshots enable row level security;
revoke all on public.poupa_shopee_catalog_teste_v52_snapshots from public,anon,authenticated,service_role;
grant select,insert on public.poupa_shopee_catalog_teste_v52_snapshots to service_role;
comment on table public.poupa_shopee_catalog_teste_v52_snapshots is 'Snapshots privados de candidatos não publicáveis; fonte V5.1 imutável. Sem acesso direto de clientes; sem alteração ou exclusão por service_role.';
-- Copia apenas o resultado concluído anteriormente, preservando a data da consulta.
insert into public.poupa_shopee_catalog_teste_v52_snapshots(snapshot_key,source_observed_at,payload)
select 'v51-seed',created_at,jsonb_build_object('ok',true,'publicationAllowed',false,'totalCandidates',payload->'totalCandidates','scanned',payload->'scanned','candidates',payload->'candidates','source','v51')
from public.poupa_shopee_catalog_teste_v51_journal
where entry_key='result' and payload->'ok'='true'::jsonb and payload->'publicationAllowed'='false'::jsonb
 and payload->'totalCandidates'='2'::jsonb and jsonb_array_length(payload->'candidates')=2
 and not exists (select 1 from jsonb_array_elements(payload->'candidates') c where c->'publicavel' is distinct from 'false'::jsonb);
