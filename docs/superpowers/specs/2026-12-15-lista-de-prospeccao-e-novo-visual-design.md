# Lista de prospecção e novo visual do CRM — design

Data: 2026-12-15. Base: CRM em `crm/` (JavaScript puro, servidor `node:http`, testes com `node --test` e Playwright), na branch `master` com a entrega 2 já mesclada.

## Intenção

O dono prospecta barbearias de Governador Valadares para vender biolinks. Hoje a captura do Google Maps pega as 30 primeiras da lista do Google, sem critério, e a tela Leads abre em kanban. Ele quer:

1. Uma **lista de prospecção** como tela principal de Leads, no estilo do Radar do GIRO (tabela ordenável, abas com contador, filtros em pílulas, clique na linha abre a ficha). O kanban continua existindo, só para visualização.
2. Cada lead **classificado pelas avaliações no Google, da maior para a menor**, e **conferido em detalhe**: Instagram provável, número para WhatsApp, site.
3. O visual das imagens de referência que ele mandou (tela inicial e lista de contatos de um CRM moderno: cartões brancos arredondados, números grandes, gráficos, tabela com etiquetas) e a **barra lateral copiada da do GIRO**, nas cores do CRM.

## Objetivos

- Abrir Leads e ver, sem clicar em nada, quem vale a pena abordar primeiro.
- Saber de cada lead se tem WhatsApp provável, se tem site e se o Instagram foi achado, com a data e o resultado de cada checagem.
- Capturar todas as barbearias que o Maps lista (até o limite escolhido) e só depois cortar pela ordem de avaliações.
- Trocar o visual das quatro telas (Início, Captura, Leads, Configurações) e da ficha sem quebrar o que já funciona.

## Não objetivos

- Login, usuários ou avatar de usuário. O CRM é de uma pessoa, local.
- Reescrever em React/Next. O CRM continua em JavaScript puro.
- Confirmar que um número realmente tem WhatsApp. Só se classifica o número (celular ou fixo).
- Buscar o Instagram por adivinhação de nome ou por busca no Instagram. Isso exigiria o login do dono e erra muito.
- Mexer no fluxo de criação, publicação e envio da entrega 2.

## Anti-objetivos

- A lista não pode esconder lead nenhum sem o dono pedir. O filtro padrão é "Todos".
- A conferência não pode afirmar o que não verificou. Sem site, a coluna diz "sem site", não "site ruim".
- Nada de chamada de rede a partir de texto capturado sem as defesas que o CRM já tem (a regra de endereços públicos de `instagram.cjs`).

## Abordagens consideradas

1. **Refazer o visual do CRM atual** (escolhida pelo dono). Mantém servidor, dados e testes. Troca CSS e layout e escreve a lista e a tela inicial novas. Custo: jogar fora o CSS atual, 154 linhas.
2. **Reescrever em React/Next.** Mais flexível. Custo: reescrever cinco telas e todos os testes de interface para um CRM de uma pessoa. Descartada.
3. **Protótipo estático primeiro.** Custo: o visual é feito duas vezes. Descartada, porque as referências já mostram o alvo.

## Decisões do dono

- Abordagem 1.
- Lista de prospecção no lugar do kanban como tela padrão. Kanban vira uma aba.
- A barra lateral copia a do GIRO, com as cores do CRM.
- Instagram: ler o site da barbearia atrás do link. Sem link, a coluna fica vazia para preenchimento manual. (Proposto e não contestado.)

## Decisões minhas (corrigíveis)

- **Cores:** "as nossas cores" = a identidade que o CRM já tem: fundo preto, vermelho `#df2531`, título em Mokoto/Michroma. O visual de referência é claro e azul; levo só o **layout** dele (cartões arredondados, números grandes, gráficos, tabela com etiquetas) para o tema escuro com vermelho. Se o dono quiser tema claro, troca-se o conjunto de variáveis CSS em `:root`.
- **Barra lateral do GIRO:** painel flutuante arredondado com gradiente (preto para vinho no lugar do verde-petróleo), marca no topo com botão de recolher para uma coluna de ícones, itens agrupados com rótulo de seção em letras pequenas, item ativo em pílula cheia (vermelho), cartão de status embaixo ("N para fazer hoje") e cartão do usuário com o @ configurado. Estado recolhido guardado no navegador.
- **Ordem padrão da lista:** número de avaliações, decrescente; depois nota. O cabeçalho de cada coluna reordena.
- **WhatsApp:** "celular" quando o número normalizado (`phone.cjs`) tem DDD e nono dígito 9; "fixo" caso contrário; "sem número" se vazio. Link `wa.me` só para celular.
- **Site:** a conferência faz uma requisição por lead, com as defesas de `urlPublica`, e registra: respondeu ou não, é só rede social/Linktree ou site próprio, link do Instagram encontrado, e data da checagem.
- **Início:** quatro cartões (leads captados, com WhatsApp, em venda, receita fechada pela soma de entrada e mensalidade dos leads aceitos), gráfico de captura por semana, rosca "Onde estão os leads" (já existe como `pilha`), lista "Para fazer hoje". O "vs mês anterior" só aparece onde há histórico gravado; fora disso, só o número.
- **Lista:** abas por fase com contador (Todos, Avaliar, Preparo, Venda, Encerrados), busca, pílulas (com WhatsApp, com site, com Instagram), colunas Barbearia, Avaliações, WhatsApp, Site, Instagram, Status, Ação; círculo com a inicial no lugar da foto.
- **Ficha:** novo bloco "Conferência" com cada checagem, resultado e data, e botão para refazer.

## Restrições

- Servidor só em `127.0.0.1`; dados em `crm/data`, fora do git.
- A captura do Maps usa o navegador visível e seletores do Google; a nota e a quantidade de avaliações vêm do painel de detalhe e podem falhar sem derrubar a captura do lead (campos vazios).
- Reaproveitar `store.cjs` (a fusão de leads por identidade ou telefone), `phone.cjs`, `hoje.cjs` e o padrão de fila e progresso da captura.
- Testes: cada regra nova de servidor com teste que falha antes; as telas com Playwright como já são.

## O que fica para quem construir

- Seletores do Google Maps para nota e quantidade de avaliações, e como a captura trata "sem avaliações".
- Se a fusão de `store.cjs` atualiza campos novos em lead já capturado; se não, o que a recaptura deve fazer (as 30 atuais não têm avaliações).
- Onde a conferência roda: na captura, em fila separada ou sob demanda por lead; limite de tempo e de concorrência.
- Esquema dos campos novos no lead (`avaliacoes`, `nota`, `conferencia`) e migração dos leads existentes.
- Detalhes de CSS: espaçamentos, tipografia, estados de foco, modo recolhido da barra lateral, responsividade.
- Quebra do trabalho em tarefas e a ordem.
