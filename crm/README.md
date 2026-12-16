Órion, o CRM de biolink: capta barbearias, acompanha cada uma até virar cliente e guarda tudo no seu computador. Escuta só em `127.0.0.1`.

## Como iniciar

Dê dois cliques em `crm\iniciar.cmd` e abra http://127.0.0.1:3200. A janela precisa ficar aberta enquanto você usa o Órion. Para usar outra porta, defina `PORT` antes de iniciar (por exemplo, `set PORT=3300` no prompt e depois `node server.cjs` dentro de `crm`).

## Onde ficam os dados

Em `crm\data\`: capturas, status dos leads e `config.json` (preços, contas e mensagens). A pasta não vai para o git; faça backup dela.

## Captura pelo Google Maps

O Maps lista tudo que achar (até 120 rolagens), o Órion ordena por avaliações e abre só as primeiras do limite. Leads capturados antes desta versão ficam sem avaliações até serem capturados de novo.

## Publicar as prévias (Cloudflare Pages)

Uma vez só, com a conta da Cloudflare (confira antes os termos do plano gratuito para uso comercial):

```powershell
npx wrangler@4 login
npx wrangler@4 pages project create NOME-DO-PROJETO --production-branch main
```

Depois, em **Configurações**, preencha seu @ do Instagram, o nome do projeto e o endereço publicado (`https://NOME-DO-PROJETO.pages.dev`). O botão **Publicar** da revisão compila o site, envia só as prévias em andamento e passa o lead para Enviar prospecção. `POST /api/republicar` refaz o site sem acrescentar ninguém, para tirar do ar quem saiu da lista. O login da Cloudflare fica com o `wrangler`; o Órion nunca vê a senha.

## Fonte do título

Coloque a `Mokoto.ttf` em `docs\design\fonts\Mokoto.ttf`. Sem ela, o título usa a Michroma.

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
