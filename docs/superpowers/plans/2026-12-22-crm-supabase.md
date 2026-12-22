# Katana CRM no Supabase — Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Leads, status, histórico, capturas e configuração do CRM passam de `crm/data/` (arquivos locais) para um projeto Supabase, para os dois PCs verem e gravarem a mesma coisa.

**Architecture:** `store.cjs` e `config.cjs` deixam de usar `fs` e passam a usar um `banco` (`lib/banco.cjs`), uma camada fina sobre o cliente `supabase-js` que traduz linha SQL ↔ objeto do lead. A junção de capturas acontece na gravação (`saveCapture`), não a cada leitura. Alterações de um lead usam compare-and-swap em `atualizado_em` para dois PCs não se atropelarem. Nos testes, o cliente Supabase é um falso em memória.

**Tech Stack:** Node 24 (`node --test`, `process.loadEnvFile`), CommonJS, `@supabase/supabase-js`, Postgres (migration `.sql` rodada à mão no painel do Supabase).

**Spec:** `docs/superpowers/specs/2026-12-22-crm-supabase-design.md`

## Global Constraints

- Não pode perder nem embaralhar os status já gravados; a importação preserva `status`, `historico` e demais campos do registro.
- A chave do banco nunca vai ao navegador; o servidor segue só em `127.0.0.1`. Nenhuma rota devolve `.env` nem a chave.
- Variáveis (nomes do painel novo do Supabase, já no `.env` da raiz): `NEXT_PUBLIC_SUPABASE_URL` e `SUPABASE_SECRET_KEY`. `NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY` **não** é usada pelo servidor. Aceitar também `SUPABASE_URL` / `SUPABASE_SERVICE_ROLE_KEY` como alternativa.
- RLS ligada sem política nas três tabelas: só a chave secreta acessa.
- Fora do escopo: anexos e vídeos, sincronizar `app/<slug>/`, login, celular. `fila.json` e as sessões de WhatsApp/Instagram (`%LOCALAPPDATA%\prospec-crm`) continuam locais.
- Status aceitos = ids de `crm/lib/status.cjs` (`avaliar, criar, criando, revisar, subir, enviar, abordado, apresentado, preco, aceitou, cliente, perdido, cancelado, descartada`).
- Nenhum teste usa a rede. Mensagens de erro ao usuário em português. Erros do banco viram HTTP 502.
- Comandos rodam em `c:\APPWEB\ProspectCRM\crm`; suíte inteira: `npm test`.
- **Commits:** a mensagem é sempre exatamente `Corrigimos alguns erros e melhoramos a experiência geral. Até breve, Matheus`, sem mais nada (regra global do Matheus). Gravar a frase num arquivo e usar `git commit -F <arquivo>`; conferir com `git log -1 --format=%B`.

## Review Focus

1. **Dois PCs gravam o mesmo lead ao mesmo tempo** (um muda notas, o outro o status): as duas mudanças sobrevivem; se o conflito não resolve em 5 tentativas, erro 409 em português. Teste na Task 4.
2. **Supabase fora do ar / erro de rede:** a API responde 502 com mensagem clara, o servidor não cai e nada fica gravado pela metade. Teste na Task 3 (banco) e Task 5 (HTTP).
3. **`.env` sem as chaves:** o servidor não sobe e a mensagem cita os *nomes* das variáveis que faltam, nunca os valores. Teste na Task 1.
4. **Campo que o servidor grava no registro e não tem coluna** (`naoAchado`, `suposto`, `previaCriada`, `respondeuEm`, `analise`…): não se perde, vai e volta por `extras`. Teste na Task 3.
5. **Leads sem telefone** de fontes diferentes nunca se juntam entre si, e **lead excluído** não volta ao recapturar. Teste na Task 4.

---

## File Structure

- Create `crm/lib/env.cjs` — carrega `.env` e valida chaves.
- Create `crm/lib/banco.cjs` — repositório sobre o cliente Supabase (único lugar que conhece colunas).
- Create `supabase/migrations/0001_crm.sql` — tabelas e RLS.
- Create `crm/tests/fixtures/supabase-falso.cjs` e `crm/tests/fixtures/semear.cjs` — cliente falso e atalho para semear capturas nos testes.
- Modify `crm/lib/config.cjs`, `crm/lib/store.cjs`, `crm/server.cjs`, `crm/package.json`.
- Create `crm/scripts/importar-supabase.cjs`.
- Modify `crm/tests/store.test.cjs`, `crm/tests/server.test.cjs` (semente via `semear`, sem arquivos de captura).
- Create `crm/.env.example`; modify `.gitignore`, `crm/README.md`, `docs/superpowers/specs/2026-12-22-crm-supabase-design.md`.

---

### Task 1: Dependência, carregamento do `.env` e cliente Supabase

**Files:**
- Modify: `crm/package.json` (dependência `@supabase/supabase-js`)
- Create: `crm/lib/env.cjs`
- Test: `crm/tests/env.test.cjs`

**Interfaces:**
- Produces:
  - `carregarEnv(pastas?: string[]): NodeJS.ProcessEnv` — para cada pasta (padrão `[raiz do repo, crm/]`) que tenha `.env`, chama `process.loadEnvFile`; valor já presente no ambiente não é sobrescrito; arquivo ausente é ignorado. Devolve `process.env`.
  - `credenciais(env = process.env): { url: string, chave: string }` — lê `NEXT_PUBLIC_SUPABASE_URL` ‖ `SUPABASE_URL` e `SUPABASE_SECRET_KEY` ‖ `SUPABASE_SERVICE_ROLE_KEY`; se faltar, lança `Error` com `status: 500` e mensagem `Faltam no .env: <nomes>.`
  - `criarSupabase(env = process.env)` — `createClient(url, chave, { auth: { persistSession: false } })`.

- [ ] **Step 1: Instalar a dependência.** Run: `npm install @supabase/supabase-js` (em `crm/`). Expected: `package.json` e `package-lock.json` mudam, sem erro.
- [ ] **Step 2: Write the failing tests** em `crm/tests/env.test.cjs`:
  - `credenciais lê os nomes do painel novo` — env `{ NEXT_PUBLIC_SUPABASE_URL: 'https://x.supabase.co', SUPABASE_SECRET_KEY: 'k' }` → `{ url: 'https://x.supabase.co', chave: 'k' }`.
  - `credenciais aceita os nomes alternativos` — `SUPABASE_URL` + `SUPABASE_SERVICE_ROLE_KEY`.
  - `credenciais sem chave diz quais variáveis faltam, sem valores` — env `{ NEXT_PUBLIC_SUPABASE_URL: 'https://segredo.example' }` → rejeita com `status: 500` e `message` que casa `/SUPABASE_SECRET_KEY/` e **não** contém `segredo`.
  - `carregarEnv lê o .env da pasta e não sobrescreve o que já existe` — pasta temporária com `.env` contendo `ENV_TESTE_A=1` e `ENV_TESTE_B=2`; antes, `process.env.ENV_TESTE_B = 'ja'`; depois `ENV_TESTE_A === '1'` e `ENV_TESTE_B === 'ja'` (limpar as duas em `t.after`).
- [ ] **Step 3: Run** `node --test tests/env.test.cjs`. Expected: FAIL (`Cannot find module '../lib/env.cjs'`).
- [ ] **Step 4: Implement** `crm/lib/env.cjs` com as três funções acima.
- [ ] **Step 5: Run** `node --test tests/env.test.cjs`. Expected: 4 passando.
- [ ] **Step 6: Commit** `crm/package.json crm/package-lock.json crm/lib/env.cjs crm/tests/env.test.cjs`.

---

### Task 2: Migration SQL

**Files:**
- Create: `supabase/migrations/0001_crm.sql`
- Test: `crm/tests/migration.test.cjs`

**Interfaces:**
- Produces (colunas que `banco.cjs` da Task 3 usa, todas em snake_case):
  - `crm_leads`: `id text primary key` (hash de 64 hex), `nome, telefone, telefone_chave, endereco, site, instagram, link_maps, origem text`, `links jsonb not null default '[]'`, `avaliacoes int`, `nota numeric`, `capturado_em timestamptz`, `identidades text[] not null`, `fontes text[] not null`, `status text not null default 'avaliar'` com `CHECK (status in (…14 ids…))`, `motivo_perda text`, `entrada_cents int`, `mensalidade_cents int`, `apresentado_em timestamptz`, `followups jsonb not null default '[]'`, `notas text not null default ''`, `revisao text`, `historico jsonb not null default '[]'`, `conferencia jsonb`, `slug text`, `public_url text`, `excluido boolean not null default false`, `extras jsonb not null default '{}'`, `atualizado_em timestamptz not null default now()`. Índices em `telefone_chave` e `status`.
  - `crm_capturas`: `id text primary key, fonte text not null, consulta text, capturado_em timestamptz not null, novos int not null default 0, repetidos int not null default 0`.
  - `crm_config`: `id int primary key default 1 check (id = 1)`, `dados jsonb not null`, `atualizado_em timestamptz not null default now()`.
  - `alter table … enable row level security` nas três, sem `create policy`.

- [ ] **Step 1: Write the failing test** `crm/tests/migration.test.cjs`, lendo o `.sql` como texto:
  - `o CHECK de status tem exatamente as etapas de status.cjs` — extrai a lista entre parênteses do `check (status in (...))` e compara (sem ordem) com `STATUSES.map(s => s.id)`.
  - `as três tabelas têm RLS ligada e nenhuma política` — três ocorrências de `enable row level security`, nenhuma de `create policy`.
- [ ] **Step 2: Run** `node --test tests/migration.test.cjs`. Expected: FAIL (arquivo não existe).
- [ ] **Step 3: Write** `supabase/migrations/0001_crm.sql` com as tabelas acima (`create table if not exists`).
- [ ] **Step 4: Run** o teste. Expected: 2 passando.
- [ ] **Step 5: Commit** `supabase/migrations/0001_crm.sql crm/tests/migration.test.cjs`.
- [ ] **Step 6 (Matheus, à mão):** abrir o SQL Editor do projeto Supabase, colar o conteúdo de `0001_crm.sql` e executar. Conferir que `crm_leads`, `crm_capturas` e `crm_config` aparecem em Table Editor. Só depois seguir para a Task 7.

---

### Task 3: Cliente falso e camada `banco`

**Files:**
- Create: `crm/tests/fixtures/supabase-falso.cjs`
- Create: `crm/lib/banco.cjs`
- Test: `crm/tests/banco.test.cjs`

**Interfaces:**
- Produces, `supabase-falso.cjs`: `supabaseFalso({ falhar } = {}): client` — `client.from(tabela)` devolve builder encadeável e *thenable* (`await` → `{ data, error }`) com `select(colunas?)`, `eq(coluna, valor)`, `in(coluna, valores)`, `order(coluna, { ascending })`, `insert(linha|linhas)`, `upsert(linha|linhas, { onConflict })`, `update(patch)`, `maybeSingle()`. `update(...).eq(...).select()` devolve as linhas atualizadas (vazio se nenhuma casou). Chave primária: `id` (e `crm_config.id`). `insert` de `id` repetido → `error: { code: '23505' }`. `falhar: (tabela, operacao) => Error|null` injeta erro de rede (`error: { message }`). Estado em `client.tabelas` (objeto de arrays) para os testes inspecionarem.
- Produces, `banco.cjs`: `criarBanco(supabase)` com
  - `listarLeads(): Promise<Lead[]>` — todos, inclusive excluídos.
  - `salvarLeads(leads: Lead[]): Promise<void>` — upsert por `id`, fixa `atualizadoEm = agora`.
  - `atualizarLead(lead: Lead, versaoAnterior: string): Promise<boolean>` — update `where id = lead.id and atualizado_em = versaoAnterior`; `true` se 1 linha mudou, `false` se nenhuma (conflito). Fixa novo `atualizadoEm`.
  - `listarCapturas(): Promise<CapturaResumo[]>` (mais nova primeiro) e `inserirCaptura(c: CapturaResumo): Promise<boolean>` (`false` se o id já existe).
  - `lerConfig(): Promise<object|null>` e `gravarConfig(obj): Promise<void>`.
  - Todo erro do cliente vira `Error` com `status: 502` e `message: 'Não foi possível falar com o banco de dados: <mensagem>'`.
  - **Lead** (objeto JS, camelCase) = `{ id, nome, telefone, telefoneChave, endereco, site, instagram, linkMaps, links, avaliacoes, nota, origem, capturadoEm, identidades, fontes, status, motivoPerda, entradaCents, mensalidadeCents, apresentadoEm, followups, notas, revisao, historico, conferencia, slug, publicUrl, excluido, atualizadoEm, ...demais }`. Toda propriedade fora dessa lista conhecida vai para `extras` (jsonb) na ida e volta como propriedade comum na volta.

- [ ] **Step 1: Write the failing tests** `crm/tests/banco.test.cjs`:
  - `salvarLeads e listarLeads fazem ida e volta sem perder nada` — lead completo com `naoAchado: ['a']` e `previaCriada: '2026-12-20'` (campos sem coluna) → `listarLeads()` devolve `deepEqual` (menos `atualizadoEm`), e `tabelas.crm_leads[0].extras` deepEqual `{ naoAchado: ['a'], previaCriada: '2026-12-20' }`.
  - `atualizarLead só grava se a versão bate` — salvar; ler `atualizadoEm` v1; `atualizarLead({ ...lead, notas: 'A' }, v1)` → `true`; repetir com o mesmo `v1` → `false` e a nota continua `'A'`.
  - `inserirCaptura devolve false para id repetido`.
  - `lerConfig devolve null sem linha e gravarConfig regrava a mesma linha` (`tabelas.crm_config.length === 1` depois de duas gravações).
  - `erro de rede vira 502 em português` — `supabaseFalso({ falhar: () => new Error('fetch failed') })` → `listarLeads()` rejeita com `status: 502` e `/Não foi possível falar com o banco/`.
- [ ] **Step 2: Run** `node --test tests/banco.test.cjs`. Expected: FAIL (módulos não existem).
- [ ] **Step 3: Implement** o falso e o `banco.cjs`. Mapeamento: tabela de pares `[propriedade, coluna]` em um só lugar; datas como string ISO.
- [ ] **Step 4: Run** `node --test tests/banco.test.cjs`. Expected: 5 passando.
- [ ] **Step 5: Commit** os três arquivos.

---

### Task 4: `config.cjs` e `store.cjs` sobre o banco

**Files:**
- Modify: `crm/lib/config.cjs`
- Modify: `crm/lib/store.cjs`
- Create: `crm/tests/fixtures/semear.cjs`
- Modify: `crm/tests/store.test.cjs`
- Create: `crm/tests/config.test.cjs`

**Interfaces:**
- Consumes: `criarBanco` e `supabaseFalso` (Task 3).
- Produces:
  - `createConfig(banco)` — `{ read(): Promise<Config>, write(patch): Promise<Config> }`, mesma validação, mesmos erros 400 e mesmo `MENSAGENS_PADRAO` de hoje. `read` sem linha no banco devolve `PADRAO`. Gravações continuam enfileiradas.
  - `createStore(banco, { precos })` — **primeiro argumento muda de `dataDir` para `banco`**. Mesmos métodos de hoje: `listLeads(): { leads, warnings: [] }`, `getLead(id)`, `setStatus(id, status, { motivo, sistema })`, `patchLead(id, corpo)`, `update(id, mudar)`, `excluir(id)`, `criarLead(corpo)`, `listCaptures(): { captures, warnings: [] }`.
  - `saveCapture(capture, { id } = {}): Promise<string>` — gera o id (`<fonte>-<ISO com : e . trocados por ->`) se não vier; `capturadoEm = capture.capturado_em ?? capture.leads[0]?.capturado_em ?? agora`; **junta aqui**: para cada lead bruto calcula `identidade(bruto, capturaId, indice)` e `telefoneChave = normalizePhone(telefone)`; casa com lead existente (excluídos inclusive) se `identidades` contém a chave, ou se `telefoneChave` não vazio é igual e a fonte da captura ainda não está em `fontes`; senão cria lead novo (`id` = primeira identidade, `status: 'avaliar'`). Casou: soma identidade e fonte, e atualiza `avaliacoes`/`nota` quando a avaliação nova não é nula. Grava os leads (`salvarLeads`) e `inserirCaptura({ id, fonte, consulta, capturadoEm, novos, repetidos })`. Capturas importadas fora de ordem funcionam porque o `id` do lead já está fixado.
  - `update(id, mudar)`: lê o lead, aplica `mudar(registro)` (mesma função que o servidor já passa, hoje sobre o registro), valida, chama `atualizarLead(lead, versaoLida)`; se `false`, relê e reaplica, até 5 tentativas, depois `fail(409, 'Esta ficha mudou em outro computador. Tente de novo.')`. Continua passando por uma fila interna por processo.
  - `semear(banco, capturas: Array<{ id?: string, fonte?: string, consulta?: string, leads: object[] }>, { precos })` em `tests/fixtures/semear.cjs` — cria um `createStore` descartável e chama `saveCapture` em ordem; devolve os ids.
- Os helpers do arquivo de teste mudam de `gravarMaps(capturasDir, nome, leads)` (que escrevia arquivo) para chamar `semear`; `novaLoja(t)` devolve `{ banco, supabase, store }` sobre `supabaseFalso()`. As **asserções dos testes existentes não mudam**; só a semente e o `novaLoja`.

- [ ] **Step 1: Adaptar os testes existentes de `store.test.cjs`** para a nova semente e `novaLoja`; remover os testes que só existem por causa de arquivo (`stages.json` inválido/corrompido, captura `.json` ilegível): o cenário deixa de existir com o banco. Run `node --test tests/store.test.cjs`. Expected: FAIL (`createStore` ainda espera `dataDir`).
- [ ] **Step 2: Write the failing tests novos** em `store.test.cjs`:
  - `dois computadores mudando o mesmo lead não perdem nenhuma alteração` — dois `createStore` sobre o **mesmo** `banco`; ambos leem o lead; A faz `patchLead` de notas, B faz `setStatus('criar')` sem reler; no fim o lead tem notas **e** status `criar`.
  - `conflito que não resolve vira 409` — `banco.atualizarLead` substituído por `async () => false`; `setStatus` rejeita com `status: 409` e `/outro computador/`.
  - `a junção acontece na gravação: a segunda captura não recria o lead` — Maps depois OSM, mesmo telefone → `listLeads().leads.length === 1`, `listCaptures().captures[0]` com `novos: 0, repetidos: 1`.
  - `leads sem telefone de fontes diferentes continuam separados` — Maps e OSM, ambos `telefone: null`, identidades diferentes → 2 leads.
  - `lead excluído não volta ao recapturar` — `excluir(id)`; `saveCapture` com o mesmo lead; `listLeads()` continua sem ele.
  - `um campo gravado pelo servidor sem coluna sobrevive` — `store.update(id, r => { r.naoAchado = ['x']; })` → `getLead(id).naoAchado` deepEqual `['x']`.
- [ ] **Step 3: Escrever** `crm/tests/config.test.cjs`: `read sem dados devolve os padrões`; `write mescla mensagens e grava uma linha só`; `write rejeita preço negativo com 400`; `duas gravações simultâneas não se perdem` (`Promise.all` de `{instagram:'@a'}` e `{whatsapp:'33'}` → `read` tem os dois).
- [ ] **Step 4: Run** `node --test tests/store.test.cjs tests/config.test.cjs`. Expected: FAIL.
- [ ] **Step 5: Implement** `config.cjs` (sem `fs`) e `store.cjs` conforme as Interfaces. Reaproveitar sem mudar `identidade`, `dadosDoLead`, `montar`, `registroValido`, `CAMPOS_EDITAVEIS` e as validações de `patchLead`/`criarLead`; remover `lerRegistros`, `gravarRegistros`, `lerCapturas`, `juntar` e todo uso de `fs`/`path`.
- [ ] **Step 6: Run** os dois arquivos. Expected: todos passando.
- [ ] **Step 7: Commit** (`lib/config.cjs lib/store.cjs tests/fixtures/semear.cjs tests/store.test.cjs tests/config.test.cjs`).

---

### Task 5: `server.cjs` no banco e testes HTTP

**Files:**
- Modify: `crm/server.cjs` (`createServer`, `main`)
- Modify: `crm/tests/server.test.cjs`

**Interfaces:**
- Consumes: `createConfig(banco)`, `createStore(banco, { precos })`, `criarBanco`, `criarSupabase`, `carregarEnv`, `supabaseFalso`, `semear`.
- Produces: `createServer({ banco, dataDir, … })` — se `banco` não vier, usa `criarBanco(criarSupabase(carregarEnv()))`. `dataDir` continua para `fila.json`, `anexos/`, `maps-bruto/`. Na inicialização (`main`, quando `require.main === module`), `carregarEnv()` roda antes de `createServer`; se faltar chave, imprime a mensagem e sai com código 1. Erros do banco chegam ao cliente como `502 { erro }` pelo mesmo tratador de `status` que já existe.

- [ ] **Step 1: Adaptar** `abrir(t, …)` em `server.test.cjs`: criar `banco = criarBanco(supabaseFalso())`, semear com `semear(banco, [{ id: 'maps-antiga', leads: [doMaps('Barbearia Um', 'um')] }])` quando `semente`, e passar `banco` ao `createServer`; devolver também `banco`. Trocar os demais `fs.writeFile(.../capturas/...)` do arquivo por `semear(banco, …)` (buscar com `grep -n "capturas" tests/server.test.cjs`). Testes que escrevem `fila.json` ficam como estão.
- [ ] **Step 2: Write the failing test** `banco fora do ar vira 502 e o servidor continua de pé` — `abrir(t, { supabase: supabaseFalso({ falhar: (tabela, op) => (op === 'select' && tabela === 'crm_leads') ? new Error('fetch failed') : null }) })`; `GET /api/leads` → `status 502` e `corpo.erro` casa `/banco de dados/`; `GET /api/config` (outra tabela) → 200. (`abrir` aceita `supabase` para montar o `banco`.)
- [ ] **Step 3: Run** `node --test tests/server.test.cjs`. Expected: FAIL (servidor ainda chama `createStore(dataDir…)`).
- [ ] **Step 4: Implement** a troca em `createServer` e `main`.
- [ ] **Step 5: Run** `npm test`. Expected: suíte inteira passando (a Python `test_bridge.py` não entra em `node --test`).
- [ ] **Step 6: Commit** `server.cjs tests/server.test.cjs`.

---

### Task 6: Script de importação

**Files:**
- Create: `crm/scripts/importar-supabase.cjs`
- Test: `crm/tests/importar.test.cjs`

**Interfaces:**
- Consumes: `createStore`, `criarBanco`, formato de `crm/data/` (`capturas/*.json`, `capturas/.crm/stages.json`, `config.json`).
- Produces: `importar({ dataDir, banco, precos }): Promise<{ capturas: number, leads: number, status: number, pulados: number, orfaos: string[], config: boolean }>` e CLI `node scripts/importar-supabase.cjs [--dir <crm/data>] [--dry-run]` (usa `carregarEnv` + `criarSupabase`; `--dry-run` só imprime o resumo e não grava; imprime contagens, nunca chaves).
  - Capturas: ordem por `capturadoEm` (mesma regra do leitor antigo: `data.capturado_em ?? leads[0].capturado_em ?? mtime`), `saveCapture(conteudo, { id: nomeDoArquivo })`; captura cujo id já existe em `crm_capturas` é pulada.
  - Registros (`stages.json`): para cada `id`, acha o lead por `id` ou `identidades`; sem lead → vai em `orfaos`; lead existente no banco com `historico` cuja última entrada (`em`) é **mais recente** que a do registro importado → mantém o do banco; senão grava o do arquivo, sobre os dados do lead.
  - Config: grava `config.json` só se `crm_config` estiver vazia.

- [ ] **Step 1: Write the failing tests** (pasta temporária com `capturas/maps-a.json`, `capturas/.crm/stages.json`, `config.json`; banco sobre `supabaseFalso()`):
  - `importa capturas e preserva o status e o histórico do arquivo` — registro com `status: 'subir'` e 2 entradas de histórico → `getLead(id)` com o mesmo status e `historico.length === 2`.
  - `rodar duas vezes não duplica nada` — segunda execução: `capturas: 0`, `leads` iguais, `tabelas.crm_leads.length` igual.
  - `lead que já está no banco com histórico mais novo não é sobrescrito` — banco com `status: 'enviar'`, última entrada de 2026-12-21; arquivo com `status: 'criar'`, última entrada de 2026-12-10 → fica `enviar`, `pulados: 1`.
  - `registro sem lead vira órfão e não quebra` — `orfaos` lista o id.
  - `--dry-run não grava` — `tabelas.crm_leads` vazia depois.
  - `config só entra se o banco não tiver` — duas execuções com `config.json` diferente → vale a primeira.
- [ ] **Step 2: Run** `node --test tests/importar.test.cjs`. Expected: FAIL.
- [ ] **Step 3: Implement** `importar` e a CLI.
- [ ] **Step 4: Run** `node --test tests/importar.test.cjs`. Expected: 6 passando; depois `npm test` inteiro.
- [ ] **Step 5: Commit**.

---

### Task 7: Rodar de verdade, documentar e fechar

**Files:**
- Create: `crm/.env.example`
- Modify: `.gitignore` (exceção `!.env.example`), `crm/README.md`, `docs/superpowers/specs/2026-12-22-crm-supabase-design.md`, `c:\APPWEB\MEMORIA_COMPARTILHADA.md`

- [ ] **Step 1: Escrever `crm/.env.example`** com as chaves `NEXT_PUBLIC_SUPABASE_URL=` e `SUPABASE_SECRET_KEY=` vazias e uma linha dizendo que o `.env` real fica na raiz ou em `crm/`. Adicionar `!.env.example` ao `.gitignore`. Run `git check-ignore -v crm/.env.example` → sem saída (não ignorado); `git check-ignore -v .env` → ignorado.
- [ ] **Step 2: Importação de verdade (depois do Step 6 da Task 2).** Run `node scripts/importar-supabase.cjs --dry-run` e conferir as contagens contra `crm/data/`; depois `node scripts/importar-supabase.cjs`. Expected: nenhuma linha de erro; no Table Editor, `crm_leads` com o mesmo número de leads de antes.
- [ ] **Step 3: Subir o CRM** (`node server.cjs`), abrir a lista e conferir que os leads e os status batem com os do começo (os 8 em Preparar e 2 em Subir na vercel que estão neste PC). Mudar um status e ver a linha mudar no Supabase.
- [ ] **Step 4: Documentar:** README do `crm/` (variáveis, ordem migration → import → subir, "fila.json e sessões continuam locais", `crm/data/` vira só backup); acertar o spec (nomes das variáveis, colunas `identidades`/`fontes`/`telefone_chave`/`extras`, compare-and-swap); registrar a decisão e a verificação em `MEMORIA_COMPARTILHADA.md`.
- [ ] **Step 5: Commit**.

---

## Self-review

- **Cobertura do spec:** projeto novo (feito pelo Matheus) · migration com as três tabelas e RLS (Task 2) · `store`/`config` no Supabase com junção na gravação (Task 4) · chave em `.env` + `.env.example` (Tasks 1 e 7) · importação com regra do histórico mais recente (Task 6) · `fila.json` e sessões locais (Global Constraints, sem tarefa) · testes sem rede com cliente falso (Task 3).
- **Consistência de nomes:** `criarBanco` → `listarLeads/salvarLeads/atualizarLead/listarCapturas/inserirCaptura/lerConfig/gravarConfig` usados igual nas Tasks 4–6; `semear(banco, capturas, { precos })` igual nas Tasks 4–5; `createStore(banco, …)` igual em 4–6.
- **Risco aberto:** o servidor continua assíncrono em tudo (já era), então nenhuma rota precisa mudar de forma além de `createServer`.
