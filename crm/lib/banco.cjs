// Camada de dados no Supabase: leads, capturas e configuração.
// Recebe o cliente já criado (ver env.cjs) e não importa o supabase-js, para os testes
// usarem um cliente falso. Toda comunicação com o banco passa por aqui.
// O Lead em JS é camelCase; no banco é snake_case. Propriedade sem coluna vai para `extras`.

const fail = (status, message) => Object.assign(new Error(message), { status });

// Único lugar com o mapeamento [propriedade, coluna]. Mudou a migration, muda aqui.
const PARES_LEADS = [
  ['id', 'id'], ['nome', 'nome'], ['telefone', 'telefone'], ['telefoneChave', 'telefone_chave'],
  ['endereco', 'endereco'], ['site', 'site'], ['instagram', 'instagram'], ['linkMaps', 'link_maps'],
  ['origem', 'origem'], ['links', 'links'], ['avaliacoes', 'avaliacoes'], ['nota', 'nota'],
  ['capturadoEm', 'capturado_em'], ['identidades', 'identidades'], ['fontes', 'fontes'],
  ['status', 'status'], ['motivoPerda', 'motivo_perda'], ['entradaCents', 'entrada_cents'],
  ['mensalidadeCents', 'mensalidade_cents'], ['apresentadoEm', 'apresentado_em'],
  ['followups', 'followups'], ['notas', 'notas'], ['revisao', 'revisao'], ['historico', 'historico'],
  ['conferencia', 'conferencia'], ['slug', 'slug'], ['publicUrl', 'public_url'],
  ['excluido', 'excluido'], ['atualizadoEm', 'atualizado_em'],
];
const PARES_CAPTURAS = [
  ['id', 'id'], ['fonte', 'fonte'], ['consulta', 'consulta'], ['capturadoEm', 'capturado_em'],
  ['novos', 'novos'], ['repetidos', 'repetidos'],
];
const DATAS = new Set(['capturadoEm', 'apresentadoEm', 'atualizadoEm']);
// Colunas NOT NULL: sem valor, entra o padrão (cópia nova a cada uso).
const PADROES_LEADS = {
  links: () => [], identidades: () => [], fontes: () => [], status: () => 'avaliar',
  followups: () => [], notas: () => '', historico: () => [], excluido: () => false,
};
const PADROES_CAPTURAS = { novos: () => 0, repetidos: () => 0 };

// Colunas que o banco grava (a migration confere em banco.test.cjs).
const COLUNAS_LEADS = [...PARES_LEADS.map(([, coluna]) => coluna), 'extras'];
const COLUNAS_CAPTURAS = PARES_CAPTURAS.map(([, coluna]) => coluna);
const COLUNAS_CONFIG = ['id', 'dados', 'atualizado_em'];

const PROPRIEDADES_LEADS = new Set(PARES_LEADS.map(([propriedade]) => propriedade));
const TAMANHO_PAGINA = 1000; // max_rows padrão do Supabase; o projeto pode devolver menos por página.

// Data como ISO com Z. O Postgres guarda microssegundos e devolve "+00:00" (sem zeros à direita):
// por texto, "+00:00" vira "Z" e a fração é completada até ms, sem passar por Date, para não
// perder os microssegundos que o filtro de versão (atualizado_em) compara. Fora desse formato
// (outro fuso, sem fração de segundo...) cai no Date. Valor que não é data passa direto.
const ISO_UTC = /^(\d{4}-\d\d-\d\dT\d\d:\d\d:\d\d)(?:\.(\d+))?(?:Z|[+-]00(?::?00)?)$/;
function iso(valor) {
  if (valor == null) return null;
  const m = typeof valor === 'string' && valor.match(ISO_UTC);
  if (m) return `${m[1]}.${(m[2] ?? '').padEnd(3, '0')}Z`;
  const data = new Date(valor);
  return Number.isNaN(data.getTime()) ? valor : data.toISOString();
}

function paraLinha(objeto, pares, padroes) {
  const linha = {};
  for (const [propriedade, coluna] of pares) {
    let valor = objeto[propriedade];
    if (valor == null) valor = padroes[propriedade]?.() ?? null;
    linha[coluna] = DATAS.has(propriedade) ? iso(valor) : valor;
  }
  return linha;
}

function deLinha(linha, pares) {
  const objeto = {};
  for (const [propriedade, coluna] of pares) {
    objeto[propriedade] = DATAS.has(propriedade) ? iso(linha[coluna]) : linha[coluna];
  }
  return objeto;
}

function leadParaLinha(lead, atualizadoEm) {
  const linha = paraLinha({ ...lead, atualizadoEm }, PARES_LEADS, PADROES_LEADS);
  linha.extras = Object.fromEntries(Object.entries(lead).filter(([propriedade, valor]) =>
    !PROPRIEDADES_LEADS.has(propriedade) && valor !== undefined));
  return linha;
}

// Os campos de coluna vencem os extras, caso um extra tenha o mesmo nome.
const linhaParaLead = (linha) => ({ ...(linha.extras ?? {}), ...deLinha(linha, PARES_LEADS) });

// Executa a consulta e entrega `data`; qualquer erro do cliente vira 502 em português.
async function resultado(consulta) {
  let resposta;
  try {
    resposta = await consulta;
  } catch (erro) {
    resposta = { error: erro };
  }
  if (resposta.error) {
    const { code, message = resposta.error } = resposta.error;
    throw Object.assign(fail(502, `Não foi possível falar com o banco de dados: ${message}`), { codigo: code });
  }
  return resposta.data;
}

// O novo carimbo é sempre posterior ao anterior, mesmo com relógios diferentes entre PCs.
function carimbo(anterior) {
  let agora = Date.now();
  const antes = Date.parse(anterior);
  if (!Number.isNaN(antes) && agora <= antes) agora = antes + 1;
  return new Date(agora).toISOString();
}

function criarBanco(supabase) {
  async function lerTudo(tabela, ordenar) {
    const linhas = [];
    // Avança pelo que veio, não pelo que pediu: com max_rows menor que a página, nada se perde.
    for (let de = 0; ; ) {
      let consulta = supabase.from(tabela).select('*');
      for (const [coluna, ascendente] of ordenar) consulta = consulta.order(coluna, { ascending: ascendente });
      const pagina = await resultado(consulta.range(de, de + TAMANHO_PAGINA - 1));
      if (!pagina.length) return linhas;
      linhas.push(...pagina);
      de += pagina.length;
    }
  }

  return {
    async listarLeads() {
      return (await lerTudo('crm_leads', [['id', true]])).map(linhaParaLead);
    },

    // Um lead só (excluído também); null se não existe.
    async lerLead(id) {
      const linha = await resultado(supabase.from('crm_leads').select('*').eq('id', id).maybeSingle());
      return linha ? linhaParaLead(linha) : null;
    },

    async salvarLeads(leads) {
      if (!leads.length) return;
      const agora = new Date().toISOString();
      await resultado(supabase.from('crm_leads').upsert(leads.map((lead) => leadParaLinha(lead, agora)), { onConflict: 'id' }));
    },

    // Só grava se ninguém mudou o lead desde `versaoAnterior`; false = conflito (ou lead inexistente).
    async atualizarLead(lead, versaoAnterior) {
      const anterior = iso(versaoAnterior);
      const linha = leadParaLinha(lead, carimbo(anterior));
      const alteradas = await resultado(supabase.from('crm_leads').update(linha)
        .eq('id', lead.id).eq('atualizado_em', anterior).select());
      return alteradas.length === 1;
    },

    async listarCapturas() {
      const linhas = await lerTudo('crm_capturas', [['capturado_em', false], ['id', false]]);
      return linhas.map((linha) => deLinha(linha, PARES_CAPTURAS));
    },

    // false se o id já existe.
    async inserirCaptura(captura) {
      try {
        await resultado(supabase.from('crm_capturas').insert(paraLinha(captura, PARES_CAPTURAS, PADROES_CAPTURAS)));
        return true;
      } catch (erro) {
        if (erro.codigo === '23505') return false; // chave primária repetida
        throw erro;
      }
    },

    async lerConfig() {
      const linha = await resultado(supabase.from('crm_config').select('*').eq('id', 1).maybeSingle());
      return linha?.dados ?? null;
    },

    async gravarConfig(dados) {
      await resultado(supabase.from('crm_config').upsert(
        { id: 1, dados, atualizado_em: new Date().toISOString() }, { onConflict: 'id' }));
    },
  };
}

module.exports = { criarBanco, COLUNAS_LEADS, COLUNAS_CAPTURAS, COLUNAS_CONFIG };
