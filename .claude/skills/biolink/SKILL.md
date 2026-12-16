---
name: biolink
description: Use when the user asks for a biolink, link in bio, link da bio, página para a bio do Instagram ou TikTok, or a PróLINK-style page, for any business or professional niche.
---

# Biolink

Uma página de celular que **direciona**. Quem chega da bio entende em um relance quem é a pessoa, toca na própria situação e cai no WhatsApp com a mensagem pronta. Não é site institucional: o que explica fica no site.

Exemplo completo e em produção: `references/page-template.tsx` (advogado criminalista, Next.js + Tailwind). Partir dele e trocar conteúdo, paleta e fontes. Não escrever a página do zero.

## O que a página tem, nesta ordem

| # | Bloco | Regra |
|---|---|---|
| 1 | Hero (no máximo 74svh) | Vídeo ou foto do cliente trabalhando. Logo e Instagram no topo. **Nome como assinatura escrita à mão na abertura** (seção abaixo), centralizado embaixo, em branco (Mrs Saint Delafield, ou a letra cursiva do logo do cliente). Profissão em uma linha. Selo com o alcance ("Atendimento online em todo o Brasil") |
| 2 | Métricas | 3 colunas. Números confirmados, ou de exemplo com a flag `METRICAS_CONFIRMADAS = false` e o aviso visível |
| 3 | Link do site | Primeiro link da página. Com UTM |
| 4 | "Como posso ajudar" | Um **card** por situação do visitante (3 a 5). A mais urgente ocupa a linha inteira. Cada card abre o WhatsApp com mensagem própria |
| 5 | Cartão de bolso | Um único objeto claro, recortado como ingresso, com informação útil que dá vontade de guardar, e um botão |
| 6 | Mais | Como chegar |
| 7 | Botão fixo e rodapé | CTA na zona do polegar depois da primeira tela (`.thumb-cta`, só CSS). Registro profissional e privacidade |

Ficam no site, não no biolink: carrossel de vídeos, áreas de atuação detalhadas, fotos do escritório, biografia, depoimentos.

Título de efeito no hero ("Preso. Intimado. Investigado.") foi rejeitado pelo cliente; o nome assinado foi aprovado. Cidade embaixo do nome também saiu quando o atendimento é nacional.

## Passo a passo

0. **Ler `LICOES.md`**: são as correções do usuário em páginas anteriores. Valem como regra, acima dos exemplos de `references/`.
1. **Coletar** (pedir de uma vez): nome, profissão, Instagram, número do WhatsApp com DDD, site, endereço, registro profissional, alcance do atendimento, as situações que levam o cliente a chamar, números reais, logo, fotos e vídeos.
2. **Referências**: ler as que o usuário mandar antes de desenhar. Base do método PróLINK (Rafael Takehara): coluna de 480px; poucas opções (lei de Hick); um único elemento que destoa (cartão) contra a cegueira de banner; um pequeno compromisso antes do WhatsApp (escolher a situação), para evitar o ciclo "clicou, perguntou o preço, sumiu"; alvos grandes na zona do polegar; UTM; abrir na hora.
3. **Montar** a rota `/links` no projeto do cliente (ou projeto Next novo). Se houver `AGENTS.md`, ler o que ele manda antes de codar. Dependências do exemplo: `references/site.ts` (dados e `whatsappUrl`), `references/icons.tsx`, `references/globals.css` (tokens de cor, `hero-fade`, `hero-rise`, `.signature` com a caneta, `.thumb-cta`), `references/assinatura.tsx` e um componente `Logo`.
4. **Assinatura**: refazer o percurso da caneta para o nome do cliente (seção abaixo).
5. **Vídeo do hero**, se houver filmagem (abaixo).
6. **Conferir**: typecheck, lint, quadros da assinatura e captura em 390x844. Esperar 4 s antes da captura (o hero entra com atraso e a assinatura leva ~3,5 s) e rolar ao topo.
7. **Revisão crítica antes de entregar**: conferir a página contra `LICOES.md` e contra a tabela de blocos, e listar no que ela ainda é fraca (genérica, sem dado real, parecida demais com o exemplo). Não entregar como "pronta" o que você mesmo vê fraco.
8. **Entregar** dizendo o que falta o cliente confirmar e as fraquezas da revisão.

## Assinatura escrita à mão

O nome tem que parecer escrito por alguém naquele momento, letra por letra. Revelar da esquerda para a direita (clip-path) e contornar todas as letras ao mesmo tempo foram rejeitados pelo cliente. Ordenar pedaços do esqueleto por posição também: a letra seguinte começava antes da atual terminar (no "Pei", o e puxava a haste do i).

Como funciona (`references/assinatura.tsx` + CSS `.signature`): o nome é `<text>` num SVG, revelado por uma máscara de traços grossos que seguem o miolo das letras. Cada item de `TRACOS` é uma descida da caneta; o componente calcula atrasos e durações com velocidade constante. No fim, a tinta inteira entra por cima (`tinta-final`) para fechar frestas. Com `prefers-reduced-motion`, aparece pronto. O `<h1>` leva o nome em `sr-only` e o SVG é `aria-hidden`.

Montar para um nome novo (ferramentas em `references/assinatura-ferramentas.js`, no Chrome, com `next start` local que é fechado no fim):

1. Escolher viewBox, `x`, `y` e `fontSize` para o nome caber; os mesmos números vão no `CFG` das ferramentas.
2. `esqueleto()` desenha o miolo das letras numerado sobre o nome. Ver por screenshot e zoom.
3. Montar `TRACOS` à mão a partir desses pontos, pensando em como uma pessoa escreve aquele nome:
   - ordem das letras da esquerda para a direita, cada traço no sentido da escrita (haste de cima para baixo, laços do "o" e do "e" no sentido da pena, subida do "i" e do "t" de baixo para cima);
   - letras ligadas ficam no mesmo traço; levantar a caneta só onde a escrita levanta (entre maiúscula e minúscula sem ligação, corte do x);
   - onde a caneta voltaria por cima da tinta (descer a haste do t depois de subir, fechar o "o" e sair), cortar o traço: a volta conta como caneta no ar, mais rápida;
   - pingo do i e corte do t por último, depois do rabisco final;
   - descartar pedaços soltos que o esqueleto gera em cruzamentos.
4. `percurso(TRACOS)` mostra o caminho com a largura da caneta: tudo cinza tem que estar coberto. Haste grossa pede caneta mais larga só naquele traço (no Peixoto, 18 no P e 14 no resto). Caneta larga demais revela letra vizinha antes da hora.
5. Build e `quadros()`: grade com a animação congelada em vários instantes. Conferir que nenhuma letra aparece antes da anterior terminar, que não sobra fresta durante a escrita e que o total fica entre 3 e 4 s (`VELOCIDADE`).

## Vídeo do hero

A cena mais marcante do trabalho real vale mais que a mais bonita: no projeto original foi a demonstração em plenário, não a pose de toga.

```bash
python scripts/hero_video.py hero.json    # modelo: references/hero.example.json
```

- Folha de contato para escolher os trechos: `ffmpeg -i v.mp4 -vf "fps=1,scale=180:-1,tile=7x4" -frames:v 1 folha.jpg`.
- `zoom` é relativo ao mínimo que preenche o quadro. Legenda gravada no vídeo sai aumentando o zoom (1.25) e ajustando o `anchor`, que é em pixels do vídeo original.
- Vários trechos de 3 a 5 s, 12 a 16 s no total, mesma cor em todos (camada de ajuste; trocar `grade` pela paleta da marca), flash nas trocas fortes e fusão nas outras.
- Loop: entrar e sair do preto. Fusão do fim com o começo duplica a pessoa quando ela se mexe.
- Alvo: até 2,5 MB, sem áudio, com pôster tirado do próprio vídeo.
- EffectCraft fica em `C:/Engenharia Reversa/effectcraft`. Se faltar o executável: `cargo build --release -p effectcraft-cli` (cerca de 30 minutos, rodar em segundo plano).

## Antes de publicar

- **Conselho profissional** (OAB, CFM, CFO, CRP, CRECI e outros): conferir a regra atual de publicidade antes de escrever métricas e promessas. Na advocacia, a OAB (Provimento 205/2021) veda divulgar resultados: nada de "casos ganhos" nem taxa de êxito.
- **Terceiros no vídeo** (rostos, plateia, documentos) e autorização para filmar o local: avisar o usuário.
- **Imagem sensível** (arma, sangue, procedimento): pode reprovar anúncio do Meta. Avisar uma vez; a escolha é do cliente.
- **Repositório público**: não subir material bruto nem briefing do cliente.

## Adaptar ao nicho

| Nicho | Cards de situação | Cartão de bolso | Métricas |
|---|---|---|---|
| Advogado criminal | prisão, intimação, processo, empresa | direitos em caso de prisão | anos, júris, plantão |
| Dentista | dor agora, implante, aparelho, estética | o que fazer se o dente quebrar | anos, especializações, horário |
| Personal | emagrecer, ganhar massa, voltar a treinar, online | checklist da primeira semana | anos, alunos, cidades |
| Imobiliária | comprar, alugar, vender, avaliar | documentos para comprar | anos, imóveis, bairros |
| Restaurante | reservar, delivery, evento | prato do dia ou cupom | nota, anos, horário |

São pontos de partida; confirmar com o cliente.

## Prévia de barbearia (CRM de prospecção)

Barbearia não parte do exemplo do advogado: parte de `references/barbearia/` (páginas em produção, aprovadas pelo cliente):

- `peixoto-page.tsx` (referência principal) e `junior-page.tsx`; `peixoto-site.ts` e `peixoto-servicos.ts` mostram os dados que alimentam a página.
- Nível esperado: o das páginas de referência. Página só com lista de botões, grade de fotos e "Como chegar" é reprovada.

Ordem dos blocos da prévia (a mesma das referências):

1. Hero com no máximo 74svh: vídeo (opcional) ou a melhor foto, selo/logo, Instagram, "BARBEARIA" pequeno e o nome grande em `font-script`, linha de serviços em caixa alta, selo do Google (nota e avaliações) só se os dados existirem.
2. `<div className="pole h-3.5" />` (mastro) costurando o hero.
3. Métricas em 3 colunas, só com dado real (nota, avaliações, anos, barbeiros, dias de funcionamento). Sem dado, omita o bloco inteiro.
4. Card grande de agenda com o botão travado (`popoverTarget="travado"`).
5. "Serviços e preços" em gaveta (`popover` + classe `catalogo`) só se houver preços reais.
6. "O que você procura": 3 a 5 cards por situação (primeiro card em destaque, linha inteira), cada um travado.
7. "Cartão da casa" cor de papel recortado como ingresso (horário, endereço, pagamento) só com o que for confirmado.
8. "Mais": Como chegar (Maps) e Instagram, abertos de verdade.
9. Botão fixo `.thumb-cta` (travado) e rodapé. Blocos de seção levam `reveal`.

Diferenças de uma prévia para a página final:

- Nada de link de WhatsApp, `wa.me`, telefone, agenda real, `node:*`, `process`, `fetch`: todo botão de contato é `<button popoverTarget="travado">`. Maps e Instagram podem ser links.
- A página é envolvida por `PreviaShell` (aviso, validade e o popover). **Não existe botão "Curti, quanto me custaria?" na página**: esse convite vai na conversa.
- Sem `existsSync`: se você montou o vídeo, use `HeroVideo` direto (`@/components/hero-video`); se não, só a foto. O poster é a melhor foto de `public/<slug>/`.
- Assinatura animada (`TRACOS`) não se aplica: o nome vai em `font-script` estático. Não invente traçado.
- Cores: o `PreviaShell` aceita `cores` (`--color-ink`, `-ink-2`, `-ink-3`, `-gold`, `-gold-soft`, `-gold-deep`); tire a paleta do logo/perfil da barbearia. `gold` é a cor de ação, `gold-soft` a de realce.
- Tokens, fontes (`font-display` Fraunces, `font-script` Mrs Saint Delafield) e animações (`hero-rise`, `reveal`, `.thumb-cta`, `.catalogo`, `.pole`, `.eq`) já existem no projeto; não mexa em `globals.css`, `layout.tsx` nem em `components/`.
- Dado que falta (preço, horário, barbeiro, ano de fundação) fica fora da página e vai em `naoAchado`; o que você supôs vai em `suposto`.

## Evolução da skill

O usuário monta os sites usando esta skill e adapta o resultado. As adaptações são o sinal de qualidade: a skill evolui a partir delas, não de opinião.

Quando o usuário trouxer uma página adaptada (caminho do projeto, diff ou "ajustei X"), ou pedir `/biolink aprender`:

1. **Comparar** a página final com o que a skill geraria (`references/page-template.tsx` ou `references/barbearia/`). Ler o diff de verdade: estrutura, textos, cores, componentes, CSS, o que foi removido.
2. **Separar** o que é preferência do cliente daquele site (marca, texto, foto) do que é padrão de qualidade (ordem de blocos, tamanho de alvo, hierarquia, animação, copy). Só o segundo vira lição; na dúvida, perguntar uma vez.
3. **Registrar** em `LICOES.md` no formato do arquivo: gerado, ajustado, regra, onde, vezes. Se a lição já existe, soma em `Vezes` em vez de duplicar.
4. **Promover** com `Vezes` >= 2, ou na hora se o usuário disser que vale sempre: editar `SKILL.md` ou `references/`, e se a página adaptada ficou melhor que a referência, guardar uma cópia em `references/` (como `references/barbearia/`) e apontar para ela. Marcar a lição como **promovida**.
5. **Contradição**: regra nova que desfaz uma antiga troca a antiga (não empilha) e anota o motivo.
6. **Mostrar** ao usuário o que mudou na skill (uma linha por lição) para ele aprovar ou desfazer.

Esta cópia (`.claude/skills/biolink` neste repositório) é a canônica. Depois de evoluir, copiar para `~/.claude/skills/biolink` para valer em outros projetos.

## Armadilhas conhecidas

- `wa.me/message/CODIGO` não aceita texto pronto. Precisa do número (`wa.me/55DDDNUMERO?text=`).
- `next dev` pode não recarregar `globals.css`: animação nova não aparece até reiniciar. Pedir ao usuário, não subir servidor por conta própria.
- Tela de abertura (preloader) do site não pode rodar no `/links`.
- O vídeo é opcional no código (`existsSync`): sem o arquivo, fica a foto.
- Um componente feito para o site (grade de 6 colunas) quebra dentro da coluna de 480px.
- Assinatura: trocou fonte, tamanho, posição ou texto do nome, os `TRACOS` não servem mais. Refazer.
