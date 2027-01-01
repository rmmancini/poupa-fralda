-- Exclusivamente homologação; nenhuma tabela existente é alterada.
create table public.poupa_shopee_catalog_teste_v51_journal (
 entry_key text primary key check (entry_key in ('claim','stage-1','stage-2','stage-3','stage-4','stage-5','result')),
 payload jsonb not null check (jsonb_typeof(payload)='object' and octet_length(payload::text)<=600000),
 created_at timestamptz not null default now()
);
alter table public.poupa_shopee_catalog_teste_v51_journal enable row level security;
revoke all on public.poupa_shopee_catalog_teste_v51_journal from public,anon,authenticated,service_role;
grant select,insert on public.poupa_shopee_catalog_teste_v51_journal to service_role;
comment on table public.poupa_shopee_catalog_teste_v51_journal is 'Diário imutável de homologação V5.1. Candidatos não publicáveis; sem permissões de cliente.';
