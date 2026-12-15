# Teste: criar um biolink em segundo plano (barbearia mkbarbearia82)

Resultado: **funcionou na terceira execução**, depois de dois ajustes no que a entrega 2 deve preparar. As duas primeiras terminaram sozinhas, sem erro, mas pararam antes de escrever a página.

## Execuções

| | Turnos | Duração | Custo | Negações de permissão | Página criada |
|---|---|---|---|---|---|
| 1 | 15 | 44 s | US$ 0,35 | 2 (`ffmpeg`, `mkdir`/`cp`) | não |
| 2 | 40 | 68 s | US$ 0,52 | 2 (`cat` encadeado, `mkdir`/`cp` com renomeação) | não |
| 3 | 31 | 109 s | US$ 0,39 | 2 (`for` encadeado, `sed` para tirar o BOM do `previa.json`) | sim, mas o build falhou por BOM |

O comando é o do plano, com `Bash(mkdir -p public/mkbarbearia82)` e `Bash(cp _work/mkbarbearia82/* public/mkbarbearia82/)` acrescentados na segunda execução.

## Causa

O modo `dontAsk` casa o comando pelo texto exato. O Claude encadeou `mkdir && cp a hero.jpg && cp b corte-1.jpg`, com nomes novos, e a regra não cobriu. Ele parou em vez de contornar, o que é o comportamento certo. Write e Edit só gravam texto, então ele não consegue copiar imagem sem o Bash.

## Terceira execução

Imagens já copiadas pelo CRM (`perfil.jpg` e três fotos de corte), pedido para rodar build e captura sem encadear. O Claude escreveu `app/mkbarbearia82/page.tsx` com `PreviaShell`, `previa.json` e `metadadosPrevia`, botões de contato travados, só dados do Maps e da bio, e parou no build: o `previa.json` tinha BOM (gravado pelo `Set-Content -Encoding utf8` do PowerShell 5.1). Tirei o BOM, `npx next build` passou e a captura saiu (`_work/mkbarbearia82/shot.png`): hero com foto, nome, lema, nota do Maps, cidade, botões travados. Sem serviço, preço, telefone ou horário inventados. Não gravou `resultado.json` porque o build não tinha sido conferido; os pontos que ele listou: não achado = serviços, preços, telefone confirmado, horário, número de avaliações; suposto = textos dos botões. Vídeo e assinatura: não testados.

## Decisão para a entrega 2

Quem copia as imagens para `public/<slug>/` deve ser o CRM, antes de chamar o Claude. O CRM também grava `previa.json` sem BOM (`fs.writeFile` em UTF-8) e o pedido manda rodar cada comando separado, sem `&&`, `for` ou `cd`. O Claude só escreve `page.tsx`, roda `npx next build` e `node crm/scripts/shot.cjs <slug>`. Não liberar `cp` com curinga.

## O que a leitura do Instagram conseguiu

Depois de o dono entrar na conta, 24 publicações, 46 imagens e 4 vídeos, mais a foto de perfil e a bio. O endereço `web_profile_info` respondeu 404; o perfil veio por outro caminho (feed pelo nome e `users/info`), então esse caminho precisa de reserva. Detalhes em `_work/spike/instagram.cjs` (fora do git).

## O que o Claude entendeu dos dados

- Maps: nome, endereço (Av. JK, 2689, o confirmado pelo dono), telefone, nota 5,0, categoria. A bio do Instagram traz outro endereço e outro telefone.
- Não achado: serviços, preços, site, métricas, depoimentos.
- Planejou hero com `perfil.jpg`, galeria com três fotos de corte, sem vídeo (todos acima de 2,5 MB), botões de contato travados.
- Assinatura e vídeo: não testados, a página não chegou a ser escrita.

## Em aberto

- Telefone certo (Maps ou bio): não confirmado.
- Vídeo, assinatura e `resultado.json`: não exercitados; refazer uma execução com vídeo antes de fechar a entrega 2.
- Quanto custa e quanto leva: cerca de US$ 0,4 e 2 minutos por tentativa.
