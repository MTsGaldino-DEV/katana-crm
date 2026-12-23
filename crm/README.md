Katana, o CRM de biolink: capta barbearias, acompanha cada uma até virar cliente e guarda os leads num banco Supabase, o mesmo em todos os seus computadores. Escuta só em `127.0.0.1`.

## Preparar o banco (uma vez)

Ordem: **dependências → migrations → importar → iniciar**.

0. **Dependências.** Depois de puxar o repositório (`git pull`), rode `npm install` dentro de `crm` em cada computador: o banco usa o pacote `@supabase/supabase-js`, que não vem pelo git.
1. **Variáveis.** Copie `crm\.env.example` para `crm\.env` (recomendado: o Next não lê esse arquivo; o `.env` da raiz do repositório também funciona) e preencha `NEXT_PUBLIC_SUPABASE_URL` e `SUPABASE_SECRET_KEY` com os valores do painel do Supabase (Project Settings → API Keys). O `.env` nunca vai para o git: copie-o à mão para cada computador. A chave secreta fica só no servidor local e nunca é enviada ao navegador; a chave publicável não é usada pelo CRM. `SUPABASE_URL` e `SUPABASE_SERVICE_ROLE_KEY` também valem como nomes alternativos.
   - **Um arquivo só.** Se existirem os dois (`.env` da raiz e `crm\.env`), cada variável vale do primeiro que a tiver: **a raiz vence**. Uma variável já definida no ambiente (por exemplo, `set PORT=3300`) vence os dois arquivos.
   - **A chave não sai do servidor.** As variáveis do Supabase são lidas para um objeto do servidor e ficam **vazias** no ambiente do processo: o Claude da criação, o `next build`, o `shot.cjs` e o `hero_video.py` não herdam a chave. Vazias, e não apagadas, de propósito: o `next build` roda na raiz e carrega o `.env` de lá sozinho, mas só preenche variável que não existe; por isso `crm\.env` é o lugar preferido (o Next nem o lê). As outras variáveis do `.env` (`CLAUDE_BIN`, `LEAD_SCRAPER_DIR`...) continuam valendo como antes. O Claude da criação também não pode ler nenhum `.env` (nem o da raiz, nem o de `crm\`).
2. **Migrations.** No SQL Editor do Supabase, rode à mão, nesta ordem e uma vez cada (podem ser repetidas sem erro): `supabase\migrations\0001_crm.sql` (tabelas e segurança por linha) e `supabase\migrations\0002_privilegios.sql` (permissão da chave secreta nas tabelas; sem ela toda consulta falha com `permission denied`, código 42501).
3. **Importar** o `crm\data\` deste computador (veja abaixo).
4. **Iniciar** o CRM.

## Importar o crm\data\ para o Supabase

Dentro de `crm`:

```powershell
node scripts/importar-supabase.cjs --dry-run
node scripts/importar-supabase.cjs
```

Opções: `--dry-run` simula tudo e não grava nada; `--dir <pasta>` aponta para outra pasta de dados (padrão: `crm\data`). Qualquer outra opção dá erro. Rode primeiro com `--dry-run` e confira as contagens que ele imprime:

- capturas a importar (e quantas já estão no banco, puladas);
- leads no banco ao final;
- registros de status a gravar (e quantos foram mantidos do banco);
- registros sem lead (órfãos), com o id de cada um: não são importados;
- registros repetidos no mesmo lead (não aplicados), com o registro que valeu;
- leads cujo id mudou (`de -> para`): renomeie a pasta `crm\data\anexos\<id antigo>` para o id novo e confira a fila;
- se a configuração (`config.json`) seria gravada, e avisos de arquivos de captura que não puderam ser lidos.

É seguro rodar de novo: capturas que já estão no banco são puladas, registros iguais não são regravados e a configuração só entra se o banco ainda não tiver uma. Se um lead já tem no banco uma versão mais nova (a última entrada do `historico` é mais recente que a do arquivo), o banco vence e o registro é contado como "mantido do banco". Se um arquivo de status ou de configuração estiver ilegível ou inválido, o script para antes de gravar qualquer coisa.

**Rode em cada computador que tem um `crm\data\` próprio:** a pasta não vai pelo git, então cada PC sobe o que tem.

**Segundo computador (o banco já tem leads).** Para cada lead que os dois PCs têm, o importador compara a última entrada do `historico` do banco com a do arquivo: se a do banco for mais nova, o banco fica; se a do arquivo for mais nova **ou igual**, o registro do arquivo é gravado por cima. `Excluir` um lead não cria entrada no histórico, então uma exclusão feita no banco não conta como "mais nova". Por isso: **rode a importação deste PC antes de começar a usar o CRM no banco**, e sempre com `--dry-run` primeiro.

## Onde ficam os dados

No Supabase: leads, status, histórico, capturas e configuração (preços, contas e mensagens). Depois da importação, `crm\data\` vira só um backup: o CRM não lê mais `capturas\.crm\stages.json` nem `config.json` como fonte. A pasta não vai para o git; guarde-a até conferir o banco.

Os leads de fontes diferentes se juntam pelo telefone: cada lead guarda **um só** telefone para isso (`telefoneChave`, o primeiro que chegou). Um telefone diferente que uma captura posterior trouxer não entra nessa junção.

Continuam locais, neste computador: `fila.json` (o que ele está rodando), `anexos\`, `maps-bruto\` e as sessões do WhatsApp e do Instagram (`%LOCALAPPDATA%\prospec-crm`).

## Como iniciar

Confira o `.env` e as migrations (acima), dê dois cliques em `crm\iniciar.cmd` e abra http://127.0.0.1:3200. A janela precisa ficar aberta enquanto você usa o Katana. Precisa de internet para falar com o Supabase. Para usar outra porta, defina `PORT` antes de iniciar (por exemplo, `set PORT=3300` no prompt e depois `node server.cjs` dentro de `crm`).

## Captura pelo Google Maps

O Maps lista tudo que achar (até 120 rolagens), o Katana ordena por avaliações e abre só as primeiras do limite. Leads capturados antes desta versão ficam sem avaliações até serem capturados de novo.

## Lista de prospecção

**Leads** abre numa lista: ordenada pelas avaliações no Google (das mais para as menos avaliadas, sem avaliação por último), com busca, abas por etapa e filtros de WhatsApp, site e Instagram. Clicar no cabeçalho reordena; clicar na linha abre a ficha. O Kanban fica como segunda visão.

A **conferência** abre o site de cada lead e registra: se o site respondeu, se é só rede social, e se tem link para o Instagram (que preenche o campo quando estava vazio). Ela roda sozinha depois de cada captura; **Conferir todos** refaz os que ainda não têm conferência e **Conferir agora**, na ficha, refaz um lead. O que ela **não** confirma é o WhatsApp: o número só é classificado como celular ou fixo, e só celular ganha link `wa.me`. Se o número tem WhatsApp de fato, só abrindo a conversa.

## Publicar as prévias (Cloudflare Pages)

Uma vez só, com a conta da Cloudflare (confira antes os termos do plano gratuito para uso comercial):

```powershell
npx wrangler@4 login
npx wrangler@4 pages project create NOME-DO-PROJETO --production-branch main --force
```

O `--force` é necessário porque o `wrangler` atual manda o comando para o Workers. Se o nome já existir na Cloudflare, ela acrescenta um sufixo (por exemplo `biopage-adr.pages.dev`): use o endereço que o comando mostrar.

Depois, em **Configurações**, preencha seu @ do Instagram, o nome do projeto e o endereço publicado (`https://NOME-DO-PROJETO.pages.dev`). O botão **Publicar** da revisão compila o site, envia só as prévias em andamento e passa o lead para Enviar prospecção. `POST /api/republicar` refaz o site sem acrescentar ninguém, para tirar do ar quem saiu da lista. O login da Cloudflare fica com o `wrangler`; o Katana nunca vê a senha.

## WhatsApp conectado

Em **Configurações → Integrações**, **Conectar** mostra um QR Code; leia em *Aparelhos conectados* no celular. A conexão usa o Baileys (não oficial) e a sessão fica em `%LOCALAPPDATA%\prospec-crm\whatsapp`, fora do projeto. O servidor precisa estar rodando para receber respostas; ao iniciar, ele reconecta sozinho.

- **Enviar:** na ficha, **Enviar pelo WhatsApp conectado** manda a mensagem da vez e anota como o "Enviei". Antes confere se o número tem WhatsApp, espera 30 s entre envios e para em 40 mensagens por 24 horas. Os botões manuais continuam.
- **Receber:** a resposta do lead entra no histórico, marca o lead como **Respondeu** e vira a tarefa "Responder no WhatsApp" no Início; quem respondeu não recebe follow-up. Responder pelo celular ou por **Enviar** tira a marca. O Katana **não muda a etapa** sozinho: só o dono sabe se foi "quero o preço" ou "não quero".
- **Risco:** mandar para quem não te conhece por conexão não oficial pode banir o número. Use um chip só do trabalho.


## Testes

```powershell
npm --prefix crm test
& "C:/APPWEB/Lead Scraper/.venv/Scripts/python.exe" -m pytest crm/tests/test_bridge.py -p no:cacheprovider
```

O segundo roda a ponte do Lead Scraper, com o Python do ambiente dele.

## Requisitos

- Node 24.
- Playwright instalado em `crm\`: dentro da pasta, `npm install` e `npx playwright install chromium`. Serve à captura pelo Google Maps e aos testes das telas.
- Lead Scraper em `C:\APPWEB\Lead Scraper`, com a pasta `.venv`. Outro caminho: variável `LEAD_SCRAPER_DIR`.
