// Capturas, leads e status em JSON. Base: crm.cjs do MTsGaldino-SuperCRM.
// Nomes, endereços e links das capturas vêm da internet: aqui são só texto.
const fs = require('node:fs/promises');
const path = require('node:path');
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

function createStore(dataDir, { precos }) {
  const dirCapturas = path.join(dataDir, 'capturas');
  const dirCrm = path.join(dirCapturas, '.crm');
  const arquivoStatus = path.join(dirCrm, 'stages.json');
  let fila = Promise.resolve();

  async function lerRegistros() {
    let conteudo;
    try { conteudo = await fs.readFile(arquivoStatus, 'utf8'); }
    catch (erro) { if (erro.code === 'ENOENT') return {}; throw erro; }
    let registros;
    try { registros = JSON.parse(conteudo); } catch { /* tratado abaixo */ }
    if (!objeto(registros) || !Object.entries(registros).every(([id, r]) => /^[a-f0-9]{64}$/.test(id) && registroValido(r))) {
      throw fail(422, 'O arquivo de status está inválido e foi preservado. Restaure o backup antes de continuar.');
    }
    return registros;
  }

  async function gravarRegistros(registros) {
    await fs.mkdir(dirCrm, { recursive: true });
    const temporario = path.join(dirCrm, `stages-${randomUUID()}.tmp`);
    try {
      await fs.writeFile(temporario, JSON.stringify(registros, null, 2) + '\n', { flag: 'wx' });
      await fs.rename(temporario, arquivoStatus);
    } finally { await fs.rm(temporario, { force: true }); }
  }

  // ponytail: relê todas as capturas a cada chamada; guardar em memória se a lista ficar lenta.
  async function lerCapturas() {
    const arquivos = await fs.readdir(dirCapturas).catch((erro) => { if (erro.code === 'ENOENT') return []; throw erro; });
    const capturas = [], warnings = [];
    for (const arquivo of arquivos.filter((nome) => nome.endsWith('.json'))) {
      try {
        const caminho = path.join(dirCapturas, arquivo);
        const data = JSON.parse(await fs.readFile(caminho, 'utf8'));
        if (!Array.isArray(data?.leads)) throw new Error('sem leads');
        let quando = Date.parse(data.capturado_em ?? data.leads[0]?.capturado_em);
        if (!Number.isFinite(quando)) quando = (await fs.stat(caminho)).mtimeMs;
        capturas.push({
          id: arquivo.slice(0, -5), fonte: texto(data.fonte) ?? 'maps', consulta: texto(data.consulta) ?? 'Captura',
          capturadoEm: new Date(quando).toISOString(), leads: data.leads,
        });
      } catch {
        warnings.push(`Não foi possível ler ${arquivo}. O arquivo foi preservado.`);
      }
    }
    // Da mais antiga para a mais nova: vale o primeiro capturado.
    capturas.sort((a, b) => a.capturadoEm.localeCompare(b.capturadoEm) || a.id.localeCompare(b.id));
    return { capturas, warnings };
  }

  // Junta as capturas: mesma identidade, ou mesmo telefone vindo de outra fonte, é o mesmo lead.
  async function juntar() {
    const { capturas, warnings } = await lerCapturas();
    const porIdentidade = new Map(), porTelefone = new Map(), leads = [], resumo = [];
    for (const captura of capturas) {
      let novos = 0, repetidos = 0;
      captura.leads.forEach((bruto, indice) => {
        if (!objeto(bruto)) return;
        const chave = identidade(bruto, captura.id, indice);
        const telefone = normalizePhone(bruto.telefone);
        const mesmoTelefone = porTelefone.get(telefone) ?? [];
        let lead = porIdentidade.get(chave) ?? mesmoTelefone.find((outro) => !outro.fontes.has(captura.fonte));
        if (lead) repetidos++;
        else {
          novos++;
          lead = { ids: [], fontes: new Set(), dados: dadosDoLead(bruto, captura) };
          leads.push(lead);
        }
        if (!porIdentidade.has(chave)) {
          porIdentidade.set(chave, lead);
          lead.ids.push(chave);
        }
        lead.fontes.add(captura.fonte);
        // As capturas vêm da mais antiga para a mais nova: avaliação nova vale sobre a antiga.
        const avaliacoes = inteiroOuNull(bruto.avaliacoes);
        if (avaliacoes !== null) Object.assign(lead.dados, { avaliacoes, nota: notaOuNull(bruto.nota) });
        if (telefone && !mesmoTelefone.includes(lead)) porTelefone.set(telefone, [...mesmoTelefone, lead]);
      });
      const { id, fonte, consulta, capturadoEm } = captura;
      resumo.push({ id, fonte, consulta, capturadoEm, novos, repetidos });
    }
    return { leads, captures: resumo.reverse(), warnings };
  }

  function montar({ ids, dados }, registros) {
    // Se uma captura mais antiga aparecer depois, o id continua o que já tem status gravado.
    const id = ids.find((item) => Object.hasOwn(registros, item)) ?? ids[0];
    const lead = { ...dados, ...novoRegistro(), ...registros[id], id };
    lead.instagram ||= instagramDe(lead.site);
    lead.telefoneTipo = tipoDeTelefone(lead.telefone);
    lead.whatsappLink = linkDoWhatsapp(lead.telefone);
    return lead;
  }

  async function listLeads() {
    await fila;
    const registros = await lerRegistros();
    const { leads, warnings } = await juntar();
    return { leads: leads.map((lead) => montar(lead, registros)).filter((lead) => !lead.excluido), warnings };
  }

  async function getLead(id) {
    const lead = (await listLeads()).leads.find((item) => item.id === id);
    if (!lead) throw fail(404, 'Lead não encontrado.');
    return lead;
  }

  // Toda alteração passa por esta fila: lê, muda e grava sem outra no meio.
  function update(id, mudar) {
    const salvar = fila.then(async () => {
      const registros = await lerRegistros();
      const { leads } = await juntar();
      const lead = leads.find((item) => montar(item, registros).id === id);
      if (!lead) throw fail(404, 'Lead não encontrado.');
      const registro = registros[id] ?? novoRegistro();
      mudar(registro);
      if (!registroValido(registro)) throw new Error('Alteração inválida: nada foi gravado.');
      registros[id] = registro;
      await gravarRegistros(registros);
      return montar(lead, registros);
    });
    fila = salvar.catch(() => {});
    return salvar;
  }

  // ponytail: exclusão só esconde (excluido:true); a captura e os anexos ficam em disco, e recapturar não traz o lead de volta.
  const excluir = (id) => update(id, (registro) => { registro.excluido = true; });

  const anotar = (registro, tipo, descricao, extra) =>
    registro.historico.push({ em: new Date().toISOString(), tipo, texto: descricao, ...extra });

  async function setStatus(id, status, { motivo, sistema = false } = {}) {
    if (!STATUSES.some((item) => item.id === status)) throw fail(400, 'Status inválido.');
    if (status === 'criando' && !sistema) throw fail(400, 'O status Criando é marcado pelo sistema.');
    if (status === 'perdido' && !MOTIVOS.includes(motivo)) throw fail(400, 'Informe o motivo da perda.');
    const motivoPerda = status === 'perdido' ? motivo : null;
    const valores = status === 'cliente' ? await precos() : null;
    return update(id, (registro) => {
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

  async function saveCapture(capture) {
    const fonte = objeto(capture) ? capture.fonte ?? 'maps' : null;
    if (!['maps', 'osm'].includes(fonte) || !Array.isArray(capture.leads)) throw fail(400, 'Captura inválida.');
    await fs.mkdir(dirCapturas, { recursive: true });
    const conteudo = JSON.stringify({ ...capture, fonte }, null, 2) + '\n';
    for (let quando = Date.now(); ; quando++) {
      const id = `${fonte}-${new Date(quando).toISOString().replace(/[:.]/g, '-')}`;
      try {
        await fs.writeFile(path.join(dirCapturas, `${id}.json`), conteudo, { flag: 'wx' });
        return id;
      } catch (erro) { if (erro.code !== 'EEXIST') throw erro; }
    }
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
    const bruto = { ...Object.fromEntries(Object.entries(limpo).filter(([, valor]) => valor)), origem: 'Manual', capturado_em: new Date().toISOString() };
    const telefone = normalizePhone(bruto.telefone);
    const { leads } = await listLeads();
    const idMaps = bruto.google_maps_url && identidade(bruto, '', 0);
    if (leads.some((lead) => lead.id === idMaps || telefone && normalizePhone(lead.telefone) === telefone)) {
      throw fail(409, 'Já existe um lead com esse telefone ou esse link do Maps.');
    }
    const capturaId = await saveCapture({ consulta: 'Lead manual', leads: [bruto] });
    return getLead(identidade(bruto, capturaId, 0));
  }

  return {
    criarLead,
    async listCaptures() {
      const { captures, warnings } = await juntar();
      return { captures, warnings };
    },
    saveCapture, listLeads, getLead, setStatus, patchLead, update, excluir,
  };
}

module.exports = { createStore };
