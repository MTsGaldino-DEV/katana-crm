# Katana CRM no Supabase — desenho

Aprovado por Matheus em 22/12/2026.

## Por quê

Os leads, status e histórico ficam em `crm/data/`, fora do git. Cada PC tem a
sua cópia: os status mudados num PC (8 em Preparar, 2 em Subir na vercel) não
aparecem no outro. Matheus sempre usa o CRM com internet. Com os dados num banco
único, qualquer PC vê e grava a mesma coisa.

## Objetivo e limites

- **Objetivo:** leads, status, histórico, capturas e configuração num projeto
  Supabase só do Katana, no mesmo padrão do GIRO e do Visão de Dono (uma
  tabela por tipo de coisa, status como coluna, `supabase-js`, migrations `.sql`
  rodadas à mão).
- **Fora do escopo:** anexos e vídeos (a criação passa a ser manual por
  enquanto), sincronizar as páginas geradas (`app/<slug>/` segue pelo git),
  login de usuário, uso pelo celular.
- **Não pode:** perder ou embaralhar os status já gravados, nem expor a chave
  do banco ao navegador.

## Abordagens consideradas

1. **Pasta sincronizada (OneDrive)** — menos código, mas dois PCs gravando ao
   mesmo tempo corrompem o JSON. Descartada.
2. **Dados versionados no git** — põe telefone e endereço de terceiros no
   repositório e gera conflito no `stages.json`. Descartada.
3. **Supabase, no padrão dos outros sistemas** — escolhida por Matheus.

## Desenho

- **Projeto:** novo, só para o Katana.
- **`supabase/migrations/0001_crm.sql`:**
  - `crm_leads`: `id` (o hash de identidade de hoje, para a importação casar),
    dados do lead (nome, telefone, endereço, site, instagram, link do Maps,
    links, avaliações, nota, origem, capturado em), `status` com CHECK das
    etapas de `crm/lib/status.cjs`, motivo da perda, valores, apresentado em,
    follow-ups, notas, `revisao`, `historico` (jsonb), conferência (jsonb),
    slug, `public_url`, excluído e `atualizado_em`.
  - `crm_capturas`: id, fonte, consulta, capturado em, novos, repetidos.
  - `crm_config`: uma linha com o objeto de configuração (jsonb).
  - RLS ligada sem política: só a chave de serviço acessa.
- **`crm/lib/store.cjs` e `crm/lib/config.cjs`** mantêm as funções de hoje e
  passam a ler e gravar no Supabase. A junção de capturas acontece na gravação
  (mesma identidade ou mesmo telefone de outra fonte é o mesmo lead), não a cada
  leitura. O resto do CRM não muda.
- **Chave:** `NEXT_PUBLIC_SUPABASE_URL` e `SUPABASE_SECRET_KEY` (nomes do painel
  novo do Supabase; `SUPABASE_URL` e `SUPABASE_SERVICE_ROLE_KEY` também valem) no
  `.env` da raiz ou em `crm/.env`, fora do git, com `crm/.env.example` versionado.
  A chave publicável não é usada pelo servidor. O servidor segue só em `127.0.0.1`.
- **Dois PCs ao mesmo tempo:** cada alteração de lead só grava se `atualizado_em`
  ainda é o que foi lido (compare-and-swap); se mudou, relê e reaplica, até 5
  vezes. Colunas extras de apoio à junção: `identidades`, `fontes`,
  `telefone_chave`; campos do registro sem coluna própria ficam em `extras` (jsonb).
- **Importação:** `crm/scripts/importar-supabase.cjs` sobe o `crm/data/` de um
  PC. Roda neste PC agora e no outro quando houver acesso. Lead que já existe no
  banco: fica a versão com a última entrada de histórico mais recente.
- **Continua local:** `fila.json` (é o que este PC está rodando), sessões do
  WhatsApp e Instagram (`%LOCALAPPDATA%\prospec-crm`).
- **Testes:** cliente Supabase simulado em memória; nenhum teste usa a rede.

## Fica com quem constrói

Nomes exatos das colunas, índices, formato do cliente simulado e a ordem das
tarefas.

## Implementação (notas de 22/12/2026)

O desenho acima foi seguido. O que a implementação acrescentou:

- **`0002_privilegios.sql`:** `GRANT select, insert, update, delete` nas três
  tabelas só para o papel `service_role`. Projetos novos do Supabase não dão essa
  permissão automaticamente a tabelas criadas por SQL; sem ela a chave secreta
  falha com 42501. `anon` e `authenticated` não ganham nada. Verificado: a chave
  publicável é negada com 42501.
- **Colunas de apoio em `crm_leads`:** `identidades` e `fontes` (arrays),
  `telefone_chave` (índice para a junção por telefone) e `extras` (jsonb, campos
  do registro sem coluna própria). `telefoneTipo` e `whatsappLink` são derivados
  e não são gravados.
- **`saveCapture`:** a junção acontece na gravação. Leads já existentes são
  gravados com compare-and-swap (`atualizarLead` com o `atualizado_em` lido), só
  quando a junção mudou algo; em conflito relê e refaz, até 5 vezes, depois erro
  409. Leads novos entram num único upsert. A captura como um todo **não é
  atômica**: um erro no meio pode deixar parte dos leads gravada.
- **Captura repetida:** `saveCapture` com um id de captura que já existe
  responde 409 antes de tocar nos leads; a importação consulta as capturas do
  banco e pula as que já estão lá.
- **Datas inválidas:** a data de captura de um lead que não for válida é
  substituída pela data da captura.
- **Config:** `crm_config` é "última gravação vence" (sem compare-and-swap); muda
  raramente.
