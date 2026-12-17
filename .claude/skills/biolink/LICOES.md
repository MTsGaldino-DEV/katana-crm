# Lições do biolink

Registro das correções que o usuário fez nas páginas geradas. Cada lição vira regra: a skill lê este arquivo antes de montar e confere a página contra ele antes de entregar. Lição que se repete em 2 ou mais páginas é promovida para `SKILL.md` ou `references/` e marcada como **promovida**.

Formato (mais nova no topo):

```
## AAAA-MM-DD · <slug do site> · <nicho>
- **Gerado:** o que a skill entregou
- **Ajustado:** o que o usuário mudou
- **Regra:** o que fazer daqui pra frente (e quando NÃO vale)
- **Onde:** arquivo/trecho da skill afetado
- **Vezes:** 1
```

## Lições

## 2026-12-16 · hernandes-visagismo · barbearia de visagismo
- **Gerado:** assinatura com `TRACOS` de reserva (um traço reto): o nome aparecia sem escrita. Mastro de barbearia animado (`.pole`) sob o hero. Paleta tirada do logo (verde-garrafa escuro + dourado). Hero com linha de serviços. Cards: Visagismo, Cabelo, Barba, Terapia de barba, todos "Agendar".
- **Ajustado:** assinatura refeita letra por letra (nível Peixoto/Junior). Mastro removido, no lugar um fio dourado. Paleta "Emerald & Cream" enviada pelo usuário (0F3D34, 134E43, E6F0E9, F7F6F1, C8A96A). Frase da bio do cliente no hero ("O corte certo muda a forma como você é visto."). Copy reposicionada de "serviços" para "experiência" (visagismo antes da tesoura, 3 passos no card de destaque). Card "Barba" virou card de vaga ("Faça parte da equipe"); barba e terapia fundidas em um card. Usuário perguntou a fonte do "2020" (vem do post de aniversário do Instagram).
- **Regra:**
  1. **Assinatura nunca fica em reserva**: sempre refazer `TRACOS` (PROMOVIDA em `SKILL.md`, seção Prévia de barbearia).
  2. Mastro animado: o usuário não quer a animação girando no hero de uma barbearia de visagismo. Ainda por confirmar se vale para toda prévia; até lá, só mantê-lo quando o usuário pedir.
  3. Paleta enviada pelo usuário vale mais que a do logo. Derivar `ink-3`, `gold-soft` e `gold-deep` do conjunto e passar `--color-paper` e `--color-mute` em `cores`. Nada de hex solto na página: gradientes usam as variáveis.
  4. Hero usa a frase de posicionamento da bio do cliente quando existe. Quando o nicho tem um diferencial (visagismo), a copy vende a experiência, não a lista de serviços.
  5. Entregar dizendo a fonte de cada número e data da página (ano de abertura, nota, horário). Dado que o usuário traz de fora (vaga aberta) vai em `suposto`.
- **Onde:** `SKILL.md` (Prévia de barbearia, assinatura); `references/barbearia/` ainda sem cópia desta página, aguardar aprovação do usuário.
- **Vezes:** 1 (a assinatura foi promovida na hora porque o usuário disse que o nível esperado é o do Peixoto/Junior)

### Continuação, mesma sessão (promovida na hora: o usuário pediu que a skill decida sozinha, só com os dados do Katana)
- **Ajustado:** faixa "Prévia feita para..." tirada do `PreviaShell` (e da conferência do CRM). Segunda paleta enviada (identidade "Virelle": fundo bem mais escuro, ouro antigo, creme, verde-sálvia) no lugar da Emerald & Cream, que o usuário achou clara. Pílula "5,0 no Google Maps" removida do hero e a frase colada embaixo do nome. H da assinatura: travessão em segundo e a segunda haste começando onde ele termina.
- **Regra:** tudo isso entrou em `SKILL.md` (seção "Prévia de barbearia": "Decidir sozinho", lista de reprovados, nova ordem dos blocos, receita de paleta escura). A ordem do traço do H entrou na seção da assinatura. As ferramentas da assinatura passaram a ler tudo da página compilada e rodam pelo `shot.cjs` (novo `--largura`/`--altura`), então o agente do CRM refaz a assinatura sozinho. A página ficou como `references/barbearia/hernandes-page.tsx`.
- **Contradição resolvida:** "Assinatura animada não se aplica" e "mastro costurando o hero" (versão anterior) trocadas pelas regras novas. Selo do Google no hero também saiu.

### Continuação: frase entre aspas e vídeo no hero
- **Gerado:** frase do cliente sem aspas; hero só com foto, embora houvesse vídeo do salão no Instagram.
- **Ajustado:** frase entre aspas. O usuário mandou o vídeo da barbearia e uma música e pediu uma edit da equipe trabalhando, feita no EffectCraft e sincronizada com a música.
- **Regra:**
  1. Frase tirada da bio ou de legenda é citação: vai entre aspas curvas (**promovida**, ordem dos blocos).
  2. Havendo vídeo da equipe trabalhando, o hero é vídeo, não foto. Com música, a edit corta no golpe (**promovida**, seção "Edit na batida").
  3. Erros da primeira versão, corrigidos antes de entregar: cabeça do barbeiro cortada em zoom 1,7 e flash de 55% leitoso.
- **Onde:** `SKILL.md`, `scripts/hero_video.py` (música, velocidade, impacto, preto), `scripts/batidas.mjs` (novo), `references/hero-batida.example.json` (novo).
- **Vezes:** 1 (a edit em si ainda espera a aprovação do usuário)

### Continuação: cards com cor própria, detalhes e efeito ao rolar
- **Gerado:** cards todos iguais (verde chapado). Numa segunda tentativa, uma faixa de luz varrendo cada card ao rolar e um contorno que acendia.
- **Ajustado:** o usuário pediu cor especial para o card principal ("é sobre visagismo"), detalhes de opacidade baixa ("está muito sem graça") e efeito ao rolar. A luz sobre o card foi **odiada**: queria "um efeito sutil que a pessoa fale 'olha que legal'", não iluminação em cima do card.
- **Regra:** (**promovida**, ordem dos blocos, item 6 e lista de reprovados)
  1. O card do diferencial do negócio tem cor própria: ouro maciço com texto escuro, sem descer ao tom escuro do dourado.
  2. Todo card leva detalhe sutil (marca d'água do ícone, brilho de canto, filete de topo) em vez de fundo chapado.
  3. Efeito ao rolar é movimento de profundidade (card que se levanta, marca d'água em paralaxe, fundo do hero mais lento), nunca brilho ou sombra animada sobre o conteúdo. Contradiz a versão anterior desta lição (`.luz`), removida do CRM.
- **Onde:** `SKILL.md` (Prévia de barbearia, item 6), `app/globals.css` (`.cartao`, `.marca`, `.paralaxe`), `components/hero-video.tsx`, `references/barbearia/hernandes-page.tsx`.
- **Vezes:** 1
- **Depois:** removida a luz sobre os cards, o usuário reclamou que "não tem nada" de luz na versão nova (pediu "uma luz na porta ao rolar para baixo"; li "porta" como "página", por confirmar). Nova regra: a luz existe, mas **atrás** do conteúdo. Mancha quente fixa (`.fundo-luz`, no `PreviaShell`) que anda pela coluna enquanto se rola; aparece nas bordas e nos vãos dos cards. Intensidade de 34% passou despercebida; 52% é visível sem brigar com o texto.
- **Regra:** quando o usuário rejeita um efeito, não o apague sem trocar por outro do mesmo tipo: ele quer o efeito no lugar certo, não a ausência dele (**promovida**, item 6).

### Fim dos efeitos ao rolar
- **Gerado:** em sequência, faixa de luz no card, card que se levanta, marca d'água em paralaxe, mancha de luz de fundo e foco no card central (barra dourada e título que acende, copiado da seção de áreas de atuação de um site de referência do usuário).
- **Ajustado:** o usuário reprovou todos ("ficou ruim, desisto desse efeito") e pediu para remover a luz de fundo e os efeitos. Removidos `.cartao`, `.marca`, `.paralaxe` e `.fundo-luz` do CRM; ficou só `reveal`.
- **Regra:** (**promovida**, item 6 e lista de reprovados) não há efeito ao rolar nos cards nem luz de fundo na prévia de barbearia; não os reintroduza sem pedido explícito. Isto substitui as regras anteriores sobre profundidade e luz atrás do conteúdo.
- **Onde:** `SKILL.md` (item 6), `app/globals.css`, `components/hero-video.tsx`, `components/previa-shell.tsx`, `references/barbearia/hernandes-page.tsx`.
- **Vezes:** 1
