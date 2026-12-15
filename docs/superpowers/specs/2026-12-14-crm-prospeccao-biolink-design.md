# CRM de prospecção de biolink para barbearias — design (entregas 1 e 2)

Base de negócio: [PROSPECCAO.md](../../../PROSPECCAO.md). Onde este documento diverge dele, vale este.

## Intenção

Vender biolink para barbearias. O sistema captura barbearias, deixa o dono avaliar uma a uma, cria um biolink completo para as aprovadas e organiza o envio e o acompanhamento. Roda só no computador do dono.

Sucesso: aprovar uma barbearia, colar os links, clicar em um botão e receber um biolink pronto para revisar, publicar e enviar.

## Entregas

| # | Conteúdo | Neste documento |
|---|---|---|
| 1 | Captura, avaliação e funil | Sim |
| 2 | Criação do biolink, publicação e envio | Sim |
| 3 | Respostas automáticas (WhatsApp e Instagram) | Não, design próprio |
| 4 | Financeiro e resultados | Não, design próprio |

## Fora do escopo

- Envio automático da mensagem de abertura. O dono sempre envia.
- API oficial da Meta. A integração usa as sessões do próprio dono (ver Integrações).
- Dar ao Claude acesso às sessões logadas.
- Outros usuários, login, servidor na internet.
- Prévia por modelo. Entra depois das primeiras 50 barbearias, para reduzir custo.

## Organização das pastas

- `crm/`: cópia do MTsGaldino-SuperCRM, adaptada. O projeto Fórmula original não é alterado.
- Raiz: o projeto Next.js de prévias que já existe. Cada barbearia ganha a sua pasta (`app/<slug>/` e `public/<slug>/`). O que é comum a todas continua comum: expiração em 7 dias, botões de contato travados, botão "Curti, quanto me custaria?" e fora do Google.

Do Lead Scraper entra a busca no OpenStreetMap, chamada pelo CRM sem a interface Streamlit.

Da cópia do SuperCRM entram: captura do Maps, leads, kanban e ficha. Não entram: Espaços e Hoje do Fórmula, rascunhos com Ollama, dados de leads do Fórmula e credenciais (`.env`). Caixa de mensagens (Chatwoot e Evolution) fica para a entrega 3. Os dados seguem em arquivos JSON, como hoje.

## Funil

| Status | Significado | Sai quando |
|---|---|---|
| Avaliar | Capturada, ainda não vista | Aprovar ou descartar |
| Descartada | Não compensa | Fim |
| Criar biolink | Aprovada, falta o questionário | Clicar em "Criar biolink" |
| Criando | Na fila ou em produção | A criação termina |
| Revisar | Página pronta, falta conferir | Publicar |
| Enviar prospecção | Publicada | O dono confirma o envio |
| Abordado, Apresentado, Pediu preço, Aceitou, Cliente, Perdido, Cancelado | Como em PROSPECCAO.md, seção 3 | |

## Telas

Protótipo navegável: [previa-telas.html](../../design/previa-telas.html). Menu: Início, Captura de leads, Leads e, no rodapé, Configurações.

**Início.** Visão geral: leads na base, prévias publicadas, clientes, receita mensal (soma das mensalidades dos clientes), o que fazer hoje e quantos leads há em cada fase.

**Captura de leads.** Duas fontes: Google Maps (captura do SuperCRM) e Lead Scraper (OpenStreetMap, com análise do site). Segmento, cidade, limite e histórico das capturas. Resultado repetido não duplica o lead; o novo entra com status Avaliar.

**Leads.** Todos os leads em kanban ou lista, com filtro por fase (preparo, venda, encerrados). Avaliação, criação do biolink, revisão e envio não são telas: são status. Clicar no lead abre a ficha, que mostra a ação do status atual:

| Status | Na ficha |
|---|---|
| Avaliar | Dados e links do lead; Aprovar ou Descartar (dá para voltar atrás) |
| Criar biolink | Questionário: nome, endereço e telefone para conferir, link do Maps, Instagram, outros links (botão para acrescentar) e anexos opcionais. Serviços, preços, logo, fotos e vídeos são buscados pela IA |
| Criando | Andamento, erro quando houver e tentar de novo |
| Revisar | Página em tamanho de celular, o que não foi achado ou foi suposto; Publicar, Pedir ajuste ou Descartar |
| Enviar prospecção | Mensagem 1 pronta; WhatsApp, Instagram (mensagem copiada para colar) e Enviei, que registra canal e data e é o que muda o status |
| Abordado em diante | Próxima ação, mensagem preenchida para copiar e histórico. Até a entrega 3, as respostas (mensagens 2 a 5) são enviadas à mão |

**Configurações.** Integrações, preços, textos das mensagens, o @ e o WhatsApp do dono.

**Integrações** (dentro de Configurações). O dono conecta as próprias contas e vê se cada uma está conectada.

- Instagram (entrega 2): o sistema abre uma janela de navegador separada, o dono faz login na página do Instagram, e a sessão fica salva numa pasta local fora do git. O sistema não vê nem guarda a senha.
- WhatsApp (entrega 3): QR Code pelo Evolution, como no SuperCRM.
- Outras redes entram quando forem necessárias.

## Identidade visual

Preto `#000000`, branco `#ffffff` e vermelho `#df2531`, com o vermelho também a 65% e 45% de transparência sobre preto. Títulos em Mokoto (arquivo fornecido pelo dono em `docs/design/fonts/`; sem ele, Michroma) e texto em Open Sans. Cartões de cantos grandes, sobrepostos em camadas no resumo do funil.

## Criação do biolink

O servidor local executa o Claude Code em segundo plano (`claude -p`) com a skill `biolink`, na raiz do projeto de prévias. Usa o plano do dono.

- Uma criação por vez, em fila. O CRM mostra o andamento, o erro quando houver e permite tentar de novo.
- A execução só grava nas pastas da barbearia e só usa os comandos necessários para montar, conferir e gerar vídeo. O conteúdo capturado da internet é tratado como dado, nunca como instrução.
- Um script fixo, sem IA, usa a sessão do Instagram para baixar bio, foto, publicações e vídeos do perfil para a pasta da barbearia. O Claude recebe só esses arquivos e usa um navegador limpo para o resto. Assim, texto de página de terceiro não consegue agir nas contas do dono.
- Se a leitura do perfil falhar, a criação para e pede os arquivos, em vez de inventar.
- Serviço ou preço não encontrado fica fora da página e aparece na revisão. Nada é inventado.
- A skill manda não usar número sem confirmação: métricas sem fonte ficam de fora.
- Vídeo é opcional. Sem vídeo, a página usa foto. Com vídeo, é editado com o EffectCraft.

## Publicação

O botão Publicar gera o site estático e envia para a hospedagem. A data de criação da prévia é renovada no dia em que o link for enviado, com nova publicação, para os 7 dias contarem do envio.

Hospedagem: Cloudflare Pages (escolha do builder; confirmar antes que os termos permitem uso comercial). Exige uma conta do dono.

## Riscos aceitos

- A skill `biolink` tem passos artesanais (assinatura traço a traço, conferência visual) e nunca foi testada rodando sozinha.
- Logo, fotos e vídeos são usados na prévia antes de autorização da barbearia, o que PROSPECCAO.md (seção 8) recomenda evitar. A prévia fica fora do Google e expira.
- Automatizar contas sem a API oficial contraria as regras do Instagram e do WhatsApp e pode bloquear a conta. O dono aceitou o risco.
- O script do Instagram pode quebrar quando o site mudar; nesse caso o dono anexa os arquivos até o conserto.

## Ordem de construção

1. **Teste antes de tudo:** criar o biolink de uma barbearia real (`mkbarbearia82`) com o Claude Code em segundo plano. Medir se termina sozinho, quanto demora, quanto consome e o que não consegue capturar. Se não funcionar, rever este design antes de continuar.
2. Entrega 1: cópia do SuperCRM, funil novo, avaliação.
3. Entrega 2: integração do Instagram, questionário, fila de criação, revisão, publicação, envio, Hoje.

## Abordagens consideradas

**Onde construir**

| Opção | Troca |
|---|---|
| Copiar o SuperCRM para cá (**escolhida**) | Aproveita o que funciona e preserva o Fórmula; duas cópias para manter |
| Adicionar dentro do SuperCRM | Um CRM só; dois funis nas mesmas telas |
| App novo em Next.js | Base mais nova; reescreve o que já funciona |

**Como criar a página**

| Opção | Troca |
|---|---|
| Skill `biolink` completa (**escolhida** para as primeiras 50) | Página caprichada; lenta, consome o plano, exige revisão |
| Prévia por modelo | Pronta em segundos; mais simples. Fica para depois |

**Como conectar as redes**

| Opção | Troca |
|---|---|
| Sessões do próprio dono, por navegador e QR Code (**escolhida**) | Sem app na Meta; pode quebrar e pode bloquear a conta |
| API oficial da Meta | Estável; exige app, página no Facebook e endereço público para receber mensagens |

## Custo

- Sessão do Instagram e Evolution: sem cobrança por mensagem.
- Criação do biolink: consome o plano do Claude. É o principal custo.
- Hospedagem: plano gratuito, a confirmar. Domínio próprio é opcional e pago.
- Respostas automáticas (entrega 3): exigem o computador ligado.

## Decisões que ficam com o builder

Formato dos dados, rotas, forma de chamar o Lead Scraper e comandos liberados para a execução em segundo plano.
