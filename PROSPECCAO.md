# CRM pessoal: prospecção de páginas de link da bio para barbearias

Documento autossuficiente para construir o CRM em outro projeto. Reúne o que foi decidido em 14/12/2026. O que aparece como **sugestão** ainda não foi decidido.

## 1. Negócio

Eu vendo páginas de link da bio para barbearias: serviços, preços e botão para o cliente agendar. Antes de falar de preço, crio uma prévia com os dados da barbearia e mando o link pelo direct do Instagram.

| Item | Definição |
|---|---|
| Preço | R$ 197 de entrada + R$ 29,90 por mês. É preço de teste: deve ser configurável |
| Prazo | Página pronta para colocar na bio em até 24h |
| Alterações | Ilimitadas no início. Não citar limite nem hospedagem nas mensagens |
| Canal | Direct do Instagram. WhatsApp só depois de a pessoa aceitar o preço |
| Tom | Informal, mensagens curtas, sem me apresentar pelo nome |

## 2. Quem abordar

- Barbearia que posta no Instagram toda semana.
- Bio só com WhatsApp, Linktree ou sem link.
- Boa nota no Google e movimento.
- Vende plano mensal ou vários serviços.

Uma cidade por vez. Perfil parado fica de fora.

## 3. Funil

### Etapas do lead

| Etapa | Entra quando | Próxima ação | Passa para |
|---|---|---|---|
| `preparar` | Lead cadastrado | Seguir, curtir uns posts, criar a prévia | `pronto` |
| `pronto` | Prévia publicada | Enviar mensagem 1 | `abordado` |
| `abordado` | Mensagem 1 enviada | Esperar resposta | `apresentado` |
| `apresentado` | Mensagem 2 enviada | Esperar o toque no botão. Follow-ups nos dias 2, 5 e 7 | `pediu_preco` |
| `pediu_preco` | Perguntou quanto custa | Enviar mensagens 3 e 4 | `aceitou` |
| `aceitou` | Topou o preço | Enviar mensagem 5, fechar no WhatsApp, receber o Pix | `cliente` |
| `cliente` | Pagou a entrada | Publicar em até 24h, ajudar a pôr na bio, cobrar a mensalidade, pedir depoimento e indicação | `cancelado` |
| `perdido` | Recusou ou passou o dia 7 sem resposta | Nenhuma. Registrar o motivo | |
| `cancelado` | Parou de pagar ou pediu para sair | Tirar a página do ar (sugestão) | |

Os dias 2, 5 e 7 contam a partir do envio da mensagem 2. A prévia expira 7 dias depois da data de criação dela, então crie ou redate a prévia no dia do envio.

### Modelos de mensagem

Guardar no CRM como texto editável. Variáveis: `{nome}`, `{link_previa}`, `{link_whatsapp}`, `{entrada}`, `{mensalidade}`.

**1. Abertura**
> Opa, {nome}! Tudo bem?

**2. Apresentação**
> Que bom! Faço páginas de link da bio para barbearias. Curti o trabalho de vocês e criei uma prévia com serviços, preços e botão para o cliente agendar direto.
>
> Dá uma olhada: {link_previa}

Na versão automatizada, trocar a última linha por dois botões: **[Ver prévia]** e **[Curti, quanto me custaria?]**.

**3. Antes do preço**
> Que bom que curtiu, mano! Isso é só uma prévia, depois a gente alinha o que você quiser mudar.

**4. Preço**
> Fica R$ {entrada} + R$ {mensalidade} por mês, e te entrego pronta pra colocar na bio em até 24h. Bora fechar?

**5. Fechamento**
> Fechou! Me chama aqui no WhatsApp ou me passa o seu para alinhar os detalhes e o pagamento?
>
> {link_whatsapp}

`{link_whatsapp}`: `https://wa.me/55DDDNUMERO?text=Fechou%2C%20quero%20minha%20p%C3%A1gina`

**Follow-up, dia 2**
> Conseguiu dar uma olhada?

**Follow-up, dia 5**
> Quer que eu mude alguma coisa na prévia?

**Follow-up, dia 7**
> Vou tirar a prévia do ar hoje. Se quiser manter, é só me chamar.

Depois do dia 7, parar.

## 4. Dados (sugestão)

**Lead**

| Campo | Observação |
|---|---|
| `instagram` | @ sem o "@", único. É também o endereço da prévia |
| `nome_barbearia`, `responsavel`, `cidade`, `endereco` | |
| `link_atual_bio` | nenhum, WhatsApp, Linktree, outro |
| `etapa` | valores da tabela do funil |
| `proxima_acao`, `proxima_acao_em` | alimentam a tela do dia |
| `previa_url`, `previa_criada_em` | |
| `cor_marca`, `foto_url`, `servicos` (nome e preço) | para montar a prévia |
| `whatsapp` | só depois de aceitar |
| `valor_entrada`, `valor_mensalidade` | o que foi ofertado a este lead |
| `motivo_perda` | preço, mensalidade, já tem solução, sem resposta, outro |

**Interação:** lead, data, canal (direct ou WhatsApp), direção (enviada ou recebida), modelo usado, texto.

**Cobrança:** lead, tipo (entrada ou mensalidade), valor, vencimento, data do pagamento.

## 5. Telas e números (sugestão)

1. **Hoje:** leads com `proxima_acao_em` até hoje, com botão para copiar a mensagem já preenchida e abrir o direct (`https://ig.me/m/usuario`).
2. **Funil:** leads por etapa.
3. **Ficha do lead:** dados, histórico e mudança de etapa.
4. **Financeiro:** entradas recebidas, receita mensal recorrente e mensalidades atrasadas.
5. **Resultados:** conversão entre etapas e motivos de perda.

### O que os números dizem

| Onde trava | O que revisar |
|---|---|
| Não responde a mensagem 1 | Meu perfil ou a escolha da barbearia |
| Não abre o link | Mensagem 2 |
| Abre e não toca no botão | A prévia |
| Pede o preço e não fecha | A oferta |

Preço, depois de umas 10 pessoas perguntarem o valor:

- mais da metade fecha: subir a entrada para R$ 297;
- de 2 a 5 em cada 10: manter;
- menos de 2: perguntar o que travou antes de baixar.

Mudar uma coisa por vez. Medir "abriu o link" exige uma ferramenta de métricas na prévia, que ainda não existe.

## 6. Automação

### Fases (sugestão)

1. **Sem integração:** o CRM organiza, lembra e preenche as mensagens. Eu envio à mão. Testar com 20 leads.
2. **Respostas automáticas:** depois que a pessoa responde, o sistema manda apresentação, preço e link do WhatsApp.
3. **Entrada automática:** anúncio que abre o direct ou "comente QUERO" num post, para o cliente começar a conversa.

### Regras da Instagram Platform

Conferidas na documentação da Meta em 14/12/2026. Conferir de novo antes de construir.

- A API só manda mensagem a quem escreveu para a conta primeiro. **A abertura fria não pode ser automatizada pela via oficial.**
- A janela padrão de resposta é de 24h. **Os follow-ups dos dias 2, 5 e 7 são manuais.**
- O modelo de botões aceita texto de até 640 caracteres e de 1 a 3 botões (abrir link ou responder dentro do direct).
- Exige conta profissional.
- Não usar robô não oficial: o risco é perder o perfil onde a venda acontece.
- A automação só responde a leads do CRM, nunca a qualquer mensagem que chegar.
- Pergunta fora do fluxo pausa a automação e me avisa.

### A verificar

- Links `ig.me` aceitam o parâmetro `ref`, que informa de onde a pessoa veio. Com `https://ig.me/m/usuario?ref={instagram_do_lead}` no botão da prévia, o sistema pode saber quem tocou. Não implementado nem testado.
- Se uma ferramenta pronta (como o ManyChat) atende o fluxo ou se compensa integrar direto. Planos e preços não foram conferidos.

## 7. Ligação com o projeto de prévias

As prévias são um projeto separado, já construído: `barbershop_previas` (site estático em Next.js). Cada prévia é um item em `lib/previas.ts`:

```ts
{
  slug: string;        // @ da barbearia; a prévia fica em /<slug>
  nome: string;
  cidade: string;
  criada: string;      // AAAA-MM-DD; expira 7 dias depois
  cor: string;         // hex
  instagram: string;
  endereco?: string;
  foto?: string;       // "/fotos/arquivo.jpg"
  servicos: { nome: string; preco?: number }[];
}
```

Sugestão: o CRM gera esse item a partir da ficha do lead, para eu não digitar duas vezes.

A prévia fica fora do Google, tem botões de agendar e WhatsApp travados e um botão fixo "Curti, quanto me custaria?", que copia a frase e abre meu direct.

## 8. Cuidados e pendências

- Logo e fotos da barbearia só com autorização.
- Enviar poucas mensagens por dia, à mão, na fase 1.
- Hospedagem precisa permitir uso comercial (o plano gratuito da Vercel não permite).
- [ ] Colocar meu @ em `lib/previas.ts` (hoje está `SEU_ARROBA`).
- [ ] Publicar as prévias e definir `NEXT_PUBLIC_SITE_URL`.
- [ ] Testar no celular, dentro do Instagram, o botão de interesse e o cartão do link.
- [ ] Definir a forma de cobrança da mensalidade.
- [ ] Definir o que fazer quando o lead pede o preço e some.
- [ ] Pedir ao Junior autorização para usar a página dele como exemplo, depoimento e indicações.
