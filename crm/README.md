Katana, o CRM de biolink: capta barbearias, acompanha cada uma até virar cliente e guarda tudo no seu computador. Escuta só em `127.0.0.1`.

## Como iniciar

Dê dois cliques em `crm\iniciar.cmd` e abra http://127.0.0.1:3200. A janela precisa ficar aberta enquanto você usa o Katana. Para usar outra porta, defina `PORT` antes de iniciar (por exemplo, `set PORT=3300` no prompt e depois `node server.cjs` dentro de `crm`).

## Onde ficam os dados

Em `crm\data\`: capturas, status dos leads e `config.json` (preços, contas e mensagens). A pasta não vai para o git; faça backup dela.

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
