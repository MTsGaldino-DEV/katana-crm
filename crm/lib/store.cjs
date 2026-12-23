// Capturas, leads e status no Supabase (as consultas ficam em banco.cjs). Base: crm.cjs do MTsGaldino-SuperCRM.
// Nomes, endereços e links das capturas vêm da internet: aqui são só texto.
const { createHash, randomUUID } = require('node:crypto');
const { normalizePhone, tipoDeTelefone, linkDoWhatsapp } = require('./phone.cjs');
const { STATUSES, MOTIVOS } = require('./status.cjs');

const fail = (status, message) => Object.assign(new Error(message), { status });
const objeto = (valor) => Boolean(valor) && typeof valor === 'object' && !Array.isArray(valor);
const texto = (valor) => (typeof valor === 'string' && valor.trim() ? valor : null);
const textoValido = (valor, max) => typeof valor === 'string' && valor.length <= max && !/[\u0000-\u0008\u000b\u000c\u000e-\u001f]/.test(valor);
const rotulo = (id) => STATUSES.find((item) => item.id === id).label;

const novoRegistro = () => ({
  status: 'avaliar', motivoPerda: null, entradaCents: null, mensalidadeCents: null, apresentadoEm: null,
  followups: [], notas: '', revisao: null, historico: [],
});
const registroValido = (r) => objeto(r) && STATUSES.some((item) => item.id === r.status) &&
  typeof r.notas === 'string' && Array.isArray(r.historico) && Array.isArray(r.followups);

// Lugar ou cid do Maps; osm_url; senão a posição na captura.
function identidade(lead, capturaId, indice) {
  let chave = null;
  try {
    const url = new URL(lead.google_maps_url);
    if (url.protocol === 'https:' && /^(www\.|maps\.)?google\.com(\.br)?$/.test(url.hostname) && url.pathname.startsWith('/maps')) {
      const lugar = url.searchParams.get('query_place_id') || url.pathname.match(/!1s([^!/?]+)/)?.[1];
      const cid = url.searchParams.get('cid');
      if (lugar) chave = 'maps:place:' + decodeURIComponent(lugar);
      else if (cid && /^\d+$/.test(cid)) chave = 'maps:cid:' + cid;
    }
  } catch { /* Sem identificador Maps confiável. */ }
  chave ??= texto(lead.osm_url) ? 'osm:' + lead.osm_url : `capture:${capturaId}:${indice}`;
  return createHash('sha256').update(chave).digest('hex');
}

function instagramDe(site) {
  try {
    const url = new URL(site);
    if (/^https?:$/.test(url.protocol) && /^(www\.)?instagram\.com$/.test(url.hostname)) return site;
  } catch { /* Não é um endereço. */ }
  return null;
}

const inteiroOuNull = (valor) => (Number.isInteger(valor) && valor >= 0 ? valor : null);
const notaOuNull = (valor) => (typeof valor === 'number' && valor >= 0 && valor <= 5 ? valor : null);

function dadosDoLead(bruto, captura) {
  return {
    nome: texto(bruto.nome), telefone: texto(bruto.telefone), endereco: texto(bruto.endereco), site: texto(bruto.site),
    instagram: texto(bruto.instagram), linkMaps: texto(bruto.google_maps_url),
    avaliacoes: inteiroOuNull(bruto.avaliacoes), nota: notaOuNull(bruto.nota),
    links: Array.isArray(bruto.links) ? bruto.links.filter(texto) : [],
    origem: texto(bruto.origem) ?? (captura.fonte === 'osm' ? 'OpenStreetMap' : 'Google Maps'),
    capturadoEm: texto(bruto.capturado_em) ?? captura.capturadoEm,
  };
}

const CAMPOS_EDITAVEIS = ['nome', 'telefone', 'endereco', 'site', 'instagram', 'linkMaps', 'links', 'publicUrl'];
const linkValido = (valor) => textoValido(valor, 2000);
const dadosValidos = (dados) => objeto(dados) && Object.entries(dados).every(([campo, valor]) => CAMPOS_EDITAVEIS.includes(campo) &&
  (campo === 'links' ? Array.isArray(valor) && valor.length <= 20 && valor.every(linkValido)
    : campo === 'publicUrl' ? linkValido(valor) && /^https?:\/\/[^\s/]+/i.test(valor) : linkValido(valor)));

// Calculados na leitura a partir do telefone: nunca vão para o banco.
const DERIVADOS = ['telefoneTipo', 'whatsappLink'];
const TENTATIVAS = 5;

function semDerivados(lead) {
  const gravavel = { ...lead };
  for (const campo of DERIVADOS) delete gravavel[campo];
  return gravavel;
}

// O lead como a tela recebe. O Instagram tirado do site também é só leitura, como no arquivo.
function montar(gravado) {
  const lead = { ...novoRegistro(), ...gravado };
  lead.instagram ||= instagramDe(lead.site);
  lead.telefoneTipo = tipoDeTelefone(lead.telefone);
  lead.whatsappLink = linkDoWhatsapp(lead.telefone);
  return lead;
}

// Soma a um lead o que as capturas trouxeram dele (identidade, fonte, telefone, avaliação). Devolve se mudou algo.
function juntarNoLead(lead, passos, fonte) {
  let mudou = false;
  for (const { chave, telefone, avaliacoes, nota } of passos) {
    if (!lead.identidades.includes(chave)) {
      lead.identidades.push(chave);
      mudou = true;
    }
    if (!lead.fontes.includes(fonte)) {
      lead.fontes.push(fonte);
      mudou = true;
    }
    if (telefone && !lead.telefoneChave) {
      lead.telefoneChave = telefone;
      mudou = true;
    }
    // Avaliação nova vale sobre a antiga.
    if (avaliacoes !== null && (lead.avaliacoes !== avaliacoes || lead.nota !== nota)) {
      Object.assign(lead, { avaliacoes, nota });
      mudou = true;
    }
  }
  return mudou;
}

// Ordem de captura: o script do Maps grava um capturado_em por lead; no empate, o id.
const comparar = (a, b) => (a < b ? -1 : a > b ? 1 : 0);
const porCaptura = (a, b) => comparar(a.capturadoEm ?? '', b.capturadoEm ?? '') || comparar(a.id, b.id);

function createStore(banco, { precos }) {
  let fila = Promise.resolve();

  // Neste processo, uma gravação por vez. Entre computadores, quem protege é o compare-and-swap de update.
  function enfileirar(tarefa) {
    const feito = fila.then(tarefa);
    fila = feito.catch(() => {});
    return feito;
  }

  // A lista lê a tabela inteira; operações de um lead só leem aquele lead (banco.lerLead).
  const lerLeads = async () => (await banco.listarLeads()).sort(porCaptura);

  async function listLeads() {
    await fila;
    return { leads: (await lerLeads()).filter((lead) => !lead.excluido).map(montar), warnings: [] };
  }

  async function getLead(id) {
    await fila;
    const lead = await banco.lerLead(id);
    if (!lead || lead.excluido) throw fail(404, 'Lead não encontrado.');
    return montar(lead);
  }

  // Lê o lead, aplica `mudar` e só grava se ninguém mudou o lead desde a leitura. Se outro
  // computador gravou antes, relê e aplica `mudar` de novo, sobre o que ele gravou.
  function update(id, mudar) {
    return enfileirar(async () => {
      for (let tentativa = 0; tentativa < TENTATIVAS; tentativa++) {
        const gravado = await banco.lerLead(id);
        if (!gravado) throw fail(404, 'Lead não encontrado.');
        const antes = semDerivados(gravado);
        const lead = structuredClone(antes);
        mudar(lead);
        const depois = { ...semDerivados(lead), id };
        if (!registroValido(depois)) throw new Error('Alteração inválida: nada foi gravado.');
        if (JSON.stringify(depois) === JSON.stringify(antes)) return montar(antes);
        if (await banco.atualizarLead(depois, gravado.atualizadoEm)) return montar(depois);
      }
      throw fail(409, 'Esta ficha mudou em outro computador. Tente de novo.');
    });
  }

  // ponytail: exclusão só esconde (excluido:true); o lead fica no banco e recapturar não o traz de volta.
  const excluir = (id) => update(id, (registro) => { registro.excluido = true; });

  const anotar = (registro, tipo, descricao, extra) =>
    registro.historico.push({ em: new Date().toISOString(), tipo, texto: descricao, ...extra });

  // `se`: só muda se o status gravado ainda for este (decisão tomada sobre uma leitura antiga, p.ex.
  // depois de minutos de publicação: o outro computador pode ter mudado o lead nesse meio).
  async function setStatus(id, status, { motivo, sistema = false, se } = {}) {
    if (!STATUSES.some((item) => item.id === status)) throw fail(400, 'Status inválido.');
    if (status === 'criando' && !sistema) throw fail(400, 'O status Criando é marcado pelo sistema.');
    if (status === 'perdido' && !MOTIVOS.includes(motivo)) throw fail(400, 'Informe o motivo da perda.');
    const motivoPerda = status === 'perdido' ? motivo : null;
    const valores = status === 'cliente' ? await precos() : null;
    return update(id, (registro) => {
      if (se !== undefined && registro.status !== se) return;
      if (registro.status === status && registro.motivoPerda === motivoPerda) return;
      anotar(registro, 'status', `Status alterado de ${rotulo(registro.status)} para ${rotulo(status)}.`, { de: registro.status, para: status });
      registro.status = status;
      registro.motivoPerda = motivoPerda;
      if (status === 'apresentado') registro.apresentadoEm = new Date().toISOString();
      if (valores) Object.assign(registro, { entradaCents: valores.entradaCents, mensalidadeCents: valores.mensalidadeCents });
    });
  }

  async function patchLead(id, corpo) {
    if (!objeto(corpo) || Object.keys(corpo).some((campo) => !['notas', 'revisao', 'dados'].includes(campo)) ||
      corpo.notas === undefined && corpo.dados === undefined) throw fail(400, 'Envie observações ou dados do lead.');
    const { notas, revisao, dados } = corpo;
    if (notas !== undefined && !textoValido(notas, 20000)) throw fail(400, 'As observações devem conter até 20.000 caracteres.');
    if (dados !== undefined && !dadosValidos(dados)) throw fail(400, 'Dados do lead inválidos.');
    return update(id, (registro) => {
      // A revisão muda só com as observações, para outra alteração não invalidar o que está sendo digitado.
      if (notas !== undefined) {
        if (revisao !== registro.revisao) throw fail(409, 'Esta ficha mudou em outra aba. Recarregue os dados antes de salvar as observações.');
        if (notas !== registro.notas) {
          registro.notas = notas;
          registro.revisao = randomUUID();
          anotar(registro, 'nota', 'Observações atualizadas.');
        }
      }
      if (dados !== undefined) {
        Object.assign(registro, dados);
        anotar(registro, 'dados', 'Dados do lead atualizados.');
      }
    });
  }

  // Lead que já existia: só grava se ninguém mudou o lead desde a leitura, para a captura não apagar
  // status ou observações que outro computador gravou. Se mudou, relê e junta de novo sobre o que está lá.
  async function gravarJuncao(lido, passos, fonte) {
    let lead = lido; // já com a junção aplicada na memória
    for (let tentativa = 0; tentativa < TENTATIVAS; tentativa++) {
      if (await banco.atualizarLead(semDerivados(lead), lead.atualizadoEm)) return;
      lead = await banco.lerLead(lido.id);
      if (!lead) return; // apagado por fora do CRM: nada onde juntar
      if (!juntarNoLead(lead, passos, fonte)) return; // o outro computador já gravou tudo isto
    }
    throw fail(409, 'Esta ficha mudou em outro computador. Tente de novo.');
  }

  // Grava a captura e junta os leads aqui, na gravação: mesma identidade, ou mesmo telefone vindo
  // de outra fonte, é o mesmo lead. Excluídos entram na busca, para recapturar não trazê-los de volta.
  // O id do lead fica fixo na criação: capturas fora de ordem não trocam o id de quem já tem status.
  async function saveCapture(capture, { id } = {}) {
    const fonte = objeto(capture) ? capture.fonte ?? 'maps' : null;
    if (!['maps', 'osm'].includes(fonte) || !Array.isArray(capture.leads)) throw fail(400, 'Captura inválida.');
    if (id !== undefined && !(texto(id) && textoValido(id, 200))) throw fail(400, 'Captura inválida.');
    return enfileirar(async () => {
      const gravadas = new Set((await banco.listarCapturas()).map((captura) => captura.id));
      if (id !== undefined && gravadas.has(id)) throw fail(409, 'Esta captura já foi gravada.');
      let quando = Date.now();
      const idNovo = () => `${fonte}-${new Date(quando).toISOString().replace(/[:.]/g, '-')}`;
      let capturaId = id;
      if (capturaId === undefined) {
        while (gravadas.has(idNovo())) quando++;
        capturaId = idNovo();
      }
      let instante = Date.parse(capture.capturado_em ?? capture.leads[0]?.capturado_em);
      if (!Number.isFinite(instante)) instante = Date.now();
      const capturadoEm = new Date(instante).toISOString();

      const porIdentidade = new Map(), porTelefone = new Map();
      const criados = new Set(), juncoes = new Map(); // lead existente → o que esta captura trouxe dele
      const indexarTelefone = (telefone, lead) => {
        const lista = porTelefone.get(telefone) ?? [];
        if (!lista.includes(lead)) porTelefone.set(telefone, [...lista, lead]);
      };
      for (const lead of await lerLeads()) {
        for (const chave of [lead.id, ...lead.identidades]) if (!porIdentidade.has(chave)) porIdentidade.set(chave, lead);
        if (lead.telefoneChave) indexarTelefone(lead.telefoneChave, lead);
      }

      // Cada lead bruto conta uma vez aqui, como novo ou repetido, mesmo que a gravação tente de novo.
      let novos = 0, repetidos = 0;
      capture.leads.forEach((bruto, indice) => {
        if (!objeto(bruto)) return;
        const chave = identidade(bruto, capturaId, indice);
        const telefone = normalizePhone(bruto.telefone);
        let lead = porIdentidade.get(chave) ?? (telefone ? porTelefone.get(telefone)?.find((outro) => !outro.fontes.includes(fonte)) : undefined);
        if (lead) repetidos++;
        else {
          novos++;
          const dados = dadosDoLead(bruto, { fonte, capturadoEm });
          // A coluna é de data: texto que não é data vira a data da captura.
          if (!Number.isFinite(Date.parse(dados.capturadoEm))) dados.capturadoEm = capturadoEm;
          lead = { ...dados, ...novoRegistro(), id: chave, identidades: [], fontes: [], telefoneChave: telefone, excluido: false };
          criados.add(lead);
        }
        if (!porIdentidade.has(chave)) porIdentidade.set(chave, lead);
        if (telefone) indexarTelefone(telefone, lead);
        // A junção vale já na memória, para os próximos leads desta captura casarem certo.
        const passo = { chave, telefone, avaliacoes: inteiroOuNull(bruto.avaliacoes), nota: notaOuNull(bruto.nota) };
        const mudou = juntarNoLead(lead, [passo], fonte);
        if (!criados.has(lead)) {
          const juncao = juncoes.get(lead) ?? { passos: [], mudou: false };
          juncao.passos.push(passo);
          juncao.mudou ||= mudou;
          juncoes.set(lead, juncao);
        }
      });

      // Leads antes da captura: se algo falhar no meio, a captura não entra e gravar de novo só
      // repete a junção. Novos numa gravação só; existentes um a um, com compare-and-swap.
      if (criados.size) await banco.salvarLeads([...criados].map(semDerivados));
      for (const [lido, { passos, mudou }] of juncoes) if (mudou) await gravarJuncao(lido, passos, fonte);
      const resumo = { fonte, consulta: texto(capture.consulta) ?? 'Captura', capturadoEm, novos, repetidos };
      while (!(await banco.inserirCaptura({ id: capturaId, ...resumo }))) {
        // Outro computador gravou o mesmo id entre a leitura e agora.
        if (id !== undefined) throw fail(409, 'Esta captura já foi gravada.');
        quando++;
        capturaId = idNovo();
      }
      return capturaId;
    });
  }

  // Lead digitado à mão: vira uma captura de um lead só (origem Manual), igual às demais.
  async function criarLead(corpo) {
    const entrada = objeto(corpo) ? corpo : {};
    const limpo = Object.fromEntries(['nome', 'telefone', 'endereco', 'site', 'instagram', 'google_maps_url']
      .map((campo) => [campo, typeof entrada[campo] === 'string' ? entrada[campo].trim() : '']));
    if (!limpo.nome) throw fail(400, 'Informe o nome do lead.');
    for (const [campo, valor] of Object.entries(limpo)) if (!textoValido(valor, campo === 'nome' ? 200 : 2000)) throw fail(400, 'Dados do lead inválidos.');
    const arroba = limpo.instagram.match(/^@?([\w.]{1,30})$/);
    if (arroba) limpo.instagram = `https://www.instagram.com/${arroba[1]}/`;
    for (const campo of ['site', 'instagram', 'google_maps_url']) {
      if (limpo[campo] && !/^https?:\/\/[^\s/]+/i.test(limpo[campo])) throw fail(400, `O link de ${campo === 'site' ? 'site' : campo === 'instagram' ? 'Instagram' : 'Google Maps'} precisa começar com http:// ou https://.`);
    }
    if (entrada.links !== undefined && !Array.isArray(entrada.links)) throw fail(400, 'Os links devem ser uma lista.');
    const links = (entrada.links ?? []).map((l) => (typeof l === 'string' ? l.trim() : l)).filter((l) => l !== '');
    if (links.length > 20 || !links.every((l) => linkValido(l) && /^https?:\/\/[^\s/]+/i.test(l))) throw fail(400, 'Os links devem começar com http:// ou https:// (até 20).');
    const bruto = { ...Object.fromEntries(Object.entries(limpo).filter(([, valor]) => valor)), ...(links.length && { links: [...new Set(links)] }), origem: 'Manual', capturado_em: new Date().toISOString() };
    const telefone = normalizePhone(bruto.telefone);
    const { leads } = await listLeads();
    const idMaps = bruto.google_maps_url && identidade(bruto, '', 0);
    if (leads.some((lead) => lead.id === idMaps || telefone && normalizePhone(lead.telefone) === telefone)) {
      throw fail(409, 'Já existe um lead com esse telefone ou esse link do Maps.');
    }
    const capturaId = await saveCapture({ consulta: 'Lead manual', leads: [bruto] });
    const chave = identidade(bruto, capturaId, 0);
    const lead = (await listLeads()).leads.find((item) => item.identidades.includes(chave));
    if (!lead) throw fail(404, 'Lead não encontrado.');
    return lead;
  }

  return {
    criarLead,
    async listCaptures() {
      await fila;
      return { captures: await banco.listarCapturas(), warnings: [] };
    },
    saveCapture, listLeads, getLead, setStatus, patchLead, update, excluir,
  };
}

module.exports = { createStore, instagramDe };
