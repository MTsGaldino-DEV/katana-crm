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
- **Branch:** `supabase-sync` (a partir do `master`). Execução por subagentes (skill
  `superpowers:subagent-driven-development`): um implementador + um revisor por tarefa.
- **Projeto Supabase:** já criado pelo Matheus. Credenciais no `.env` da **raiz**
  (fora do git): `NEXT_PUBLIC_SUPABASE_URL`, `NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY`
  (não usada pelo servidor), `SUPABASE_SECRET_KEY`. `lib/env.cjs` também aceita
  `SUPABASE_URL` / `SUPABASE_SERVICE_ROLE_KEY`. Nunca ler nem imprimir o `.env`.

### Estado por tarefa

| Tarefa | Estado | Commits |
|---|---|---|
| 1 `lib/env.cjs` (+ dependência `@supabase/supabase-js`) | feita e revisada | `5729d29` |
| 2 `supabase/migrations/0001_crm.sql` | feita e revisada; **falta o Matheus rodar o SQL no painel** | `9aef7a5` |
| 3 `lib/banco.cjs` + cliente falso `tests/fixtures/supabase-falso.cjs` | feita, 1 rodada de correção, revisada | `ba814ef`, `319a944` |
| 4 `config.cjs` e `store.cjs` sobre o banco | **implementada, NÃO revisada**; falta o Ruling F (abaixo) | `9ca9ec3` + WIP |
| 5 `server.cjs` e testes HTTP sobre o banco | não iniciada | — |
| 6 `scripts/importar-supabase.cjs` | não iniciada | — |
| 7 `.env.example`, importação real, docs | não iniciada | — |

### Onde parou (Task 4)

O implementador estava aplicando o **Ruling F** quando a conexão caiu. O commit WIP
seguinte a `9ca9ec3` contém só 3 testes novos em `crm/tests/store.test.cjs` que **falham
de propósito** (RED); a implementação em `crm/lib/store.cjs` ainda não foi feita.

**Ruling F:** em `saveCapture`, leads **já existentes** devem ser gravados com
`banco.atualizarLead(lead, versaoLida)` (compare-and-swap), só se a junção mudou algo
(identidade, fonte, avaliação/nota); em conflito, reler esse lead e refazer a junção (até 5
vezes, depois erro 409 "Esta ficha mudou em outro computador. Tente de novo."). Leads
**novos** continuam em um único `salvarLeads`. Motivo: o upsert sobrescrevia status/notas
mudados pelo outro PC no meio da captura, e a spec proíbe perder status. Testes pedidos:
(a) outro PC faz `setStatus` entre a leitura e a escrita do `saveCapture` — o lead final
tem o status novo **e** a identidade/fonte/avaliação mescladas; (b) captura que não muda
leads existentes não chama `atualizarLead`/`salvarLeads` para eles; (c) 5 conflitos
seguidos → 409. `novos`/`repetidos` contam cada lead uma vez, mesmo com retentativa.

### Como retomar em outro computador

1. `git fetch && git switch supabase-sync`; em `crm/`: `npm install`.
2. Criar o `.env` na raiz com as três variáveis acima (copiar do outro PC; não vem pelo git).
3. Testes que valem agora (rodar de `crm/`):
   `node --test tests/store.test.cjs tests/config.test.cjs tests/banco.test.cjs tests/env.test.cjs tests/migration.test.cjs tests/hoje.test.cjs`
   — os 3 testes novos do Ruling F falham até a implementação. `server.test.cjs` fica
   vermelho até a Task 5 (esperado: ainda chama `createStore(dataDir)`).
4. Terminar o Ruling F (resumir um implementador ou fazer direto), revisar a Task 4
   (modelo mais capaz; é a tarefa de maior risco) e seguir 5 → 6 → 7.
5. Ao fim: revisão da branch inteira (modelo mais capaz) e só então juntar no `master`.

### Rulings e decisões que valem para as próximas tarefas

- **A:** testes comparam as colunas que `banco.cjs` grava com `0001_crm.sql`, nos dois
  sentidos (feito na Task 3).
- **B:** o store tira `telefoneTipo`/`whatsappLink` (derivados) antes de gravar; nunca em `extras`.
- **E:** após a Task 4, `server.cjs` e `server.test.cjs` seguem chamando
  `createStore(dataDir, …)`; a Task 5 troca para `createStore(banco, …)` e a semente dos
  testes passa a usar `tests/fixtures/semear.cjs` (já criado) em vez de arquivos de captura.
- **Task 6:** `saveCapture` com id de captura que já existe dá **409** antes de tocar
  leads; o importador deve consultar `banco.listarCapturas()` e **pular** ids existentes.
  Regra de conflito na importação: fica o lead com a última entrada de `historico` mais
  recente.
- `banco.salvarLeads`/`atualizarLead` **não mutam** o lead recebido; após CAS `false`,
  reler. `salvarLeads` é um upsert só.
- Config (`crm_config`) é "última gravação vence" (sem CAS): deferido, muda raramente.
- Sem worktree separado: `crm/node_modules`, `.env` e `crm/data/` ficam na pasta do projeto.

### Pendências do Matheus

- **Rodar `supabase/migrations/0001_crm.sql`** no SQL Editor do Supabase (cria
  `crm_leads`, `crm_capturas`, `crm_config` com RLS e sem política). Necessário só para a
  importação real (Task 7).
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
  Investigar na Task 5, que reescreve a semente desse arquivo.

## Fora do escopo (spec)

Anexos/vídeos, sincronizar `app/<slug>/` (segue pelo git), login, celular. `fila.json` e
as sessões de WhatsApp/Instagram (`%LOCALAPPDATA%\prospec-crm`) continuam locais.
