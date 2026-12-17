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

Como funciona (`references/assinatura.tsx` ou o bloco `Assinatura` de `references/barbearia/hernandes-page.tsx`, com o CSS `.signature`): o nome é `<text>` num SVG, revelado por uma máscara de traços grossos que seguem o miolo das letras. Cada item de `TRACOS` é uma descida da caneta; o componente calcula atrasos e durações com velocidade constante. No fim, a tinta inteira entra por cima (`tinta-final`) para fechar frestas. Com `prefers-reduced-motion`, aparece pronto. O `<h1>` leva o nome em `sr-only` e o SVG é `aria-hidden`.

Montar para um nome novo (ferramentas em `references/assinatura-ferramentas.js`; na prévia do CRM, pelos comandos de `shot.cjs` da seção "Assinatura na prévia"; num projeto sem CRM, no Chrome com a página compilada servida localmente e fechada no fim):

1. Escolher viewBox, `x`, `y` e `fontSize` para o nome caber. As ferramentas leem esses números do `<svg class="signature">` da página; não há `CFG` para editar. Nomes longos (9 letras ou mais) cabem em viewBox 400x130 com fonte 110.
2. `esqueleto()` desenha o miolo das letras numerado sobre o nome. Ver por screenshot e zoom.
3. Montar `TRACOS` à mão a partir desses pontos, pensando em como uma pessoa escreve aquele nome:
   - ordem das letras da esquerda para a direita, cada traço no sentido da escrita (haste de cima para baixo, laços do "o" e do "e" no sentido da pena, subida do "i" e do "t" de baixo para cima);
   - letras ligadas ficam no mesmo traço; levantar a caneta só onde a escrita levanta (entre maiúscula e minúscula sem ligação, corte do x);
   - onde a caneta voltaria por cima da tinta (descer a haste do t depois de subir, fechar o "o" e sair), cortar o traço: a volta conta como caneta no ar, mais rápida;
   - pingo do i e corte do t por último, depois do rabisco final;
   - traço que liga duas hastes (travessão do H, do A, do E) é o segundo, logo depois da primeira haste, e a haste seguinte começa onde ele termina: cortado ou desenhado fora de ordem foi rejeitado (H do Hernandes);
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
- Alvo: até 2,5 MB, com pôster tirado do próprio vídeo. Sem áudio, salvo edit com música (abaixo).
- EffectCraft fica em `C:/Engenharia Reversa/effectcraft`. Se faltar o executável: `cargo build --release -p effectcraft-cli` (cerca de 30 minutos, rodar em segundo plano).

### Edit na batida (quando há música)

Quando o usuário manda uma música, o vídeo do hero vira uma edit: os cortes caem no golpe da música, não em intervalos iguais. Modelo: `references/hero-batida.example.json` (13 trechos tirados de um único vídeo de 14 s).

1. `node scripts/batidas.mjs musica.m4a` lista os golpes, o BPM e a grade de tempos já no quadro mais próximo. Esses são os únicos tempos usados em `in`, `out`, `beats` e `flashes`.
2. Ler a estrutura da música antes de cortar: introdução quieta (um plano aberto só, escurecendo antes da entrada), entrada (corte e flash), parada (preto até o próximo golpe, em `blackouts`), golpe duplo (dois cortes curtos), cauda (plano aberto com fade, para o loop).
3. Mostrar **gente trabalhando**: rosto concentrado do barbeiro, mãos, pente e máquina. Poucas tomadas não são problema: variar o enquadramento da mesma tomada (`zoom` de 1,0 a 1,7 em 720p, acima disso perde nitidez) e alternar aberto e fechado, trocando de pessoa a cada golpe forte.
4. Cabeça do profissional inteira no quadro, mesmo com o `punch`; o assunto fica na metade de cima, porque o nome e o degradê cobrem a de baixo.
5. `punch` de 0,14 nos golpes fortes, 0,06 a 0,10 nos outros; `beats` de 0,04 a 0,05 no meio do trecho. `flash_strength` 28 em tom creme (55 fica leitoso) e nunca mais de 3 flashes por segundo.
6. Cor: grade leve (`Exposure` por volta de -0,2). O degradê da página já escurece; o padrão do script é escuro demais aqui.
7. Conferir no arquivo final: rodar `batidas.mjs` no próprio mp4 e comparar com os cortes de `ffmpeg -vf "select='gt(scene,0.12)',showinfo"`. Diferença máxima de 1 quadro. Ver também a folha de contato.
8. Na página: `HeroVideo` (começa mudo, botão "Ativar som"), com o pôster como `children`.
9. Arquivo bruto (vídeo e música) fica em `_work/<slug>/video/`, fora de `public/`, que é publicado inteiro. Avisar o usuário sobre a licença da música e a autorização de quem aparece, com atenção a menor de idade.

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

## Prévia de barbearia (CRM Katana)

Referência principal: `references/barbearia/hernandes-page.tsx` (barbearia de visagismo, refinada em várias rodadas com o usuário). `peixoto-page.tsx` e `junior-page.tsx` valem pela estrutura; o que o usuário reprovou depois (mastro, pílula do Google, paleta saturada) fica de fora mesmo que apareça neles. `peixoto-site.ts` e `peixoto-servicos.ts` mostram dados que alimentam uma página. Página só com lista de botões, grade de fotos e "Como chegar" é reprovada.

### Decidir sozinho

No CRM ninguém responde pergunta: a entrada é só `_work/<slug>/` (`briefing.json`: nome, endereço, telefone, Instagram, link do Maps, links; `perfil.json`: bio, legendas dos posts, avaliações; fotos e folhas de contato). Você escolhe e justifica no `resultado.json`. Bom gosto aqui é seguir estes passos, não improvisar:

1. **Inventário.** Liste o que está confirmado e o que falta. Todo número ou data da página tem fonte (legenda, bio, Maps); anote cada fonte em `suposto` ("Aberta desde 2020: legenda do post de 6 anos"). Sem fonte, fora da página e em `naoAchado`.
2. **Posicionamento.** Leia a bio e as legendas: qual é o diferencial deste cliente (visagismo, barba clássica, infantil...)? A **primeira frase da bio** costuma ser o posicionamento: ela vira a linha do hero, com as palavras dele, colada embaixo do nome. A copy vende a experiência ("sair parecendo você"), não uma lista de serviços. Escreva em português do Brasil, no tom do cliente, frases curtas, sem superlativo vazio. Não copie a copy de outra barbearia: escreva a equivalente para este nicho.
3. **Identidade.** Se o usuário mandou paleta ou identidade, use-a (o que ele manda vence o logo). Senão, parta do matiz do logo e do perfil com esta receita premium: fundo escuro (saturação 40-55%, luminosidade 9-14%), `ink-2` uns 4 pontos de luminosidade acima e `ink-3` uns 8; acento dourado antigo e dessaturado; papel creme quente; `mute` em verde-sálvia ou o tom frio da marca. Nada de neon, de verde-garrafa saturado com dourado vivo, nem de fundo quase preto sem matiz. Valores aprovados ("Virelle", Hernandes): `ink #0b241b`, `ink-2 #103125`, `ink-3 #16402f`, `paper #efe7d8`, `mute #9db8a5`, `gold #b99d58`, `gold-soft #d9c58f`, `gold-deep #7f6529` (o `gold-deep` é texto sobre o papel: contraste mínimo 4,5:1). Passe os **oito** tokens em `cores` (inclusive `--color-paper` e `--color-mute`) e nenhum hex solto na página: gradientes usam `var(--color-*)`.
4. **Foto do hero.** Na folha de contato, a melhor é: a pessoa trabalhando (mãos no corte), rosto ou perfil nítido, fundo escuro que aceite o gradiente e espaço livre embaixo para o nome. Evite foto com texto gravado, selfie, rosto cortado e arte de divulgação.
5. **Cards (3 a 5).** Um por serviço que aparece nas legendas; junte os que se sobrepõem (barba + terapia de barba). O primeiro é o diferencial do cliente, em destaque, com os passos do método quando a legenda os descreve. Card de vaga ("Faça parte da equipe", borda tracejada) só se a bio ou uma legenda disser que estão contratando; sem evidência, não crie, e cite a opção em `naoAchado`. Todos travados.
6. **Métricas.** Três, só com fonte (ano de abertura, nota do Google, dias de funcionamento, avaliações). Menos de três: omita o bloco.
7. **Assinatura.** Obrigatória, refeita para o nome do cliente (seção abaixo).
8. **Revisão antes de entregar.** Confira contra `LICOES.md`, contra a lista de reprovados e contra a tabela de blocos; capture em 390x844; liste as fraquezas que ainda vê (foto fraca, pouca legenda, sem dado de equipe) em `naoAchado`.

### Ordem dos blocos

1. Hero com no máximo 74svh: vídeo (opcional) ou a melhor foto, logo, Instagram, "BARBEARIA" (ou o tipo do negócio) pequeno, o nome grande em assinatura animada (`font-script`) e **a frase do cliente entre aspas curvas (“ ”), colada embaixo do nome** (`-mt-1`). Sem pílula "5,0 no Google", sem estrela e sem linha de serviços.
2. Fio dourado fino (`<div className="h-px bg-gradient-to-r from-transparent via-gold/70 to-transparent" />`) separando o hero.
3. Métricas em 3 colunas.
4. Card grande de agenda ("Agendamento online" / "Reserve seu horário"), botão travado (`popoverTarget="travado"`), com uma frase que fale da experiência.
5. "Serviços e preços" em gaveta (`popover` + classe `catalogo`) só se houver preços reais.
6. Seção "A experiência": título de uma frase com a promessa do cliente e os cards do passo 5 (grade de 2 colunas, primeiro em linha inteira, último fecha a linha).
   - **Card do diferencial** (o primeiro) leva cor própria: ouro maciço (`gold-soft` a `gold` em 150°), texto, ícone e chips em `ink`. É o único dourado maciço da página; a agenda e os demais ficam verdes. Nunca descer até `gold-deep` sob texto (contraste).
   - **Detalhes de baixa opacidade** em todo card, para não ficar chapado: marca d'água do próprio ícone (`size-36`, `-rotate-12`, `strokeWidth` 1, 9 a 12% de opacidade) no canto de baixo, brilho radial `gold` no canto oposto e filete de luz no topo (`inset 0 1px 0` em `paper` a 14%).
   - **Sem efeito ao rolar nos cards, sem luz de fundo, sem paralaxe.** O usuário testou foco no card central, card que se levanta, marca d'água em paralaxe, faixa de luz e mancha de luz de fundo, não gostou de nenhum e pediu para remover tudo. Só o `reveal` (blocos que sobem ao entrar) permanece. Não proponha efeito novo ao rolar a menos que o usuário peça.
7. "Cartão da casa" cor de papel recortado como ingresso (horário, endereço, especialidades) só com o confirmado.
8. "Mais": Como chegar (Maps) e Instagram, abertos de verdade.
9. Botão fixo `.thumb-cta` (travado) e rodapé. Blocos de seção levam `reveal`.

**Reprovado pelo usuário, não repita:** qualquer efeito ao rolar nos cards ou no fundo (faixa de luz, foco no card central, card que se levanta, paralaxe, luz de fundo), faixa "Prévia feita para..." no topo (saiu do `PreviaShell`; o CRM só confere `noindex` e `#travado`), mastro de barbearia girando (`.pole`), pílula de estrela do Google no hero, assinatura estática ou de traço reto, paleta saturada, título de efeito inventado no hero (use a frase do cliente).

### Diferenças de uma prévia para a página final

- Nada de link de WhatsApp, `wa.me`, telefone, agenda real, `node:*`, `process`, `fetch`: todo botão de contato é `<button popoverTarget="travado">`. Maps e Instagram podem ser links.
- A página é envolvida por `PreviaShell` (prazo e o popover). **Não existe botão "Curti, quanto me custaria?" na página**: esse convite vai na conversa.
- Sem `existsSync`: se você montou o vídeo, use `HeroVideo` direto (`@/components/hero-video`) com o pôster tirado do próprio vídeo; se não, só a melhor foto de `public/<slug>/`.
- Tokens, fontes (`font-display` Fraunces, `font-script` Mrs Saint Delafield) e animações (`hero-rise`, `reveal`, `.thumb-cta`, `.catalogo`, `.eq`) já existem no projeto; não mexa em `globals.css`, `layout.tsx` nem em `components/`.
- Dado que falta fica fora da página e vai em `naoAchado`; o que você supôs, com a fonte, vai em `suposto`.

### Assinatura na prévia (obrigatória)

Um traço reto de reserva ou o nome estático foi rejeitado (Hernandes, 2026-12-16): o nível é o do Peixoto, letra por letra. Copie o bloco `Assinatura` de `hernandes-page.tsx` (tudo na própria página), troque `NOME`, o `<text>` e o viewBox para o nome novo e refaça `TRACOS`. As ferramentas leem o nome, o viewBox e os traços direto da página compilada, sem editar nada. Com a página compilada (`npx next build`), rode um comando por vez, escritos exatamente assim, com `<skill>` sendo a pasta desta skill com barras normais:

```
node crm/scripts/shot.cjs <slug> --inject <skill>/references/assinatura-ferramentas.js --eval "esqueleto()" --largura 2100 --altura 700 --out esqueleto.png
node crm/scripts/shot.cjs <slug> --inject <skill>/references/assinatura-ferramentas.js --eval "percurso()" --largura 2100 --altura 700 --out percurso.png
node crm/scripts/shot.cjs <slug> --inject <skill>/references/assinatura-ferramentas.js --eval "quadros()" --largura 900 --altura 700 --out quadros.png
```

Leia a imagem em `_work/<slug>/` com Read. O ciclo é: `esqueleto` (ver o miolo das letras numerado) -> montar `TRACOS` -> build -> `percurso` (nada cinza descoberto) -> `quadros` (nenhuma letra antes da anterior terminar; o `quadros()` devolve o instante final, alvo de 3 a 4 s, ajuste `VELOCIDADE`). Dê um build e uma checagem por rodada: 2 ou 3 rodadas bastam.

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
