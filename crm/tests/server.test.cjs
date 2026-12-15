const assert = require('node:assert/strict');
const fs = require('node:fs/promises');
const http = require('node:http');
const os = require('node:os');
const path = require('node:path');
const test = require('node:test');
const { createServer } = require('../server.cjs');

const doMaps = (nome, lugar) => ({
  nome, telefone: '(33) 98839-8451', endereco: 'Rua A, 1', site: null,
  google_maps_url: `https://www.google.com/maps/place/${lugar}/data=!4m7!3m6!1s0x${lugar}:0x1!8m2`,
  origem: 'Google Maps', capturado_em: '2026-12-01T10:00:00.000Z',
});

// Abre o servidor em porta 0, numa pasta temporária, e fecha no fim do teste.
async function abrir(t, { capturarMaps, semente = true } = {}) {
  const dataDir = await fs.mkdtemp(path.join(os.tmpdir(), 'crm-server-'));
  if (semente) {
    await fs.mkdir(path.join(dataDir, 'capturas'));
    await fs.writeFile(path.join(dataDir, 'capturas', 'maps-antiga.json'),
      JSON.stringify({ consulta: 'barbearias em gv', leads: [doMaps('Barbearia Um', 'um')] }));
  }
  const server = createServer({ dataDir, capturarMaps });
  await new Promise((resolve) => server.listen(0, '127.0.0.1', resolve));
  t.after(async () => {
    await new Promise((resolve) => server.close(resolve));
    await fs.rm(dataDir, { recursive: true, force: true });
  });
  const base = `http://127.0.0.1:${server.address().port}`;
  const json = async (url, opcoes) => {
    const resposta = await fetch(base + url, opcoes);
    return { status: resposta.status, corpo: await resposta.json().catch(() => null) };
  };
  const enviar = (metodo, url, corpo, cabecalhos = {}) => json(url, {
    method: metodo, headers: { 'content-type': 'application/json', origin: base, ...cabecalhos }, body: JSON.stringify(corpo),
  });
  const esperarJob = async (final) => {
    for (let i = 0; i < 50; i++) {
      const { corpo } = await json('/api/job');
      if (final.includes(corpo.status)) return corpo;
      await new Promise((resolve) => setTimeout(resolve, 20));
    }
    throw new Error('A captura não terminou.');
  };
  return { base, json, enviar, esperarJob };
}

test('aprova um lead e o Início reflete', async (t) => {
  const { json, enviar } = await abrir(t);
  const { corpo: { leads } } = await json('/api/leads');
  assert.equal(leads.length, 1);
  assert.equal((await json('/api/inicio')).corpo.porStatus.avaliar, 1);

  const alterado = await enviar('PATCH', `/api/leads/${leads[0].id}`, { status: 'criar' });
  assert.equal(alterado.status, 200);
  assert.equal(alterado.corpo.lead.status, 'criar');

  const { corpo: inicio } = await json('/api/inicio');
  assert.equal(inicio.porStatus.criar, 1);
  assert.equal(inicio.porStatus.avaliar, 0);
  assert.equal(inicio.leads, 1);
  assert.ok(inicio.hoje.some((tarefa) => tarefa.acao === 'Colar os links'));
  assert.ok((await json('/api/estado')).corpo.statuses.some((s) => s.id === 'criar'));

  // 'criando' só o sistema marca.
  assert.equal((await enviar('PATCH', `/api/leads/${leads[0].id}`, { status: 'criando' })).status, 400);
});

test('segunda captura durante outra é recusada', async (t) => {
  let liberar;
  const portao = new Promise((resolve) => { liberar = resolve; });
  const { json, enviar, esperarJob } = await abrir(t, {
    capturarMaps: async (consulta) => { await portao; return { consulta, leads: [doMaps('Barbearia Dois', 'dois')] }; },
  });
  t.after(() => liberar());
  const pedido = { fonte: 'maps', segmento: 'Barbearias', cidade: 'Governador Valadares', limite: 5 };
  assert.equal((await enviar('POST', '/api/capturas', pedido)).status, 202);
  assert.equal((await enviar('POST', '/api/capturas', pedido)).status, 409);
  assert.equal((await json('/api/job')).corpo.status, 'running');

  liberar();
  const job = await esperarJob(['completed', 'partial', 'failed']);
  assert.equal(job.status, 'completed');
  assert.equal((await json('/api/leads')).corpo.leads.length, 2);
});

test('origem de fora, corpo grande e id inválido são recusados', async (t) => {
  const { base, json, enviar } = await abrir(t);
  const { corpo: { leads } } = await json('/api/leads');
  const url = `/api/leads/${leads[0].id}`;

  assert.equal((await enviar('PATCH', url, { status: 'criar' }, { origin: 'https://example.com' })).status, 403);
  assert.equal((await json(url, { method: 'PATCH', headers: { 'content-type': 'text/plain', origin: base }, body: '{}' })).status, 415);
  assert.equal((await enviar('PATCH', url, { notas: 'x'.repeat(200000), revisao: null })).status, 413);
  assert.equal((await json('/api/leads/nao-existe')).status, 404);
  assert.equal((await enviar('PATCH', `/api/leads/${'a'.repeat(64)}`, { status: 'criar' })).status, 404);
  assert.equal((await json(url)).corpo.lead.status, 'avaliar');

  // Host de fora (DNS rebinding) é recusado.
  const status = await new Promise((resolve, reject) => {
    http.get(`${base}/api/estado`, { headers: { host: 'example.com' } }, (res) => { res.resume(); resolve(res.statusCode); }).on('error', reject);
  });
  assert.equal(status, 403);
});

test('captura que falha deixa as anteriores', async (t) => {
  const { json, enviar, esperarJob } = await abrir(t, {
    capturarMaps: async () => { throw new Error('Nenhuma empresa encontrada.'); },
  });
  const antes = (await json('/api/leads')).corpo;
  assert.equal((await enviar('POST', '/api/capturas', { fonte: 'maps', segmento: 'Barbearias', cidade: 'Lugar Nenhum', limite: 5 })).status, 202);
  const job = await esperarJob(['completed', 'partial', 'failed']);
  assert.equal(job.status, 'failed');
  assert.match(job.message, /Nenhuma empresa encontrada/);
  assert.deepEqual((await json('/api/leads')).corpo, antes);
  assert.equal((await json('/api/capturas')).corpo.captures.length, 1);
});

test('limite é repassado à captura', async (t) => {
  const recebido = [];
  const { json, enviar, esperarJob } = await abrir(t, {
    capturarMaps: async (consulta, opcoes) => {
      recebido.push({ consulta, limit: opcoes.limit });
      return { consulta, leads: [doMaps('Barbearia Dois', 'dois')] };
    },
  });
  assert.equal((await enviar('POST', '/api/capturas', { fonte: 'maps', segmento: 'Barbearias', cidade: 'GV', limite: 10 })).status, 202);
  await esperarJob(['completed']);
  assert.deepEqual(recebido, [{ consulta: 'Barbearias em GV', limit: 10 }]);
  assert.equal((await json('/api/capturas')).corpo.captures.length, 2);

  // Fonte osm sem a ponte configurada, limite inválido e campos vazios: erro claro.
  assert.equal((await enviar('POST', '/api/capturas', { fonte: 'osm', segmento: 'Barbearias', cidade: 'GV', limite: 5 })).status, 400);
  assert.equal((await enviar('POST', '/api/capturas', { fonte: 'maps', segmento: 'Barbearias', cidade: 'GV', limite: 0 })).status, 400);
  assert.equal((await enviar('POST', '/api/capturas', { fonte: 'maps', segmento: '', cidade: 'GV', limite: 5 })).status, 400);
});

test('configuração e arquivos estáticos ausentes', async (t) => {
  const { json, enviar } = await abrir(t, { semente: false });
  assert.equal((await json('/api/config')).corpo.config.entradaCents, 19700);
  const salvo = await enviar('PUT', '/api/config', { entradaCents: 25000 });
  assert.equal(salvo.corpo.config.entradaCents, 25000);
  assert.equal((await enviar('PUT', '/api/config', { entradaCents: -1 })).status, 400);
  assert.equal((await json('/api/leads')).corpo.leads.length, 0);
  assert.equal((await json('/nao-existe.js')).status, 404);
});
