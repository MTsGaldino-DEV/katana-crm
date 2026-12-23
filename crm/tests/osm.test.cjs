const assert = require('node:assert/strict');
const fs = require('node:fs/promises');
const os = require('node:os');
const path = require('node:path');
const test = require('node:test');
const { createOsm } = require('../lib/osm.cjs');
const { createServer } = require('../server.cjs');
const { criarBanco } = require('../lib/banco.cjs');
const { supabaseFalso } = require('./fixtures/supabase-falso.cjs');
const { encerrar } = require('./fixtures/encerrar.cjs');

const doOsm = (extra = {}) => ({
  nome: 'Barbearia do Zé', telefone: '+5533988398451', endereco: 'Rua A, 10', site: null, instagram: null,
  osm_url: 'https://www.openstreetmap.org/node/1', origem: 'OpenStreetMap', capturado_em: '2026-12-02T10:00:00+00:00', ...extra,
});

async function abrir(t, osm) {
  const dataDir = await fs.mkdtemp(path.join(os.tmpdir(), 'crm-osm-'));
  const server = createServer({ banco: criarBanco(supabaseFalso()), dataDir, osm });
  await new Promise((resolve) => server.listen(0, '127.0.0.1', resolve));
  t.after(async () => {
    await encerrar(server, dataDir);
  });
  const base = `http://127.0.0.1:${server.address().port}`;
  const json = async (url, opcoes) => {
    const resposta = await fetch(base + url, opcoes);
    return { status: resposta.status, corpo: await resposta.json().catch(() => null) };
  };
  const enviar = (metodo, url, corpo) => json(url, {
    method: metodo, headers: { 'content-type': 'application/json', origin: base }, body: JSON.stringify(corpo),
  });
  const esperarJob = async () => {
    for (let i = 0; i < 50; i++) {
      const { corpo } = await json('/api/job');
      if (['completed', 'partial', 'failed'].includes(corpo.status)) return corpo;
      await new Promise((resolve) => setTimeout(resolve, 20));
    }
    throw new Error('A captura não terminou.');
  };
  return { json, enviar, esperarJob };
}

test('erro da ponte vira mensagem', async () => {
  const osm = createOsm({ run: async () => ({ erro: 'Cidade fora da lista.' }) });
  await assert.rejects(osm.capturarOsm({ segmento: 'Barbearias', cidade: 'X', limite: 5 }), /Cidade fora da lista\./);
  await assert.rejects(osm.opcoes(), /Cidade fora da lista\./);
  await assert.rejects(osm.analisarSite({ site: 'https://a.com', nome: 'A' }), /Cidade fora da lista\./);
});

test('capturarOsm monta o pedido da ponte e devolve a captura', async () => {
  const entradas = [];
  const osm = createOsm({ run: async (entrada) => { entradas.push(entrada); return { leads: [doOsm()] }; } });
  const progresso = [];
  const captura = await osm.capturarOsm({ segmento: 'Barbearias', cidade: 'Governador Valadares', limite: 5, raioKm: 3, onProgress: (p) => progresso.push(p) });
  assert.deepEqual(entradas, [{ acao: 'buscar', segmento: 'Barbearias', cidade: 'Governador Valadares', raioKm: 3, limite: 5 }]);
  assert.equal(captura.consulta, 'Barbearias em Governador Valadares');
  assert.equal(captura.leads.length, 1);
  assert.equal(progresso[0].stage, 'searching');
});

test('captura osm pelo servidor grava a captura e cidade desconhecida falha sem tocar nas anteriores', async (t) => {
  const osm = createOsm({
    run: async ({ cidade }) => (cidade === 'Lugar Nenhum' ? { erro: 'Cidade fora da lista: veja config/locations.json.' } : { leads: [doOsm()] }),
  });
  const { json, enviar, esperarJob } = await abrir(t, osm);
  assert.equal((await enviar('POST', '/api/capturas', { fonte: 'osm', segmento: 'Barbearias', cidade: 'Governador Valadares', limite: 5, raioKm: 5 })).status, 202);
  assert.equal((await esperarJob()).status, 'completed');
  assert.equal((await json('/api/leads')).corpo.leads[0].origem, 'OpenStreetMap');
  assert.equal((await json('/api/capturas')).corpo.captures[0].fonte, 'osm');

  const antes = (await json('/api/leads')).corpo;
  assert.equal((await enviar('POST', '/api/capturas', { fonte: 'osm', segmento: 'Barbearias', cidade: 'Lugar Nenhum', limite: 5 })).status, 202);
  const job = await esperarJob();
  assert.equal(job.status, 'failed');
  assert.match(job.message, /locations\.json/);
  assert.deepEqual((await json('/api/leads')).corpo, antes);
});

test('opções da fonte osm', async (t) => {
  const { json } = await abrir(t, createOsm({ run: async () => ({ cidades: ['Governador Valadares'], segmentos: ['Barbearias'] }) }));
  assert.deepEqual((await json('/api/fontes/osm')).corpo, { cidades: ['Governador Valadares'], segmentos: ['Barbearias'] });
  const { json: semOsm } = await abrir(t, undefined);
  assert.equal((await semOsm('/api/fontes/osm')).status, 400);
});

test('lead sem site não é analisado', async (t) => {
  let chamadas = 0;
  const osm = createOsm({ run: async (entrada) => { if (entrada.acao === 'analisar') chamadas++; return entrada.acao === 'buscar' ? { leads: [doOsm()] } : {}; } });
  const { json, enviar, esperarJob } = await abrir(t, osm);
  await enviar('POST', '/api/capturas', { fonte: 'osm', segmento: 'Barbearias', cidade: 'GV', limite: 5 });
  await esperarJob();
  const [lead] = (await json('/api/leads')).corpo.leads;
  const resposta = await enviar('POST', `/api/leads/${lead.id}/analisar`, {});
  assert.equal(resposta.status, 400);
  assert.match(resposta.corpo.error, /site/);
  assert.equal(chamadas, 0);
});

test('análise grava o resultado no lead, só preenche o que falta e trata o retorno como texto', async (t) => {
  const entradas = [];
  const osm = createOsm({
    run: async (entrada) => {
      entradas.push(entrada);
      if (entrada.acao === 'buscar') return { leads: [doOsm({ site: 'https://barbeariadoze.com.br', telefone: '+5533988398451' })] };
      return {
        instagram: 'https://instagram.com/barbeariadoze', whatsapp: 'https://wa.me/5533988398451', telefone: '(33) 3221-0000',
        resumo: '<img src=x onerror=alert(1)> HTTP 200', observacoes: ['Título não localizado', 42, 'javascript:alert(1)'],
      };
    },
  });
  const { json, enviar, esperarJob } = await abrir(t, osm);
  await enviar('POST', '/api/capturas', { fonte: 'osm', segmento: 'Barbearias', cidade: 'GV', limite: 5 });
  await esperarJob();
  const [antes] = (await json('/api/leads')).corpo.leads;

  const resposta = await enviar('POST', `/api/leads/${antes.id}/analisar`, {});
  assert.equal(resposta.status, 200);
  assert.deepEqual(entradas.at(-1), { acao: 'analisar', site: 'https://barbeariadoze.com.br', nome: 'Barbearia do Zé' });
  const { lead } = resposta.corpo;
  assert.equal(lead.instagram, 'https://instagram.com/barbeariadoze');
  assert.equal(lead.telefone, '+5533988398451'); // já existia: não é sobrescrito
  assert.equal(lead.analise.whatsapp, 'https://wa.me/5533988398451');
  assert.equal(lead.analise.resumo, '<img src=x onerror=alert(1)> HTTP 200'); // texto puro; a tela usa textContent
  assert.deepEqual(lead.analise.observacoes, ['Título não localizado', 'javascript:alert(1)']);
  assert.ok(lead.analise.analisadoEm);
  assert.equal(lead.historico.at(-1).tipo, 'analise');
  assert.equal((await json(`/api/leads/${antes.id}`)).corpo.lead.analise.resumo, lead.analise.resumo);
  assert.equal(lead.status, 'avaliar');
});

test('análise não troca o Instagram nem o telefone que outro PC preencheu enquanto analisava', async (t) => {
  let liberar, analisando = false;
  const portao = new Promise((resolve) => { liberar = resolve; });
  const osm = createOsm({
    run: async (entrada) => {
      if (entrada.acao === 'buscar') return { leads: [doOsm({ site: 'https://barbeariadoze.com.br', telefone: null })] };
      analisando = true;
      await portao;
      return { instagram: 'https://instagram.com/da.analise', telefone: '(33) 3221-0000', resumo: 'ok', observacoes: [] };
    },
  });
  const { json, enviar, esperarJob } = await abrir(t, osm);
  await enviar('POST', '/api/capturas', { fonte: 'osm', segmento: 'Barbearias', cidade: 'GV', limite: 5 });
  await esperarJob();
  const [antes] = (await json('/api/leads')).corpo.leads;
  assert.ok(!antes.telefone && !antes.instagram);
  const analise = enviar('POST', `/api/leads/${antes.id}/analisar`, {});
  for (let i = 0; i < 200 && !analisando; i++) await new Promise((ok) => setTimeout(ok, 10));
  assert.ok(analisando);
  await enviar('PATCH', `/api/leads/${antes.id}`, { dados: { instagram: 'https://www.instagram.com/do.outro.pc/', telefone: '(33) 98888-7777' } });
  liberar();
  const { lead } = (await analise).corpo;
  assert.equal(lead.instagram, 'https://www.instagram.com/do.outro.pc/');
  assert.equal(lead.telefone, '(33) 98888-7777');
  assert.equal(lead.analise.resumo, 'ok');
});

test('análise sem a ponte configurada é recusada', async (t) => {
  const { json, enviar } = await abrir(t, undefined);
  assert.equal((await enviar('POST', `/api/leads/${'a'.repeat(64)}/analisar`, {})).status, 400);
  assert.equal((await json('/api/fontes/osm')).status, 400);
});
