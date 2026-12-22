-- Katana CRM: tabelas de leads, capturas e configuração (migração 0001).
-- Rode uma vez no SQL Editor do Supabase. É idempotente: pode repetir sem erro.
-- A segurança por linha fica ligada e sem regras de acesso: só a chave secreta
-- (usada pelo servidor local) lê e grava. A chave publicável não enxerga nada.

create table if not exists crm_leads (
  id text primary key,
  nome text,
  telefone text,
  telefone_chave text,
  endereco text,
  site text,
  instagram text,
  link_maps text,
  origem text,
  links jsonb not null default '[]',
  avaliacoes int,
  nota numeric,
  capturado_em timestamptz,
  identidades text[] not null,
  fontes text[] not null,
  status text not null default 'avaliar'
    check (status in (
      'avaliar', 'criar', 'criando', 'revisar', 'subir', 'enviar', 'abordado',
      'apresentado', 'preco', 'aceitou', 'cliente', 'perdido', 'cancelado', 'descartada'
    )),
  motivo_perda text,
  entrada_cents int,
  mensalidade_cents int,
  apresentado_em timestamptz,
  followups jsonb not null default '[]',
  notas text not null default '',
  revisao text,
  historico jsonb not null default '[]',
  conferencia jsonb,
  slug text,
  public_url text,
  excluido boolean not null default false,
  extras jsonb not null default '{}',
  atualizado_em timestamptz not null default now()
);

create index if not exists crm_leads_telefone_chave_idx on crm_leads (telefone_chave);
create index if not exists crm_leads_status_idx on crm_leads (status);

create table if not exists crm_capturas (
  id text primary key,
  fonte text not null,
  consulta text,
  capturado_em timestamptz not null,
  novos int not null default 0,
  repetidos int not null default 0
);

create table if not exists crm_config (
  id int primary key default 1 check (id = 1),
  dados jsonb not null,
  atualizado_em timestamptz not null default now()
);

alter table crm_leads enable row level security;
alter table crm_capturas enable row level security;
alter table crm_config enable row level security;
