// Servidor do CRM: API em JSON, telas de public/ e a fonte Mokoto. Só escuta em 127.0.0.1.
// Base: server.cjs do MTsGaldino-SuperCRM (Host/Origin/Content-Type, corpo com limite, captura em segundo plano).
const http = require('node:http');
const fs = require('node:fs/promises');
const path = require('node:path');
const { createStore } = require('./lib/store.cjs');
const { createConfig } = require('./lib/config.cjs');
const { tarefasDeHoje, dataSP } = require('./lib/hoje.cjs');
const { STATUSES, MOTIVOS } = require('./lib/status.cjs');

const CSP = "default-src 'self'; style-src 'self' https://fonts.googleapis.com; font-src 'self' https://fonts.gstatic.com; " +
  "img-src 'self' data:; frame-src http://127.0.0.1:3201; base-uri 'none'; frame-ancestors 'none'";
const TIPOS = {
  '.html': 'text/html; charset=utf-8', '.css': 'text/css; charset=utf-8', '.js': 'text/javascript; charset=utf-8',
  '.svg': 'image/svg+xml', '.png': 'image/png', '.ico': 'image/x-icon', '.json': 'application/json',
  '.ttf': 'font/ttf', '.otf': 'font/otf', '.woff2': 'font/woff2',
};
const PASTA_PUBLIC = path.join(__dirname, 'public');
const PASTA_FONTES = path.join(__dirname, '..', 'docs', 'design', 'fonts');
const ID_LEAD = /^[a-f0-9]{64}$/;
const LIMITE_CORPO = 131072; // PATCH de lead e PUT de configuração (observações chegam a 20.000 caracteres)
const LIMITE_CORPO_CAPTURA = 4096;

const fail = (status, message) => Object.assign(new Error(message), { status });
const objeto = (v) => Boolean(v) && typeof v === 'object' && !Array.isArray(v);
const textoCurto = (v) => typeof v === 'string' && v.trim().length > 0 && v.trim().length <= 100 && !/[\u0000-\u001f]/.test(v);

function createServer({ dataDir = path.join(__dirname, 'data'), capturarMaps, osm } = {}) {
  const config = createConfig(dataDir);
  const store = createStore(dataDir, {
    precos: async () => { const { entradaCents, mensalidadeCents } = await config.read(); return { entradaCents, mensalidadeCents }; },
  });
  // O Playwright só é carregado quando uma captura real é pedida.
  capturarMaps ??= (consulta, opcoes) => require('./scripts/capture-google-maps.cjs').captureLeads(consulta, {
    ...opcoes, keepBrowserOpen: false, outputDir: path.join(dataDir, 'maps-bruto'),
  });
  let job = { status: 'idle', stage: '', found: 0, collected: 0, total: 0 };

  async function lerCorpo(req, limite) {
    if (req.headers['content-type']?.split(';')[0].trim() !== 'application/json') throw fail(415, 'Envie os dados em JSON.');
    const pedacos = [];
    let bytes = 0;
    for await (const pedaco of req) {
      bytes += pedaco.length;
      if (bytes > limite) throw fail(413, 'A solicitação excede o tamanho permitido.');
      pedacos.push(pedaco);
    }
    try { return JSON.parse(Buffer.concat(pedacos).toString('utf8')); } catch { throw fail(400, 'Dados inválidos: envie um JSON válido.'); }
  }

  async function inicio() {
    const { leads } = await store.listLeads();
    const porStatus = Object.fromEntries(STATUSES.map((s) => [s.id, leads.filter((l) => l.status === s.id).length]));
    const clientes = leads.filter((l) => l.status === 'cliente');
    return {
      leads: leads.length, previas: leads.filter((l) => l.publicUrl).length, clientes: clientes.length,
      receitaCents: clientes.reduce((soma, l) => soma + (l.mensalidadeCents ?? 0), 0),
      porStatus, hoje: tarefasDeHoje(leads, dataSP(new Date().toISOString())),
    };
  }

  // Só o dono dispara, pelo clique: o clique é a autorização para ler aquele site. O retorno é texto da internet.
  async function analisarLead(id) {
    if (!osm) throw fail(400, 'A análise do site não está disponível neste servidor.');
    const lead = await store.getLead(id);
    if (!/^https?:\/\//i.test(lead.site ?? '')) throw fail(400, 'Este lead não tem site para analisar.');
    const r = await osm.analisarSite(lead);
    const texto = (v, max) => (typeof v === 'string' ? v.replace(/[\u0000-\u001f\u007f]/g, ' ').trim().slice(0, max) : '');
    const link = (v) => (/^https?:\/\//i.test(v ?? '') ? texto(v, 2000) : '');
    const analise = {
      resumo: texto(r.resumo, 500), whatsapp: link(r.whatsapp) || null, analisadoEm: new Date().toISOString(),
      observacoes: (Array.isArray(r.observacoes) ? r.observacoes : []).filter((o) => typeof o === 'string').map((o) => texto(o, 300)).filter(Boolean).slice(0, 10),
    };
    const instagram = link(r.instagram), telefone = texto(r.telefone, 40);
    return store.update(id, (registro) => {
      registro.analise = analise;
      if (!lead.instagram && instagram) registro.instagram = instagram; // só preenche o que falta
      if (!lead.telefone && telefone) registro.telefone = telefone;
      registro.historico.push({ em: analise.analisadoEm, tipo: 'analise', texto: 'Site analisado.' });
    });
  }

  async function alterarLead(id, corpo) {
    const permitidos = ['status', 'motivo', 'notas', 'revisao', 'dados'];
    if (!objeto(corpo) || Object.keys(corpo).some((c) => !permitidos.includes(c)) ||
      corpo.status === undefined && corpo.notas === undefined && corpo.dados === undefined) throw fail(400, 'Envie status, observações ou dados do lead.');
    let lead;
    if (corpo.notas !== undefined || corpo.dados !== undefined) lead = await store.patchLead(id, { notas: corpo.notas, revisao: corpo.revisao, dados: corpo.dados });
    if (corpo.status !== undefined) lead = await store.setStatus(id, corpo.status, { motivo: corpo.motivo });
    return lead;
  }

  function pedidoDeCaptura(corpo) {
    const permitidos = ['fonte', 'segmento', 'cidade', 'limite', 'raioKm'];
    if (!objeto(corpo) || Object.keys(corpo).some((c) => !permitidos.includes(c))) throw fail(400, 'Pedido de captura inválido.');
    if (!['maps', 'osm'].includes(corpo.fonte)) throw fail(400, 'Escolha a fonte da captura: Google Maps ou OpenStreetMap.');
    if (!textoCurto(corpo.segmento) || !textoCurto(corpo.cidade)) throw fail(400, 'Informe segmento e cidade com até 100 caracteres cada.');
    const limite = corpo.limite ?? 30;
    if (!Number.isInteger(limite) || limite < 1 || limite > 500) throw fail(400, 'O limite deve ser um número inteiro de 1 a 500.');
    const { raioKm } = corpo;
    if (raioKm !== undefined && !(typeof raioKm === 'number' && raioKm > 0 && raioKm <= 100)) throw fail(400, 'O raio deve ficar entre 0 e 100 km.');
    if (corpo.fonte === 'osm' && !osm) throw fail(400, 'A captura pelo OpenStreetMap não está disponível neste servidor.');
    return { fonte: corpo.fonte, segmento: corpo.segmento.trim(), cidade: corpo.cidade.trim(), limite, raioKm };
  }

  // Roda em segundo plano; o andamento fica em `job`. Falha não mexe nas capturas anteriores.
  async function capturar({ fonte, segmento, cidade, limite, raioKm }) {
    const consulta = `${segmento} em ${cidade}`;
    const onProgress = (p) => { job = { ...job, ...p }; };
    try {
      const resultado = fonte === 'maps'
        ? await capturarMaps(consulta, { limit: limite, onProgress })
        : await osm.capturarOsm({ segmento, cidade, limite, raioKm, onProgress });
      if (!resultado?.leads?.length) throw new Error('Nenhum resultado encontrado para essa busca.');
      const { id: _ignorado, ...dados } = resultado;
      const captureId = await store.saveCapture({ ...dados, consulta: dados.consulta ?? consulta, fonte });
      const parcial = Boolean(resultado.interrompida || resultado.falhas?.length);
      job = {
        ...job, status: parcial ? 'partial' : 'completed', stage: 'done', captureId, collected: resultado.leads.length,
        failures: resultado.falhas?.length ?? 0,
        message: resultado.interrompida ? 'O navegador foi fechado. Os contatos já obtidos foram salvos.' : '',
      };
    } catch (erro) {
      console.error('Falha na captura:', erro.message);
      job = { ...job, status: 'failed', stage: 'done', message: `Não foi possível concluir a captura. ${String(erro.message).split('\n')[0].slice(0, 200)}` };
    }
  }

  async function arquivoEstatico(res, pathname) {
    let alvo;
    if (/^\/fonts\/Mokoto\.(ttf|otf)$/.test(pathname)) alvo = path.join(PASTA_FONTES, pathname.slice(7));
    else {
      alvo = path.resolve(PASTA_PUBLIC, '.' + (pathname === '/' ? '/index.html' : pathname));
      if (!alvo.startsWith(PASTA_PUBLIC + path.sep)) throw fail(404, 'Página não encontrada.');
    }
    const tipo = TIPOS[path.extname(alvo).toLowerCase()];
    const corpo = tipo && await fs.readFile(alvo).catch(() => null);
    if (!corpo) throw fail(404, 'Página não encontrada.');
    res.writeHead(200, { 'Content-Type': tipo, 'Cache-Control': 'no-store' }).end(corpo);
  }

  const server = http.createServer(async (req, res) => {
    res.setHeader('X-Content-Type-Options', 'nosniff');
    res.setHeader('Referrer-Policy', 'no-referrer');
    res.setHeader('Content-Security-Policy', CSP);
    const enviar = (status, dados) => {
      res.writeHead(status, { 'Content-Type': 'application/json; charset=utf-8', 'Cache-Control': 'no-store' }).end(JSON.stringify(dados));
    };
    try {
      const hosts = [`127.0.0.1:${server.address().port}`, `localhost:${server.address().port}`];
      if (!hosts.includes(req.headers.host)) throw fail(403, 'Acesso permitido apenas pelo endereço local.');
      const pathname = new URL(req.url, 'http://127.0.0.1').pathname;
      const { method } = req;
      if (method !== 'GET' && !hosts.some((h) => req.headers.origin === `http://${h}`) && req.headers.origin) {
        throw fail(403, 'Esta origem não pode alterar dados.');
      }

      if (method === 'GET' && pathname === '/api/estado') return enviar(200, { statuses: STATUSES, motivos: MOTIVOS });
      if (method === 'GET' && pathname === '/api/inicio') return enviar(200, await inicio());
      if (method === 'GET' && pathname === '/api/leads') return enviar(200, await store.listLeads());
      if (method === 'GET' && pathname === '/api/capturas') return enviar(200, await store.listCaptures());
      if (method === 'GET' && pathname === '/api/job') return enviar(200, job);
      if (method === 'GET' && pathname === '/api/config') return enviar(200, { config: await config.read() });
      if (method === 'GET' && pathname === '/api/fontes/osm') {
        if (!osm) throw fail(400, 'A captura pelo OpenStreetMap não está disponível neste servidor.');
        return enviar(200, await osm.opcoes());
      }
      if (method === 'PUT' && pathname === '/api/config') return enviar(200, { config: await config.write(await lerCorpo(req, LIMITE_CORPO)) });

      if (method === 'POST' && pathname === '/api/capturas') {
        const pedido = pedidoDeCaptura(await lerCorpo(req, LIMITE_CORPO_CAPTURA));
        if (job.status === 'running') throw fail(409, 'Uma captura já está em andamento. Aguarde a conclusão.');
        job = { status: 'running', stage: 'opening', query: `${pedido.segmento} em ${pedido.cidade}`, fonte: pedido.fonte, found: 0, collected: 0, total: 0, startedAt: new Date().toISOString() };
        enviar(202, job);
        capturar(pedido);
        return;
      }

      const rotaAnalise = pathname.match(/^\/api\/leads\/([^/]+)\/analisar$/);
      if (rotaAnalise && method === 'POST') {
        const id = decodeURIComponent(rotaAnalise[1]);
        if (!ID_LEAD.test(id)) throw fail(404, 'Lead não encontrado.');
        await lerCorpo(req, 64);
        return enviar(200, { lead: await analisarLead(id) });
      }

      const rotaLead = pathname.match(/^\/api\/leads\/([^/]+)$/);
      if (rotaLead && ['GET', 'PATCH'].includes(method)) {
        const id = decodeURIComponent(rotaLead[1]);
        if (!ID_LEAD.test(id)) throw fail(404, 'Lead não encontrado.');
        if (method === 'GET') return enviar(200, { lead: await store.getLead(id) });
        return enviar(200, { lead: await alterarLead(id, await lerCorpo(req, LIMITE_CORPO)) });
      }

      if (method === 'GET' && !pathname.startsWith('/api/')) return await arquivoEstatico(res, decodeURIComponent(pathname));
      throw fail(404, 'Página não encontrada.');
    } catch (erro) {
      if (res.writableEnded) return;
      const status = erro.status || (erro instanceof URIError ? 400 : 500);
      if (status === 500) console.error(erro);
      enviar(status, { error: status === 500 ? 'Não foi possível concluir a operação. Tente novamente.' : erro.message });
    }
  });
  return server;
}

module.exports = { createServer };
if (require.main === module) {
  const porta = Number(process.env.PORT || 3200);
  if (!Number.isInteger(porta) || porta < 1 || porta > 65535) throw new Error('PORT inválida.');
  const server = createServer({ osm: require('./lib/osm.cjs').createOsm() });
  server.on('error', (erro) => { console.error('Não foi possível iniciar o CRM:', erro.message); process.exitCode = 1; });
  server.listen(porta, '127.0.0.1', () => console.log(`CRM disponível em http://127.0.0.1:${porta}`));
}
