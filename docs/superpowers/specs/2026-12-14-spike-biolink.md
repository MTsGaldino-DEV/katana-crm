# Teste: criar um biolink em segundo plano (barbearia mkbarbearia82)

Resultado: **não funcionou ainda**. As duas execuções terminaram sozinhas, sem erro, mas pararam antes de escrever a página.

## Execuções

| | Turnos | Duração | Custo | Negações de permissão | Página criada |
|---|---|---|---|---|---|
| 1 | 15 | 44 s | US$ 0,35 | 2 (`ffmpeg`, `mkdir`/`cp`) | não |
| 2 | 40 | 68 s | US$ 0,52 | 2 (`cat` encadeado, `mkdir`/`cp` com renomeação) | não |

O comando é o do plano, com `Bash(mkdir -p public/mkbarbearia82)` e `Bash(cp _work/mkbarbearia82/* public/mkbarbearia82/)` acrescentados na segunda execução.

## Causa

O modo `dontAsk` casa o comando pelo texto exato. O Claude encadeou `mkdir && cp a hero.jpg && cp b corte-1.jpg`, com nomes novos, e a regra não cobriu. Ele parou em vez de contornar, o que é o comportamento certo. Write e Edit só gravam texto, então ele não consegue copiar imagem sem o Bash.

## Decisão para a entrega 2

Quem copia as imagens para `public/<slug>/` deve ser o CRM, antes de chamar o Claude. O Claude só escreve `page.tsx`, roda `npx next build` e `node crm/scripts/shot.cjs <slug>`. Não liberar `cp` com curinga.

## O que a leitura do Instagram conseguiu

Depois de o dono entrar na conta, 24 publicações, 46 imagens e 4 vídeos, mais a foto de perfil e a bio. O endereço `web_profile_info` respondeu 404; o perfil veio por outro caminho (feed pelo nome e `users/info`), então esse caminho precisa de reserva. Detalhes em `_work/spike/instagram.cjs` (fora do git).

## O que o Claude entendeu dos dados

- Maps: nome, endereço (Av. JK, 2689, o confirmado pelo dono), telefone, nota 5,0, categoria. A bio do Instagram traz outro endereço e outro telefone.
- Não achado: serviços, preços, site, métricas, depoimentos.
- Planejou hero com `perfil.jpg`, galeria com três fotos de corte, sem vídeo (todos acima de 2,5 MB), botões de contato travados.
- Assinatura e vídeo: não testados, a página não chegou a ser escrita.

## Em aberto

- Telefone certo (Maps ou bio): não confirmado.
- Terceira execução, com as imagens já copiadas pelo CRM, não foi feita.
