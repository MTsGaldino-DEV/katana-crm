# Prévias de link da bio para barbearias

Uma página por barbearia, para mandar no direct antes de vender. Fora do Google, com prazo de 7 dias e botões de contato travados.

## Antes do primeiro envio

1. Em `lib/previas.ts`, troque `SEU_ARROBA` pelo seu @ do Instagram.
2. Publique e defina a variável `NEXT_PUBLIC_SITE_URL` com o endereço publicado (sem ela, o cartão do link não aparece no direct).

## Prévia nova

1. Copie o item `exemplo` em `lib/previas.ts` e troque nome, cidade, data, cor, @ e serviços.
2. Foto (opcional): salve em `public/fotos/` e preencha `foto`.
3. `npm run build` gera a pasta `out/`; publique essa pasta.
4. O link é `https://seu-dominio/<slug>`.

## Depois que o cliente fechar

Esta pasta é só de prévias. A página definitiva é um projeto do cliente, com os botões ligados.

## Comandos

`npm test` · `npm run lint` · `npm run build`
