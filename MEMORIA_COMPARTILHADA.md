# Memória compartilhada — ProspectCRM (Katana CRM)

Ponto de continuidade entre computadores e agentes (Claude / Codex). Atualizado em
22/12/2026 por Claude. Decisões atuais ficam aqui; o `.superpowers/` (ledger do
Claude) **não vai para o git**.

## O que é

CRM de prospecção de barbearias (`crm/`, Node + `server.cjs`, páginas geradas em
`app/<slug>/`). Funil em `crm/lib/status.cjs`. Leads, status, capturas e configuração
ficam no Supabase (abaixo); `crm/data/` (fora do git) guarda só o que é deste PC (fila,
anexos) e o backup de antes da importação. Mensagem de commit do Matheus é sempre a mesma frase fixa (ver CLAUDE.md global):
`Corrigimos alguns erros e melhoramos a experiência geral. Até breve, Matheus`.

## Sincronização dos leads via Supabase (implementada)

- **Spec (aprovado):** `docs/superpowers/specs/2026-12-22-crm-supabase-design.md`
- **Plano (7 tarefas):** `docs/superpowers/plans/2026-12-22-crm-supabase.md`
- **Branch:** `supabase-sync` (a partir do `master`, merge-base `7c41228`). O `main` do GitHub
  foi avançado para `19b6e1b` (estado funcional) e deve ser avançado de novo para o fim do
  fix wave abaixo. Execução por subagentes (skill `superpowers:subagent-driven-development`):
  um implementador + um revisor por tarefa, revisão final da branch inteira (opus) e um fix wave.
- **Projeto Supabase:** criado pelo Matheus. Credenciais no `.env` da **raiz** (fora do git):
  `NEXT_PUBLIC_SUPABASE_URL`, `NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY` (não usada pelo servidor),
  `SUPABASE_SECRET_KEY`. `lib/env.cjs` também aceita `SUPABASE_URL` / `SUPABASE_SERVICE_ROLE_KEY`
  e lê também `crm/.env` (a raiz vence; use um arquivo só, de preferência `crm/.env`, que o Next
  não lê; o da raiz funciona porque o CRM esvazia as chaves no próprio processo). Nunca ler nem imprimir o `.env`.

### Estado por tarefa (todas concluídas)

| Tarefa | Estado | Commits |
|---|---|---|
| 1 `lib/env.cjs` (+ dependência `@supabase/supabase-js`) | feita e revisada | `5729d29` |
| 2 `supabase/migrations/0001_crm.sql` (+ `0002_privilegios.sql`) | feita e revisada; o Matheus rodou 0001 e 0002 no painel (verificado) | `9aef7a5`, `72a01d7` |
| 3 `lib/banco.cjs` + cliente falso `tests/fixtures/supabase-falso.cjs` | feita, 1 rodada de correção, revisada | `ba814ef`, `319a944` |
| 4 `config.cjs` e `store.cjs` sobre o banco | feita e revisada; Ruling F aplicado | `9ca9ec3`, `8d0b484`, `03e42b6` |
| 5 `server.cjs` e testes HTTP sobre o banco | feita e revisada | `bcdd223`, `eca49c4`, `ba09045` |
| 6 `scripts/importar-supabase.cjs` | feita, 1 rodada de correção, revisada | `686c93e`, `19b6e1b` |
| 7 `.env.example`, importação real, docs | feita: docs em `0967f09`; importação real e fumaça feitas neste PC (abaixo) | `0967f09` |
| Revisão final (opus) + fix wave | revisão "With fixes" (0 Critical, 5 Important); fix wave feito | `32737ce`, `42a8a7b`, `0e081cf` + commit de docs |

### Estado atual

- **Importação real FEITA neste PC em 22/12/2026:** `--dry-run` limpo (1 captura, 29 leads, 0
  órfãos, 0 duplicados, 0 ids trocados); importação de verdade OK; o banco bate com o arquivo
  (avaliar 15, criar 8, descartada 3, subir 3; 62 entradas de histórico). 2ª execução
  inofensiva (1 captura pulada, 0 registros gravados). Teste de fumaça do `server.cjs` real
  (porta 3299, encerrado): 29 leads, configuração e 1 captura.
- **Fix wave da revisão final (22/12/2026):**
  - `32737ce` — a chave secreta não fica mais em `process.env`: `carregarEnv` lê os `.env` com
    `util.parseEnv` e devolve um objeto (as variáveis `SUPABASE_*`/`NEXT_PUBLIC_SUPABASE_*` ficam
    VAZIAS em `process.env`, nunca apagadas: o `next build` roda na raiz e o `@next/env` recarrega o
    `.env` de lá, mas só preenche variável inexistente; as outras — `CLAUDE_BIN`, `LEAD_SCRAPER_DIR`... — entram como antes);
    `server.cjs` e o importador passam esse objeto a `criarSupabase`. Nenhum processo filho
    (claude, next build, shot.cjs, hero_video.py) herda a chave. O agente biolink nega
    `Read(/crm/.env*)` e `Read(**/.env*)`, e a criação vigia os `.env*` da raiz e de `crm/`
    (saiu `crm/data/config.json`, que não é mais a fonte da config).
  - `42a8a7b` — `banco.lerLead(id)` (uma linha só): `getLead`, cada tentativa de `update` e a
    releitura da junção da captura não leem mais a tabela inteira. `lerTudo` avança pelo
    tamanho da página que veio e para na página vazia (não perde leads se `max_rows` < 1000).
  - `0e081cf` — transições de status condicionais dentro do compare-and-swap:
    `setStatus(id, s, { se })` só muda se o status gravado ainda for `se`. `publicarSite` só grava
    `publicUrl`/`previaCriada` se o `slug` gravado ainda é o publicado e só leva a Enviar se ainda
    está em Revisar; `registrarEnvio` só anda com o status se ele não mudou durante o envio.
    `analisarLead`/`conferirDoLead` decidem "só preenche o que falta" pelo registro gravado.
    Erro 502 (banco fora do ar) vai ao console em uma linha.
  - Commit de docs: `crm/README.md` (npm install, saídas da importação, segundo PC,
    `telefoneChave`, precedência dos `.env`) e esta memória.

### Como sincronizar outro computador

1. `git fetch` e `git switch main` + `git pull` (ou `git switch supabase-sync`); em `crm/`:
   `npm install` (dependência nova `@supabase/supabase-js`).
2. Copiar o `.env` (de preferência `crm/.env`) do outro PC (não vem pelo git; modelo em `crm/.env.example`).
3. Testes (de `crm/`): `npm test` (todos verdes; 3 testes pulados são preexistentes).
4. **Antes de usar o CRM nesse PC**, importar o `crm/data/` dele: `node scripts/importar-supabase.cjs
   --dry-run` primeiro, conferir as contagens, depois sem `--dry-run` (ver `crm/README.md`).

### Rulings e decisões que valem daqui em diante

- **A:** testes comparam as colunas que `banco.cjs` grava com `0001_crm.sql`, nos dois sentidos.
- **B:** o store tira `telefoneTipo`/`whatsappLink` (derivados) antes de gravar; nunca em `extras`.
- **E:** `server.cjs` e `server.test.cjs` usam `createStore(banco, …)`; a semente dos testes usa
  `tests/fixtures/semear.cjs`.
- **F:** na captura, leads EXISTENTES passam por `atualizarLead` (CAS, com releitura e nova junção
  em conflito); só os NOVOS por `salvarLeads`; só grava existente se algo mudou.
- **G:** `0002_privilegios.sql` dá GRANT só ao `service_role` (projetos novos não dão sozinhos); a
  chave publicável é negada com 42501 (verificado).
- **Importação:** `saveCapture` com id de captura que já existe dá **409** antes de tocar leads; o
  importador **pula** capturas que já estão no banco. Conflito: fica o banco só se a última
  entrada de `historico` dele for ESTRITAMENTE mais nova; empate grava o arquivo. `excluir` não
  cria histórico. Registros sem lead são listados como órfãos e não entram; registro com chave
  alias segue `identidades.find`, os outros do mesmo lead viram "duplicados"; ids que mudaram
  saem em `idsTrocados` (renomear `crm/data/anexos/<id>`).
- `banco.salvarLeads`/`atualizarLead` **não mutam** o lead recebido; após CAS `false`, reler.
- Operações de um lead usam `banco.lerLead`; só `listLeads` lê a tabela inteira.
- Status decidido sobre leitura antiga (depois de build, deploy, envio) usa `setStatus(..., { se })`.
- `telefoneChave` guarda **um** telefone (o primeiro): a junção por telefone usa só ele.
- Config (`crm_config`) é "última gravação vence" (sem CAS): deferido, muda raramente.
- Sem worktree separado: `crm/node_modules`, `.env` e `crm/data/` ficam na pasta do projeto.
- O ledger do SDD (`.superpowers/`) **não vai ao git**.

### Pendências do Matheus

- **Importar o `crm/data/` do OUTRO PC** (rodar `--dry-run` antes), antes de usar o CRM nele.
- No outro PC: `npm install` em `crm/` (dependência nova) e copiar o `.env` (de preferência `crm/.env`).
- Avançar o `main` do GitHub para o fim do fix wave (o controlador faz o push).
- Credencial do GitHub: se o push der 403 de novo, reautenticar (Credential Manager).

### Adiados (registrados, para triar depois)

- Da revisão final, fora do fix wave: reenvio de WhatsApp duplicado se o Supabase cair logo
  após o envio (Minor 4); `limparInterrompidas` com o banco fora do ar na partida (Minor 6);
  ordem das tarefas de "Hoje" (Minor 7); insert-only para lead novo na captura (corrida rara do
  Ruling F); cliente falso mais fiel ao PostgREST; testes extras de T1/T2/T5/T6 listados no ledger.
- T1: erro de leitura de `.env` sem mensagem em português (`carregarEnv` fora do try em
  `server.cjs`); faltam testes de "ambas ausentes" e "string vazia"; sem `engines` no
  `package.json`.
- T2: teste de RLS só conta ocorrências (e casa em comentários); regex pega o 1º `check`.
- T3: o falso ordena `null` diferente do Postgres, aceita `id` repetido no mesmo upsert e não
  valida tipos `int`; parser de colunas da migration trata linha com 2 espaços (ex.
  `primary key (id)`) como coluna; `instante()` do falso só entende UTC.
- T6: o importador relê a tabela inteira por registro (único uso, poucos leads); fonte
  desconhecida derruba o arquivo com aviso enganoso.

## Decisão: CRM local (22/12/2026)

Matheus decidiu manter o CRM rodando localmente em cada PC, com os leads compartilhados pelo
Supabase. A Vercel serve só para as páginas dos clientes (`app/<slug>/`). Painel online, login e
uso pelo celular ficam fora do escopo: o CRM usa Playwright, Baileys, o CLI `claude` local e o
disco local, então não roda na Vercel. Rever só se ele pedir.

## Fora do escopo (spec)

Anexos/vídeos, sincronizar `app/<slug>/` (segue pelo git), login, celular. `fila.json` e
as sessões de WhatsApp/Instagram (`%LOCALAPPDATA%\prospec-crm`) continuam locais.
