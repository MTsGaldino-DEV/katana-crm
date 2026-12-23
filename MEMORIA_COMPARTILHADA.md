# Memória compartilhada — ProspectCRM (Katana CRM)

Ponto de continuidade entre computadores e agentes (Claude / Codex). Atualizado em
22/12/2026 por Claude. Decisões atuais ficam aqui; o `.superpowers/` (ledger do
Claude) **não vai para o git**.

## O que é

CRM de prospecção de barbearias (`crm/`, Node + `server.cjs`, páginas geradas em
`app/<slug>/`). Funil em `crm/lib/status.cjs`. Dados locais em `crm/data/` (fora do
git). Mensagem de commit do Matheus é sempre a mesma frase fixa (ver CLAUDE.md global):
`Corrigimos alguns erros e melhoramos a experiência geral. Até breve, Matheus`.

## Em andamento: sincronização dos leads via Supabase

- **Spec (aprovado):** `docs/superpowers/specs/2026-12-22-crm-supabase-design.md`
- **Plano (7 tarefas):** `docs/superpowers/plans/2026-12-22-crm-supabase.md`
- **Branch:** `supabase-sync` (a partir do `master`; o destino do merge é o `main`). Execução por subagentes (skill
  `superpowers:subagent-driven-development`): um implementador + um revisor por tarefa.
- **Projeto Supabase:** já criado pelo Matheus. Credenciais no `.env` da **raiz**
  (fora do git): `NEXT_PUBLIC_SUPABASE_URL`, `NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY`
  (não usada pelo servidor), `SUPABASE_SECRET_KEY`. `lib/env.cjs` também aceita
  `SUPABASE_URL` / `SUPABASE_SERVICE_ROLE_KEY`. Nunca ler nem imprimir o `.env`.

### Estado por tarefa

| Tarefa | Estado | Commits |
|---|---|---|
| 1 `lib/env.cjs` (+ dependência `@supabase/supabase-js`) | feita e revisada | `5729d29` |
| 2 `supabase/migrations/0001_crm.sql` (+ `0002_privilegios.sql`) | feita e revisada; o Matheus rodou 0001 e 0002 no painel (verificado) | `9aef7a5` |
| 3 `lib/banco.cjs` + cliente falso `tests/fixtures/supabase-falso.cjs` | feita, 1 rodada de correção, revisada | `ba814ef`, `319a944` |
| 4 `config.cjs` e `store.cjs` sobre o banco | feita e revisada; Ruling F aplicado (DONE) | `9ca9ec3`, `03e42b6` |
| 5 `server.cjs` e testes HTTP sobre o banco | feita e revisada | `bcdd223`, `eca49c4`, `ba09045` |
| 6 `scripts/importar-supabase.cjs` | implementada; revisão em andamento | `686c93e` |
| 7 `.env.example`, importação real, docs | docs feitas (`.env.example`, README, spec, esta memória); **importação real e teste de fumaça pendentes** | — |

### Estado atual

Falta: (1) revisão da Task 6; (2) com o Matheus, `node scripts/importar-supabase.cjs --dry-run`
e depois a importação de verdade (em `crm/`), e o teste de fumaça do CRM (subir, conferir os 8
leads em Preparar e 2 em Subir na vercel, mudar um status e ver a linha mudar no Supabase);
(3) revisão final da branch inteira (modelo mais capaz); (4) juntar no `main`.

### Como retomar em outro computador

1. `git fetch && git switch supabase-sync`; em `crm/`: `npm install`.
2. Criar o `.env` na raiz com as três variáveis acima (copiar do outro PC; não vem pelo
   git; modelo em `crm/.env.example`).
3. Testes (de `crm/`): `npm test`. Atenção ao teste instável preexistente (abaixo).
4. Importar o `crm/data/` deste PC, se houver: ver `crm/README.md`.

### Rulings e decisões que valem para as próximas tarefas

- **A:** testes comparam as colunas que `banco.cjs` grava com `0001_crm.sql`, nos dois
  sentidos (feito na Task 3).
- **B:** o store tira `telefoneTipo`/`whatsappLink` (derivados) antes de gravar; nunca em `extras`.
- **E (feito na Task 5):** `server.cjs` e `server.test.cjs` usam `createStore(banco, …)`;
  a semente dos testes usa `tests/fixtures/semear.cjs`.
- **Task 6 (implementada):** `saveCapture` com id de captura que já existe dá **409** antes
  de tocar leads; o importador consulta `banco.listarCapturas()` e **pula** ids existentes.
  Regra de conflito na importação: fica o lead com a última entrada de `historico` mais
  recente. Registros cujo lead não existe são listados como órfãos e não entram.
- **Task 7 (docs):** `0002_privilegios.sql` dá GRANT só ao `service_role` (projetos novos não
  dão sozinhos); a chave publicável é negada com 42501 (verificado). Detalhes no spec
  (seção Implementação) e em `crm/README.md`.
- `banco.salvarLeads`/`atualizarLead` **não mutam** o lead recebido; após CAS `false`,
  reler. `salvarLeads` é um upsert só.
- Config (`crm_config`) é "última gravação vence" (sem CAS): deferido, muda raramente.
- Sem worktree separado: `crm/node_modules`, `.env` e `crm/data/` ficam na pasta do projeto.

### Pendências do Matheus

- ~~Rodar `0001_crm.sql` e `0002_privilegios.sql` no SQL Editor~~ — **feito** (o Matheus rodou
  as duas; verificado).
- **Importar o `crm/data/` de cada PC** (o script da Task 6) — `crm/data/` é local, não
  vai pelo git. Os 8 leads em "Preparar" e 2 em "Subir na vercel" estavam no PC antigo.
- Credencial do GitHub: o push para `katana-crm` (repositório recriado) deu 403 com o
  token antigo do Credential Manager; reautenticar se voltar a falhar.

### Menores adiados (para o revisor final triar)

- T1: erro de leitura de `.env` sem mensagem em português; faltam testes de "ambas
  ausentes" e "string vazia"; sem `engines` no `package.json`.
- T2: teste de RLS só conta ocorrências (e casa em comentários); regex pega o 1º `check`.
- T3: `lerTudo` para em página < 1000 (se `max_rows` < 1000 perde leads — avançar por
  `pagina.length`); o falso ordena `null` diferente do Postgres, aceita `id` repetido no
  mesmo upsert e não valida tipos `int`; parser de colunas da migration trata linha com 2
  espaços (ex. `primary key (id)`) como coluna; `instante()` do falso só entende UTC.
- Teste instável **preexistente**: `republicar tira do ar quem saiu da lista e não renova
  ninguém` (`crm/tests/server.test.cjs`) falha em ~metade das rodadas; não usa `banco.cjs`.
  A Task 5 reescreveu a semente desse arquivo; confirmar na revisão final se ainda falha.

## Fora do escopo (spec)

Anexos/vídeos, sincronizar `app/<slug>/` (segue pelo git), login, celular. `fila.json` e
as sessões de WhatsApp/Instagram (`%LOCALAPPDATA%\prospec-crm`) continuam locais.
