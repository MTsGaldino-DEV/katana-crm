# CRM de biolink, entrega 2 (criação, publicação e envio): plano de implementação

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Aprovar uma barbearia, colar os links, clicar em um botão e receber um biolink para revisar, publicar e enviar.

**Architecture:** Um script fixo, sem IA, junta o material (Instagram, links e anexos) em `_work/<slug>/`. O Claude Code roda em segundo plano, sem rede, e só grava nas pastas da barbearia. O CRM confere o resultado antes de mostrar e publica só o que foi aprovado. Criação e publicação passam pela mesma fila, uma por vez.

**Tech Stack:** o da entrega 1, mais `claude -p` e Wrangler (Cloudflare Pages).

**Spec:** [2026-12-14-crm-prospeccao-biolink-design.md](../specs/2026-12-14-crm-prospeccao-biolink-design.md). Depende da [entrega 1](2026-12-14-entrega-1-captura-e-funil.md) e do relatório `docs/superpowers/specs/2026-12-14-spike-biolink.md`.

**Antes de começar:** ler o relatório do teste. O comando validado lá vale mais que o deste plano; se o teste mostrou outra forma de ler o perfil, a tarefa 2 segue o relatório.

## Global Constraints

Valem todas as da entrega 1. Além delas:

- O Claude em segundo plano não recebe rede, MCP, navegador logado nem a pasta da sessão do Instagram. Conteúdo de terceiros é dado, nunca instrução.
- Sessão do Instagram em `%LOCALAPPDATA%\prospec-crm\instagram`, fora do projeto. O sistema não vê nem guarda senha.
- Nada é inventado: serviço, preço ou número sem fonte fica fora e aparece na revisão.
- Toda prévia: expira em 7 dias, botões de contato travados, botão "Curti, quanto me custaria?", `noindex`.
- O envio de mensagem é sempre manual.

## Review Focus

- Texto na bio ou na página de terceiro mandando a IA fazer outra coisa: nada muda fora das pastas da barbearia; se mudar, a criação é reprovada (tarefa 4).
- CRM fechado no meio de uma criação: ela aparece como interrompida, dá para tentar de novo e a pasta pela metade não quebra a próxima publicação (tarefa 3).
- Publicar uma barbearia não publica outras ainda não revisadas (tarefa 1).
- `@` com ponto, `_` no começo ou colado como endereço com `?igsh=`: vira um endereço de prévia válido (tarefa 1).
- Sessão do Instagram vencida, perfil privado ou inexistente: a criação para e pede os arquivos (tarefa 2).

Risco que os testes não fecham: `next build` executa o código que a IA escreveu. A conferência da tarefa 1 recusa imports de Node, `fetch` e `process` antes de cada publicação, mas a compilação feita durante a criação não passa por ela.

## Arquivos

```text
crm/lib/site.cjs        pastas das prévias, conferência, compilação e publicação
crm/lib/instagram.cjs   sessão e leitura do perfil
crm/lib/material.cjs    junta o que o Claude vai receber
crm/lib/queue.cjs       fila única
crm/lib/creator.cjs     executa o Claude e confere
crm/public/criacao.js   questionário, andamento, revisão e envio
```

---

### Task 1: Pastas das prévias, conferência e publicação

**Files:** Create: `crm/lib/site.cjs`, `crm/tests/site.test.cjs`

**Interfaces — Produces:**

```js
slugDe(instagram, nome): string       // minúsculas, sem acento, só [a-z0-9-]; nunca 'exemplo' nem vazio
criarPasta(raiz, slug, { nome, criada, cor })   // app/<slug>/previa.json e app/<slug>/card.png/route.tsx
renovar(raiz, slug, criada)
conferirFonte(raiz, slug): string[]   // problemas em app/<slug>: process. require( node: child_process fetch( 'use server' wa.me api.whatsapp.com tel: ; falta de PreviaShell ou previa.json
conferirSaida(raiz, slug): string[]   // out/<slug>.html sem 'Prévia feita para', 'noindex' ou 'id="travado"', ou com 'wa.me/' ou 'api.whatsapp.com'
arquivar(raiz, slug, motivo)          // move app/<slug> e public/<slug> para _work/<slug>/<motivo>-<data>/
podar(raiz, slugsPermitidos)          // prévia = pasta em app/ (menos [slug]) ou out/<x>/card.png; apaga de out/ o .html, o .txt e a pasta das que não estão na lista
compilar(raiz, env)                   // npx next build
publicar(raiz, projeto)               // npx wrangler@4 pages deploy out --project-name <projeto> --branch main
```

- [ ] **Step 1: Testes que falham**

```js
test('slug a partir de arroba, endereço e nome', ...)
// 'https://www.instagram.com/_MK.Barbearia82/?igsh=x' => 'mk-barbearia82'; sem arroba, 'Barbearia São João' => 'barbearia-sao-joao'; 'exemplo' => 'exemplo-barbearia'
test('publicar uma não leva as outras', ...)          // app e out falsos com a, b (sem card.png), exemplo, _next; podar(raiz, ['a']) deixa a e _next
test('fonte com link de WhatsApp ou import do Node é reprovada', ...)
test('saída sem aviso de prévia é reprovada', ...)
test('arquivar tira a prévia do caminho da compilação', ...)
```

- [ ] **Step 2:** Ver falhar. **Step 3:** Implementar. **Step 4:** `npm --prefix crm test` passa.
- [ ] **Step 5:** `git commit -m "feat: pastas, conferência e publicação das prévias"`

### Task 2: Instagram e material

**Files:** Create: `crm/lib/instagram.cjs`, `crm/lib/material.cjs`, `crm/tests/material.test.cjs`, `crm/tests/fixtures/perfil.json` (recorte anonimizado do JSON obtido no teste)

**Interfaces — Produces:**
- `handleDe(texto): string | null`
- `lerPerfil(json): { nome, bio, foto, publicacoes: [{ imagem, video, legenda }] }` — erro com mensagem clara para perfil privado, inexistente ou resposta de login.
- `createInstagram({ dir }) => ({ conectar(), estado(), baixar(handle, destino) })`. `conectar` abre janela visível na página do Instagram e fecha quando o login é detectado. `baixar` só baixa de `*.instagram.com`, `*.cdninstagram.com` e `*.fbcdn.net`, com limite de 200 MB por arquivo.
- `urlPublica(url): Promise<boolean>` — só `http`/`https` e endereço que não seja local nem de rede interna (inclui o destino de redirecionamentos).
- `juntar({ lead, respostas, destino, instagram }): Promise<{ avisos: string[] }>` grava `briefing.json`, o perfil e a mídia, o texto e a captura de tela de cada link (Chromium limpo) e uma folha de contato por vídeo (`ffmpeg`). Se a leitura do perfil falhar e não houver foto anexada, lança erro pedindo os arquivos; link que falha vira aviso.

- [ ] **Step 1: Testes que falham**

```js
test('lê nome, bio, foto e publicações', ...)          // com o fixture
test('perfil privado ou tela de login param a criação', ...) // rejects /anexe os arquivos/i
test('link local ou interno é recusado', ...)          // 127.0.0.1, localhost, 192.168.0.1, file:// => false
test('sem perfil mas com anexos, segue com aviso', ...)
```

- [ ] **Step 2:** Ver falhar. **Step 3:** Implementar. **Step 4:** Passam; com a sessão real, `baixar('mkbarbearia82', ...)` traz foto e publicações.
- [ ] **Step 5:** `git commit -m "feat: leitura do perfil e material da barbearia"`

### Task 3: Fila única

**Files:** Create: `crm/lib/queue.cjs`, `crm/tests/queue.test.cjs`

**Interfaces — Produces:** `createQueue(dataDir, { criar, ajustar, publicar }) => ({ enfileirar(tipo, leadId, dados), situacao(leadId), tentarDeNovo(leadId), retomar() })`. Cada executor é `async (leadId, dados, progresso(texto)) => void`. Item: `{ tipo, leadId, dados, estado: 'fila'|'rodando'|'falhou'|'pronto', progresso, erro, iniciadoEm }`, em `dataDir/fila.json`. `retomar()` marca como `falhou` ("Interrompida: o CRM foi fechado.") o que estava `rodando`.

- [ ] **Step 1: Testes que falham**

```js
test('roda um por vez, na ordem', ...)
test('o mesmo lead não entra duas vezes', ...)        // rejects 409
test('falha guarda a mensagem e permite tentar de novo', ...)
test('depois de reiniciar, o que rodava fica como interrompido', ...)
```

- [ ] **Step 2:** Ver falhar. **Step 3:** Implementar. **Step 4:** Passam.
- [ ] **Step 5:** `git commit -m "feat: fila de criação e publicação"`

### Task 4: Criação com o Claude

**Files:** Create: `crm/lib/creator.cjs`, `crm/tests/creator.test.cjs`

**Interfaces:**
- Consumes: `site.cjs`, `material.cjs`, `store.update`, `store.setStatus(..., { sistema: true })`.
- Produces: `argumentos(slug, pedido): string[]` (os do relatório do teste; base na tarefa 3 da entrega 1) e `createCreator({ raiz, store, instagram, executar }) => ({ criar, ajustar })`, cada um `(leadId, dados, progresso)`, como a fila espera. `executar(args, raiz, aoEvento)` roda o `claude` sem shell, com tempo máximo de 45 minutos, e lê o `stream-json`.

Sequência de `criar`: `juntar` → `criarPasta` → foto do `git status --porcelain` → `executar` → reprovar se algo novo mudou fora de `app/<slug>/` e `public/<slug>/` → `conferirFonte` → `compilar` → `conferirSaida` → gravar no lead `slug`, `naoAchado`, `suposto`, `custoUsd`, `duracaoMs` → status `revisar`. Qualquer reprovação: `arquivar(slug, 'falhou')` e erro com o motivo; o lead fica em `criando`. `ajustar` usa o mesmo caminho, sem refazer o material, com o texto do dono no pedido; se reprovar, restaura a versão anterior.

- [ ] **Step 1: Testes que falham**, com `executar` falso que escreve arquivos num repositório temporário:

```js
test('argumentos não liberam rede, MCP, leitura solta nem comandos abertos', ...)
// inclui --strict-mcp-config e --permission-mode dontAsk; --tools sem WebFetch/WebSearch/Agent; nenhum allowedTools igual a 'Read', 'Bash' ou 'Bash(python *)'; todo Edit( contém o slug
test('arquivo alterado fora das pastas reprova e arquiva', ...)
test('criação boa vai para revisar com o que não foi achado', ...)
test('ajuste reprovado mantém a página anterior', ...)
```

- [ ] **Step 2:** Ver falhar. **Step 3:** Implementar. **Step 4:** `npm --prefix crm test` passa.
- [ ] **Step 5:** `git commit -m "feat: criação do biolink em segundo plano"`

### Task 5: Questionário, andamento e revisão

**Files:** Create: `crm/public/criacao.js`. Modify: `crm/server.cjs`, `crm/public/{index.html,app.css,config.js}`, `crm/tests/server.test.cjs`, `crm/tests/ui.test.cjs`

**Interfaces — Produces:**

```text
PUT  /api/leads/:id/anexos/:nome   corpo = arquivo; jpg jpeg png webp mp4 mov; até 200 MB; nome sem pasta
POST /api/leads/:id/criar          { nome, endereco, telefone, linkMaps, instagram, links: [] } => 202, status criando
GET  /api/leads/:id/criacao        { estado, progresso, erro, naoAchado, suposto, previaUrl }
POST /api/leads/:id/tentar         POST /api/leads/:id/ajustar { texto }
POST /api/leads/:id/descartar-pagina   arquiva e volta para 'criar'
GET  /api/integracoes              POST /api/integracoes/instagram/conectar
```

O servidor sobe também `createStaticServer(out/)` em `127.0.0.1:3201` e chama `retomar()` ao iniciar. A revisão mostra `http://127.0.0.1:3201/<slug>` num quadro de 390x844. Telas como no protótipo: questionário com dados preenchidos para conferir, botão "Acrescentar link" e anexos; andamento com "Tentar de novo" e "Voltar ao questionário"; revisão com o que não foi achado ou foi suposto, Publicar, Pedir ajuste e Descartar; aba Integrações com o estado real do Instagram. `status: 'revisar'` passa a exigir a página e `enviar` a exigir `publicUrl`.

- [ ] **Step 1: Testes que falham**

```js
test('anexo com pasta no nome ou extensão estranha é recusado', ...)  // 400
test('criar põe o lead em Criando e na fila', ...)
test('arrastar para Enviar prospecção sem página publicada é recusado', ...) // 400
test('questionário envia os links acrescentados', ...)                // UI
```

- [ ] **Step 2:** Ver falhar. **Step 3:** Implementar. **Step 4:** Passam.
- [ ] **Step 5:** `git commit -m "feat: questionário, andamento e revisão"`

### Task 6: Publicação

**Files:** Modify: `crm/server.cjs`, `crm/public/criacao.js`, `crm/tests/server.test.cjs`, `crm/README.md`

**Interfaces:** `POST /api/leads/:id/publicar` enfileira o executor `publicar`: `renovar(hoje)` → `conferirFonte` de todas as publicadas → `compilar` com `NEXT_PUBLIC_SITE_URL` e `NEXT_PUBLIC_MEU_INSTAGRAM` da configuração → `conferirSaida` → `podar(publicadas + esta)` → `publicar` → gravar `publicUrl` e `previaCriada`; de `revisar` passa para `enviar`, nos outros status não muda. Publicadas = leads com `publicUrl` fora de `cancelado`, `descartada` e `perdido`. `POST /api/republicar` faz o mesmo caminho sem acrescentar lead nenhum, para tirar do ar quem saiu da lista. Recusa sem `@`, `projetoPages` ou `enderecoPublicado`.

- [ ] **Step 1: Confirmar a hospedagem com o dono.** Ler os termos atuais da Cloudflare para o plano gratuito (a página de planos fala em uso pessoal ou de passatempo, e não foi achada regra que libere nem proíba uso comercial). Só seguir com o aceite dele. Depois, ele roda `npx wrangler@4 login` e `npx wrangler@4 pages project create`.
- [ ] **Step 2: Testes que falham**, com `publicar` falso:

```js
test('publicação grava o endereço e passa para Enviar prospecção', ...)
test('falha no envio deixa o lead em Revisar sem endereço', ...)
test('sem arroba do dono não publica', ...)
```

- [ ] **Step 3:** Implementar. **Step 4:** Passam. Publicar uma prévia real, abrir no celular dentro do Instagram e conferir o botão de interesse e o cartão do link.
- [ ] **Step 5:** `git commit -m "feat: publicação das prévias"`

### Task 7: Envio e acompanhamento

**Files:** Modify: `crm/server.cjs`, `crm/public/criacao.js`, `crm/tests/server.test.cjs`, `crm/tests/ui.test.cjs`

**Interfaces:** `GET /api/leads/:id/mensagem` => `{ tipo, texto, whatsapp, instagram, precisaRenovar }` e `POST /api/leads/:id/enviei { tipo, canal: 'instagram'|'whatsapp' }`, que registra canal, data e texto no histórico.

| Status | Mensagem | Depois de "Enviei" |
|---|---|---|
| `enviar` | abertura | `abordado` |
| `abordado` | apresentação (com o link) | `apresentado` |
| `apresentado` | follow-up do dia devido | marca o dia em `followups` |
| `preco` | antes do preço e preço | continua em `preco` |
| `aceitou` | fechamento | continua em `aceitou` |

`whatsapp` = `https://wa.me/55<telefone>?text=...` (nulo sem telefone válido); `instagram` = `https://ig.me/m/<handle>`, com a mensagem copiada ao clicar. `precisaRenovar` é verdadeiro na apresentação quando `previaCriada` não é hoje: a ficha mostra "Renovar e publicar" antes de liberar o texto. `Pediu preço`, `Aceitou`, `Cliente`, `Perdido` e `Cancelado` são marcados pelo dono; ao marcar `Cancelado`, a ficha oferece republicar sem a página (`POST /api/republicar`). A ficha mostra a próxima ação, a mesma de `tarefasDeHoje`.

- [ ] **Step 1: Testes que falham**

```js
test('Enviei registra canal e data e muda o status', ...)
test('apresentação com prévia antiga pede renovação antes', ...)
test('botão do Instagram copia a mensagem', ...)   // UI, permissão de área de transferência
```

- [ ] **Step 2:** Ver falhar. **Step 3:** Implementar. **Step 4:** `npm --prefix crm test; npm test; npm run build` passam.
- [ ] **Step 5:** `git commit -m "feat: envio e acompanhamento"`
- [ ] **Step 6:** Entregar ao dono: conectar o Instagram, criar uma barbearia de ponta a ponta e dizer quanto demorou e consumiu.
