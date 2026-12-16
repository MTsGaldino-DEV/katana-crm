# Lista de prospecção e novo visual do CRM Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Trocar a tela Leads por uma lista de prospecção ordenada por avaliações do Google, com WhatsApp, site e Instagram conferidos por lead, e refazer o visual do CRM (barra lateral do GIRO, paleta preto, claro e laranja).

**Architecture:** Os dados novos (`nota`, `avaliacoes`) entram pela captura do Maps e pela fusão de `store.cjs`; a conferência (`conferencia.cjs`) roda sob demanda, em segundo plano e depois de cada captura, e grava o resultado no registro do lead. O front continua em JavaScript puro: `index.html`, `app.css`, `app.js`, `leads.js`, `ficha.js`, sem build. Tudo que vem da internet entra na página por `textContent`.

**Tech Stack:** Node CommonJS (`node:http`, `node --test`), Playwright (já instalado em `crm/node_modules`) para a captura e os testes de interface.

**Spec:** `docs/superpowers/specs/2026-12-15-lista-de-prospeccao-e-novo-visual-design.md`

## Global Constraints

- O CRM escuta só em `127.0.0.1`; dados em `crm/data`, fora do git. Nunca iniciar servidor de desenvolvimento nem observador; só `npm --prefix crm test` e comandos que terminam.
- CSP fixa do servidor: `style-src 'self' https://fonts.googleapis.com`, `img-src 'self' data:`. Nada de atributo `style=""` no HTML nem `innerHTML`; estilo dinâmico só por `elemento.style.x = ...`, e SVG por `createElementNS` e `setAttribute`.
- Nome, endereço, site e links dos leads vêm da internet: entram como texto; só `http` e `https` viram `<a>` (`linkSeguro` em `ficha.js`).
- Requisição a site de lead só depois de `hostPublico` (de `lib/instagram.cjs`) em cada salto, no máximo 5 redirecionamentos, 15 s por requisição, 512 KB lidos.
- A conferência preenche só o que falta no lead (Instagram, telefone); nunca sobrescreve dado que o dono editou.
- Paleta (variáveis CSS em `:root`): barra lateral `#141416`, fundo `#F3F3F4`, cartão `#FFFFFF`, texto `#111111`, laranja `#F5A524`, laranja claro `#FFC857`, pêssego `#FFF1E3`, positivo `#1F9D55`, negativo `#D64545`; botão principal preto com texto branco. Título e corpo na fonte do sistema (sem Mokoto, sem Michroma).
- Seletores que os testes atuais usam e que continuam existindo: `aside button[data-t=inicio|captura|leads|config]` (com `aria-current="page"` no ativo), `#kanban .col[data-s]`, `.lead`, `#modo button[data-m=kanban|lista]`, `#fase button[data-f]`, `#lista`, `#ficha`, `#f-nome`, `#f-aviso`, `#cap-*`, `#cfg-*`.
- Commits terminam com `Co-Authored-By: Claude Sonnet 5.5 <noreply@anthropic.com>`. Testes: `cd crm && node --test tests/<arquivo>` por tarefa; `npm --prefix crm test` no fim de cada tarefa.

## Review Focus

1. **Lead sem avaliações** (as 30 já capturadas): vai para o fim da ordem por avaliações, aparece como "—" e nunca quebra a lista nem vem primeiro. Testes: Task 1 (`ordenarPorAvaliacoes`) e Task 5.
2. **Site hostil ou lento:** redireciona para `127.0.0.1` ou rede local, devolve página gigante, binário ou demora. A conferência marca `bloqueado` ou `nao_respondeu` e não lê além de 512 KB. Teste: Task 3.
3. **Falso Instagram no HTML:** `instagram.com/p/…`, `/reel/…`, `/accounts/login`, `/explore`, `/share` não são perfil; só vale um usuário de 1 a 30 caracteres `[A-Za-z0-9._]`. Teste: Task 3.
4. **Telefone fora do padrão:** vazio, `0800`, fixo `(33) 3271-0000`, número de 11 dígitos sem o 9 depois do DDD, DDI estrangeiro. Só celular válido ganha link de WhatsApp. Teste: Task 1.
5. **Reconferir não destrói edição do dono:** Instagram ou telefone já preenchido fica como está; a nova conferência só substitui o bloco `conferencia`. Teste: Task 3.

---

### Task 1: Dados do lead (avaliações, nota, tipo de telefone)

**Files:**
- Create: `crm/lib/avaliacao.cjs`, `crm/tests/avaliacao.test.cjs`, `crm/tests/phone.test.cjs`
- Modify: `crm/lib/phone.cjs`, `crm/lib/store.cjs` (`dadosDoLead`, `juntar`, `montar`), `crm/tests/store.test.cjs`

**Interfaces:**
- Produces:
  - `lerAvaliacao(rotulo: string | null | undefined): { nota: number, avaliacoes: number } | null`
  - `ordenarPorAvaliacoes<T extends { avaliacoes?: number | null, nota?: number | null }>(itens: T[]): T[]` (novo array; avaliações decrescente, depois nota decrescente, sem avaliações por último, empate mantém a ordem original)
  - `tipoDeTelefone(raw): 'celular' | 'fixo' | null` e `linkDoWhatsapp(raw): string | null` (`https://wa.me/55DDDNUMERO`, só para celular), ambos em `phone.cjs`
  - Todo lead de `store.listLeads()` ganha `nota: number | null`, `avaliacoes: number | null`, `telefoneTipo: 'celular' | 'fixo' | null`, `whatsappLink: string | null`.

- [ ] **Step 1: Write the failing tests**

`avaliacao.test.cjs`: `lerAvaliacao('4,8 estrelas 312 avaliações')` deep-equals `{ nota: 4.8, avaliacoes: 312 }`; `'4,5 estrelas 1.234 Avaliações'` dá `{ nota: 4.5, avaliacoes: 1234 }`; `'5,0 estrelas 1 avaliação'` dá `{ nota: 5, avaliacoes: 1 }`; `'Sem avaliações'`, `'4,8 estrelas'`, `''`, `null` dão `null`. `ordenarPorAvaliacoes` sobre `[{n:'a',avaliacoes:null},{n:'b',avaliacoes:10,nota:4},{n:'c',avaliacoes:300,nota:4.1},{n:'d',avaliacoes:10,nota:4.9},{n:'e'}]` devolve a ordem `c, d, b, a, e` (nomes) e não altera o array de entrada.

`phone.test.cjs`: `tipoDeTelefone('(33) 98839-8451')` é `'celular'`; `'(33) 3271-0000'` é `'fixo'`; `'(33) 88839-8451'` (11 dígitos sem 9 depois do DDD) é `null`; `'0800 123 4567'`, `''`, `null`, `'+1 305 555 0100'` são `null`. `linkDoWhatsapp('(33) 98839-8451')` é `'https://wa.me/5533988398451'`; para fixo e para `null` devolve `null`.

`store.test.cjs` (reusar `novaLoja`, `gravarMaps`, `doMaps`): (a) lead de captura com `avaliacoes: 312, nota: 4.8` expõe os dois campos, `telefoneTipo: 'celular'` e `whatsappLink` começando com `https://wa.me/55`; (b) lead sem os campos tem `nota` e `avaliacoes` `null`; (c) duas capturas do mesmo lugar, a mais antiga sem avaliações e a mais nova com `avaliacoes: 40`, resultam em um único lead com `avaliacoes: 40`; (d) `avaliacoes: -3`, `nota: 9` e `avaliacoes: 'muitas'` na captura viram `null`.

- [ ] **Step 2: Run tests to verify they fail**

Run: `cd crm && node --test tests/avaliacao.test.cjs tests/phone.test.cjs tests/store.test.cjs`
Expected: FAIL (módulo `avaliacao.cjs` inexistente; `tipoDeTelefone` não definida).

- [ ] **Step 3: Implement**

`avaliacao.cjs`: regex sobre o rótulo do Maps (`/(\d+[.,]\d+)\s+estrelas?\s+([\d.]+)\s+avalia/i`), vírgula vira ponto, ponto de milhar sai. `phone.cjs`: `tipoDeTelefone` usa `normalizePhone` e o tamanho do número nacional (11 e terceiro dígito 9 é celular; 10 é fixo). `store.cjs`: `dadosDoLead` lê `avaliacoes` (inteiro ≥ 0) e `nota` (0 a 5), senão `null`; em `juntar`, quando o lead já existe e a captura mais nova traz `avaliacoes` inteiro, `lead.dados.avaliacoes` e `lead.dados.nota` passam a valer os da mais nova (as capturas já vêm da mais antiga para a mais nova); `montar` acrescenta `telefoneTipo` e `whatsappLink` a partir de `lead.telefone`.

- [ ] **Step 4: Run tests to verify they pass**

Run: `cd crm && node --test tests/avaliacao.test.cjs tests/phone.test.cjs tests/store.test.cjs && cd .. && npm --prefix crm test`
Expected: PASS em todos.

- [ ] **Step 5: Commit**

```bash
git add crm/lib/avaliacao.cjs crm/lib/phone.cjs crm/lib/store.cjs crm/tests/avaliacao.test.cjs crm/tests/phone.test.cjs crm/tests/store.test.cjs
git commit -m "feat: avaliações, nota e tipo de telefone no lead"
```

### Task 2: Captura do Maps pelas mais avaliadas

**Files:**
- Modify: `crm/scripts/capture-google-maps.cjs` (`collectResults`, `captureLeads`), `crm/public/index.html` (rótulo do limite), `crm/README.md`
- Test: `crm/tests/avaliacao.test.cjs` (já cobre a ordem) e verificação manual abaixo

**Interfaces:**
- Consumes: `lerAvaliacao`, `ordenarPorAvaliacoes` (Task 1).
- Produces: cada lead gravado na captura do Maps traz `nota` e `avaliacoes` (ou `null`); a captura abre o detalhe só das `limit` primeiras **depois** de ordenar a lista inteira por avaliações.

- [ ] **Step 1: Read each result card's rating in `collectResults`**

Em `collectResults`, no `evaluateAll` dos links, acrescentar a cada entrada `rotulo`: o `aria-label` do primeiro `[role="img"][aria-label*="estrelas"]` dentro de `a.closest('[role="article"]')`, ou `null`. Depois do loop, mapear cada entrada com `{ ...entrada, ...(lerAvaliacao(entrada.rotulo) ?? { nota: null, avaliacoes: null }) }`. A função continua devolvendo `{ entries, stopReason }`.

- [ ] **Step 2: Order before the cut in `captureLeads`**

Trocar `todas.slice(0, limit)` por `ordenarPorAvaliacoes(todas).slice(0, limit)` (mesma regra do limite válido). No detalhe de cada resultado, gravar `nota: entry.nota, avaliacoes: entry.avaliacoes` no lead e, se o painel de detalhe tiver um `[role="img"][aria-label*="estrelas"]` e `entry.avaliacoes` for `null`, preencher por `lerAvaliacao`. Acrescentar `nota` e `avaliacoes` às `columns` do CSV.

- [ ] **Step 3: Update copy**

`index.html`: rótulo do campo `#lim` vira "Quantas (as mais avaliadas)". `README.md`: uma frase em "Captura" dizendo que o Maps lista tudo, ordena por avaliações e abre só as primeiras do limite, e que leads capturados antes desta versão ficam sem avaliações até serem capturados de novo.

- [ ] **Step 4: Run the suite**

Run: `npm --prefix crm test`
Expected: PASS (o teste de UI de captura continua achando `#lim`, `#seg`, `#cid`).

- [ ] **Step 5: Manual verification (owner)**

Não há teste automático contra o Google. Rodar uma captura real com limite 5 pelo CRM e conferir no JSON gravado em `crm/data/capturas/` que os 5 leads trazem `avaliacoes` e `nota` e estão em ordem decrescente. Se os seletores do Google tiverem mudado, os campos saem `null` e a captura não quebra; registrar o resultado no commit.

- [ ] **Step 6: Commit**

```bash
git add crm/scripts/capture-google-maps.cjs crm/public/index.html crm/README.md
git commit -m "feat: captura do Maps ordena por avaliações antes do limite"
```

### Task 3: Conferência do lead (site, Instagram, WhatsApp)

**Files:**
- Create: `crm/lib/conferencia.cjs`, `crm/tests/conferencia.test.cjs`
- Modify: `crm/server.cjs` (rotas, fila em segundo plano, disparo após captura), `crm/tests/server.test.cjs`

**Interfaces:**
- Consumes: `hostPublico` (`lib/instagram.cjs`), `tipoDeTelefone`, `linkDoWhatsapp` (Task 1), `store.update`, `store.listLeads`.
- Produces:
  - `conferirLead(lead, { buscar?: typeof fetch, resolver?, agora?: () => Date }): Promise<Conferencia>` onde
    `Conferencia = { conferidoEm: string, site: { estado: 'sem_site'|'so_rede_social'|'respondeu'|'nao_respondeu'|'bloqueado', url: string|null }, instagram: { estado: 'informado'|'achado_no_site'|'nao_achado', url: string|null }, whatsapp: { tipo: 'celular'|'fixo'|null, link: string|null } }`
  - Registro do lead ganha `conferencia` (objeto acima). `createServer({ ..., conferencia })` aceita `conferencia: (lead) => Promise<Conferencia>` para testes (padrão: `conferirLead`).
  - `POST /api/leads/:id/conferir` → `200 { lead }`; `POST /api/conferir` → `202 { status, feitos, total }` (409 se já rodando); `GET /api/conferir` → `{ status: 'idle'|'running'|'completed'|'failed', feitos, total }`.

- [ ] **Step 1: Write the failing tests**

`conferencia.test.cjs` (com `buscar` falso devolvendo `{ status, headers: { get }, text/ body }` e `resolver` que devolve IP público `93.184.216.34`, exceto onde o teste pede outro): (a) lead sem `site` dá `site.estado === 'sem_site'`; (b) `site` `https://instagram.com/x` ou `https://linktr.ee/x` dá `'so_rede_social'` sem chamar `buscar`; (c) site que responde 200 HTML com `<a href="https://www.instagram.com/barbearia.do.ze/">` dá `'respondeu'`, `instagram.estado === 'achado_no_site'` e `instagram.url === 'https://www.instagram.com/barbearia.do.ze/'`; (d) HTML só com `instagram.com/p/AbC`, `/reel/x`, `/accounts/login`, `/explore`, `/share` dá `'nao_achado'`; (e) lead que já tem `instagram` dá `'informado'` e mantém a url dele; (f) site cujo host resolve para `127.0.0.1`, ou que redireciona (`location`) para `http://127.0.0.1/`, dá `'bloqueado'` e `buscar` nunca recebe o endereço privado; (g) `buscar` que lança ou responde 500 dá `'nao_respondeu'`; (h) corpo de 2 MB lido só até 512 KB (o HTML com o link do Instagram depois dos 512 KB não é achado); (i) `whatsapp` reflete `tipoDeTelefone` e `linkDoWhatsapp` do `telefone` do lead; (j) `conferidoEm` vem de `agora()`.

`server.test.cjs`: (k) `POST /api/leads/:id/conferir` grava `conferencia` no lead, preenche `instagram` quando vazio e achado, e **não** troca um `instagram` já editado (PATCH `dados`) nem o `telefone`; (l) repetir a chamada substitui só `conferencia` e acrescenta uma entrada `tipo: 'conferencia'` no histórico; (m) `POST /api/conferir` com `conferencia` injetada confere só os leads sem `conferencia`, `GET /api/conferir` termina em `completed` com `feitos === total`, e uma segunda chamada enquanto roda dá 409; (n) ao terminar uma captura (`capturarMaps` falso) a conferência dos leads novos dispara sozinha.

- [ ] **Step 2: Run tests to verify they fail**

Run: `cd crm && node --test tests/conferencia.test.cjs tests/server.test.cjs`
Expected: FAIL (`conferencia.cjs` inexistente; rotas 404).

- [ ] **Step 3: Implement `conferencia.cjs`**

`lerPagina(url, { buscar, resolver })`: segue até 5 redirecionamentos, confere `hostPublico` em cada salto (host não público devolve `{ bloqueado: true }`), timeout de 15 s por requisição, lê o corpo em pedaços até 512 KB, só `text/html` ou sem tipo; erro ou status ≥ 400 devolve `{ ok: false }`. Instagram: primeiro `instagram.com/<usuario>` do HTML (aspas simples ou duplas) com usuário `^[A-Za-z0-9._]{1,30}$` que não seja `p`, `reel`, `reels`, `tv`, `stories`, `explore`, `accounts`, `share`, `direct`; devolve `https://www.instagram.com/<usuario>/`. Redes sociais: `instagram.com`, `facebook.com`, `fb.com`, `linktr.ee`, `beacons.ai`, `bio.site`, `tiktok.com`, `wa.me`, `api.whatsapp.com`.

- [ ] **Step 4: Implement server wiring**

Em `server.cjs`: `conferirDoLead(id)` roda `conferirLead` (ou a injetada), grava com `store.update(id, ...)` (`registro.conferencia`, preencher `registro.instagram` só se `!lead.instagram` e achado, entrada de histórico) e devolve o lead. Fila em segundo plano com estado em memória `{ status, feitos, total }`, um lead por vez, erro de um lead não para os outros. Chamar a fila dos leads sem `conferencia` no fim de `capturar` (depois de `store.saveCapture`).

- [ ] **Step 5: Run tests to verify they pass**

Run: `cd crm && node --test tests/conferencia.test.cjs tests/server.test.cjs && cd .. && npm --prefix crm test`
Expected: PASS em todos.

- [ ] **Step 6: Commit**

```bash
git add crm/lib/conferencia.cjs crm/server.cjs crm/tests/conferencia.test.cjs crm/tests/server.test.cjs
git commit -m "feat: conferência de site, Instagram e WhatsApp por lead"
```

### Task 4: Números da tela inicial

**Files:**
- Modify: `crm/server.cjs` (`inicio()`), `crm/tests/server.test.cjs`

**Interfaces:**
- Consumes: leads com `telefoneTipo`, `capturadoEm`, `entradaCents`.
- Produces: `GET /api/inicio` passa a trazer também `comWhatsapp: number`, `entradaCents: number`, `captados: { mes: number, anterior: number }` (mês de calendário em `America/Sao_Paulo`, por `capturadoEm`) e `porSemana: number[]` (8 números, o último é a semana que termina hoje; cada semana são 7 dias).

- [ ] **Step 1: Write the failing test**

Com leads capturados em datas conhecidas (fixar o relógio passando a data nas capturas e comparando com `new Date()` relativo: capturas hoje, há 8 dias, há 40 dias), um lead celular e um fixo, e um lead em `cliente` com `entradaCents: 19700` e `mensalidadeCents: 2990` (via `setStatus` com `precos`): `comWhatsapp === 1`, `entradaCents === 19700`, `receitaCents` continua `2990`, `porSemana.length === 8` e `porSemana.at(-1) >= 1`, `captados.mes + captados.anterior <= total de leads`.

- [ ] **Step 2: Run it to verify it fails**

Run: `cd crm && node --test --test-name-pattern "inicio" tests/server.test.cjs`
Expected: FAIL (`comWhatsapp` indefinido).

- [ ] **Step 3: Implement the four fields in `inicio()`**

Usar `dataSP` de `hoje.cjs` para o mês e os 7 dias; não alterar os campos que já existem.

- [ ] **Step 4: Run tests**

Run: `cd crm && node --test tests/server.test.cjs && cd .. && npm --prefix crm test`
Expected: PASS.

- [ ] **Step 5: Commit**

```bash
git add crm/server.cjs crm/tests/server.test.cjs
git commit -m "feat: números novos na tela inicial"
```

### Task 5: Paleta, barra lateral do GIRO e lista de prospecção

**Files:**
- Modify: `crm/public/app.css` (reescrita das variáveis e dos componentes), `crm/public/index.html` (barra lateral e tela Leads), `crm/public/app.js` (barra lateral, `recarregar` lê `/api/config`), `crm/public/leads.js` (lista, filtros, ordem, abas), `crm/tests/ui.test.cjs`

**Interfaces:**
- Consumes: leads com `nota`, `avaliacoes`, `telefoneTipo`, `whatsappLink`, `site`, `instagram`, `conferencia` (Tasks 1 e 3); `/api/config` (`instagram`).
- Produces (DOM, para Task 6 e para os testes):
  - Barra lateral: `aside` com `.marca`, grupos com rótulo, `button[data-t]`, `#menu-recolher` (alterna a classe `recolhido` em `aside` e grava `localStorage['crm.menu']`), `#menu-status` ("N para fazer hoje"), `#menu-usuario` (o @ da configuração, ou "Configure seu @").
  - Leads: `#modo` com `button[data-m=lista]` (padrão, `aria-pressed="true"`) e `button[data-m=kanban]`; `#fase button[data-f]` com contador em `.n`; `#busca` (texto, filtra por nome e endereço); pílulas `button[data-filtro=whatsapp|site|instagram]` (`aria-pressed`); `#lista table` com `tr[data-id]` e colunas Barbearia, Avaliações, WhatsApp, Site, Instagram, Status, Ação; cabeçalhos `th button[data-ordem=avaliacoes|nome|status]`; clicar na linha abre `abrirFicha`.

- [ ] **Step 1: Write the failing UI tests**

Em `ui.test.cjs`: `irParaLeads(page)` passa a também clicar `#modo button[data-m=kanban]` quando o teste precisar do kanban (novo helper `irParaKanban`; os testes de arrasto, cartões e foto usam ele). Novos testes, com leads `doMaps` acrescidos de `avaliacoes` e `nota` (ex.: A 10, B 300, C sem avaliações, D 50 com `site: 'https://d.com'`):
(a) ao abrir Leads a lista aparece e o kanban fica oculto (`#modo button[data-m=lista]` com `aria-pressed="true"`); (b) as linhas vêm em ordem B, D, A, C e a célula de avaliações de C mostra "—"; (c) clicar em `th button[data-ordem=nome]` ordena por nome e de novo inverte; (d) `#busca` com o nome de B deixa só B; (e) a pílula `data-filtro=site` deixa só D, e `whatsapp` deixa só quem tem celular; (f) clicar na linha de B abre `#ficha` com `#f-nome` igual ao nome de B; (g) a aba Kanban mostra `#kanban .col` e esconde a lista; (h) `#menu-recolher` recolhe a barra (`aside.recolhido`) e o estado volta ao recarregar a página; (i) `#menu-usuario` mostra o @ salvo na configuração (`PUT /api/config` antes); (j) nenhum erro de script nem de CSP em todos os testes (o helper `abrirUi` já falha com eles).

- [ ] **Step 2: Run to verify they fail**

Run: `cd crm && node --test tests/ui.test.cjs`
Expected: FAIL (os novos; os antigos que dependem do kanban também, até trocar o helper).

- [ ] **Step 3: Implement the shell and tokens**

`app.css`: variáveis da paleta em `:root` (`color-scheme: light`), `body` com a barra lateral flutuante (painel `#141416`, cantos 22px, margem 12px, 232px; recolhida 72px só com ícones/inicial), item ativo em pílula `#2A2A2D` com texto `#F5A524`, cartões brancos com cantos 22px, botão `.btn.red` passa a ser o laranja só para destaques e `.btn` principal preto; manter os nomes de classe que os JS usam (`.btn`, `.panel`, `.pill`, `.aviso`, `.seg`, `.col`, `.lead`, `.row`, `.muted`). `index.html`: trocar `<aside>` pela estrutura nova, mantendo os quatro `button[data-t]`. Responsivo: abaixo de 900 px a barra vira faixa no topo como hoje.

- [ ] **Step 4: Implement the list**

`leads.js`: estado `modo = 'lista'`, `ordem = { campo: 'avaliacoes', dir: 'desc' }`, `filtros = { busca, whatsapp, site, instagram }`. A ordem por avaliações usa `ordenarPorAvaliacoes` equivalente no navegador (sem avaliações por último, em qualquer direção). Contadores das abas por fase respeitam a busca e as pílulas. Colunas com texto por `textContent`; WhatsApp mostra "celular" com link `wa.me` (`linkSeguro`) ou "fixo" ou "—"; Site mostra o estado da conferência quando existe (`respondeu`, `só rede social`, `sem site`, `não respondeu`, `bloqueado`) senão "não conferido"; Instagram mostra o `@usuario` ou "—". Círculo com a inicial do nome na primeira coluna. Estado vazio: "Nenhum lead com esses filtros."

- [ ] **Step 5: Run tests**

Run: `cd crm && node --test tests/ui.test.cjs && cd .. && npm --prefix crm test`
Expected: PASS.

- [ ] **Step 6: Commit**

```bash
git add crm/public crm/tests/ui.test.cjs
git commit -m "feat: paleta nova, barra lateral do GIRO e lista de prospecção"
```

### Task 6: Tela inicial no estilo novo

**Files:**
- Modify: `crm/public/index.html` (seção `#inicio`), `crm/public/app.js` (`pintarInicio`), `crm/public/app.css`, `crm/tests/ui.test.cjs`

**Interfaces:**
- Consumes: `/api/inicio` com `comWhatsapp`, `entradaCents`, `captados`, `porSemana` (Task 4), `porStatus`, `hoje`.
- Produces: `#numeros` com quatro `.cartao` (leads captados, com WhatsApp, em venda, receita), o primeiro em preto; `#grafico-semanas` (SVG de linha/área de `porSemana`) e `#rosca` (SVG de rosca por camada do funil, com legenda) como `<svg>` criados por `createElementNS`; `#hoje` continua.

- [ ] **Step 1: Write the failing UI test**

Com três leads (um em `enviar`, um celular, um fixo) e uma captura: `#numeros .cartao` tem 4 elementos; o primeiro tem a classe `preto`; o cartão "Leads captados" mostra o total e, quando `captados.anterior > 0`, um `.delta` com a variação, e quando `anterior === 0` não tem `.delta`; `#grafico-semanas svg` e `#rosca svg` existem e `#rosca` lista as camadas com a contagem de cada; `#hoje li` continua listando as tarefas; sem erro de CSP.

- [ ] **Step 2: Run to verify it fails**

Run: `cd crm && node --test --test-name-pattern "inicio" tests/ui.test.cjs`
Expected: FAIL (`.cartao` inexistente).

- [ ] **Step 3: Implement**

Cartões com número grande e legenda; "em venda" soma `porStatus` de `enviar`, `abordado`, `apresentado`, `preco`, `aceitou`; "receita" mostra `reais(receitaCents)` por mês e, abaixo, "entrada" com `reais(entradaCents)`. Gráfico de área em laranja com 8 pontos e marcas por semana; rosca com o mesmo agrupamento de `CAMADAS` (remover as cores vermelhas, usar laranja, `#FFC857`, preto, cinza claro e cinza escuro). Nenhum `style=""` literal.

- [ ] **Step 4: Run tests**

Run: `cd crm && node --test tests/ui.test.cjs && cd .. && npm --prefix crm test`
Expected: PASS.

- [ ] **Step 5: Commit**

```bash
git add crm/public crm/tests/ui.test.cjs
git commit -m "feat: tela inicial com cartões, gráfico e rosca"
```

### Task 7: Conferência na ficha, restilo das demais telas e fechamento

**Files:**
- Modify: `crm/public/ficha.js` (bloco Conferência), `crm/public/leads.js` (botão "Conferir todos" e andamento), `crm/public/app.css` (captura, configurações e ficha na paleta nova), `crm/README.md`, `crm/tests/ui.test.cjs`

**Interfaces:**
- Consumes: `lead.conferencia`, `POST /api/leads/:id/conferir`, `POST /api/conferir`, `GET /api/conferir` (Task 3).
- Produces: na ficha, `.conferencia` com linhas `[data-c=instagram]`, `[data-c=whatsapp]`, `[data-c=site]` (resultado em texto e data) e o botão "Conferir agora"; na lista, o botão `#conferir-todos` com texto de andamento ("Conferindo 3 de 30").

- [ ] **Step 1: Write the failing UI tests**

(a) lead sem `conferencia`: a ficha mostra `.conferencia` com "Ainda não conferido" e o botão "Conferir agora"; clicar chama o servidor (conferência injetada em `abrirUi({ servidor: { conferencia } })`) e as três linhas passam a mostrar o resultado, com o link do Instagram achado só se `http(s)`; (b) um `instagram` com `javascript:` vindo da conferência não vira link; (c) `#conferir-todos` na lista dispara `POST /api/conferir` e mostra o andamento até "Conferência concluída"; (d) captura (`#cap-iniciar`), configurações (`#cfg-*`) e ficha continuam funcionando com a paleta nova (os testes existentes dessas telas passam sem mudança).

- [ ] **Step 2: Run to verify they fail**

Run: `cd crm && node --test tests/ui.test.cjs`
Expected: FAIL (os testes novos).

- [ ] **Step 3: Implement**

`ficha.js`: `blocoConferencia(lead)` entre `blocoDados` e `blocoAnalise`; textos: site (`Respondeu`, `Só rede social`, `Sem site`, `Não respondeu`, `Bloqueado por segurança`), Instagram (`Informado`, `Achado no site`, `Não achado`), WhatsApp (`Celular`, `Fixo`, `Sem número`), todos com a data de `conferidoEm`. Restilo: `.fonte`, `.form`, tabelas, `dialog#ficha` e `#motivo` na paleta nova (fundo claro, borda laranja na ficha). `README.md`: seção "Lista de prospecção" explicando a ordem, a conferência e o que ela não confirma (WhatsApp real).

- [ ] **Step 3b: Run the whole suite**

Run: `npm --prefix crm test && npm test`
Expected: tudo PASS (crm e raiz).

- [ ] **Step 4: Screenshot check**

Escrever um script descartável fora do repositório (na pasta temporária) que sobe `createServer` com pasta de dados temporária e 12 leads de exemplo (com `avaliacoes`, `nota`, `site`, uns celulares, uns fixos, um `conferencia`), abre o Chromium do Playwright em 1280x800 e salva uma imagem de Início, Leads (lista), Leads (kanban), Captura, Configurações e de uma ficha aberta. Olhar as seis imagens contra as duas referências do dono (cartões arredondados, barra preta, laranja) e corrigir CSS o que destoar. Registrar no commit o que foi olhado.

- [ ] **Step 5: Commit**

```bash
git add crm/public crm/README.md crm/tests/ui.test.cjs
git commit -m "feat: conferência na ficha e restilo das demais telas"
```
