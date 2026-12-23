const assert = require('node:assert/strict');
const fs = require('node:fs/promises');
const http = require('node:http');
const os = require('node:os');
const path = require('node:path');
const test = require('node:test');
const { createServer } = require('../server.cjs');
const { criarBanco } = require('../lib/banco.cjs');
const { supabaseFalso } = require('./fixtures/supabase-falso.cjs');
const { semear } = require('./fixtures/semear.cjs');
const { encerrar } = require('./fixtures/encerrar.cjs');

const doMaps = (nome, lugar) => ({
  nome, telefone: '(33) 98839-8451', endereco: 'Rua A, 1', site: null,
  google_maps_url: `https://www.google.com/maps/place/${lugar}/data=!4m7!3m6!1s0x${lugar}:0x1!8m2`,
  origem: 'Google Maps', capturado_em: '2026-12-01T10:00:00.000Z',
});

// Abre o servidor em porta 0, numa pasta temporária, e fecha no fim do teste.
async function abrir(t, { capturarMaps, semente = true, supabase = supabaseFalso(), ...extras } = {}) {
  const dataDir = await fs.mkdtemp(path.join(os.tmpdir(), 'crm-server-'));
  const banco = criarBanco(supabase);
  if (semente) await semear(banco, [{ id: 'maps-antiga', consulta: 'barbearias em gv', leads: [doMaps('Barbearia Um', 'um')] }]);
  const server = createServer({ banco, dataDir, capturarMaps, raiz: path.join(dataDir, 'raiz'), ...extras });
  await new Promise((resolve) => server.listen(0, '127.0.0.1', resolve));
  const base = `http://127.0.0.1:${server.address().port}`;
  t.after(async () => {
    // A conferência roda em segundo plano depois da captura: espera acabar antes de apagar a pasta.
    for (let i = 0; i < 100; i++) {
      const situacao = await fetch(`${base}/api/conferir`).then((r) => r.json()).catch(() => ({}));
      if (situacao.status !== 'running') break;
      await new Promise((resolve) => setTimeout(resolve, 20));
    }
    await encerrar(server, dataDir);
  });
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
  return { base, json, enviar, esperarJob, server, dataDir, banco };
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

// ---- Entrega 2: questionário, anexos, fila de criação, integrações ----
const criadorFalso = () => {
  const chamadas = { criar: [], ajustar: [] };
  let liberar;
  const portao = new Promise((ok) => { liberar = ok; });
  return {
    chamadas, liberar,
    async criar(id, dados, progresso) { chamadas.criar.push({ id, dados }); progresso('Montando'); await portao; },
    async ajustar(id, dados) { chamadas.ajustar.push({ id, dados }); await portao; },
  };
};
const respostas = { nome: 'MK Barbearia', endereco: 'Rua A, 1', telefone: '(33) 98839-8451', linkMaps: 'https://maps.app.goo.gl/x', instagram: '@mkbarbearia82', links: ['https://exemplo.test/agenda'] };
async function leadAprovado(json, enviar) {
  const { corpo: { leads } } = await json('/api/leads');
  await enviar('PATCH', `/api/leads/${leads[0].id}`, { status: 'criar' });
  return leads[0].id;
}
const anexar = (base, id, nome, corpo = 'x') => fetch(`${base}/api/leads/${id}/anexos/${encodeURIComponent(nome)}`, { method: 'PUT', headers: { origin: base, 'content-type': 'application/octet-stream' }, body: corpo });

test('anexo com pasta no nome ou extensão estranha é recusado', async (t) => {
  const { base, json, enviar } = await abrir(t, { limiteAnexo: 10 });
  const id = await leadAprovado(json, enviar);
  for (const nome of ['../fora.jpg', 'a/b.jpg', 'a\\b.jpg', 'programa.exe', 'foto', '.hidden.jpg', 'link-1.png', 'x'.repeat(200) + '.jpg']) {
    assert.equal((await anexar(base, id, nome)).status, 400, nome);
  }
  assert.equal((await anexar(base, `${'a'.repeat(64)}`, 'foto.jpg')).status, 404);
  assert.equal((await anexar(base, id, 'foto.jpg', 'x'.repeat(11))).status, 413);
  assert.equal((await anexar(base, id, 'foto.jpg', 'imagem')).status, 200);
  assert.equal((await anexar(base, id, 'video.MP4', 'v')).status, 200);
  const { corpo } = await json(`/api/leads/${id}/anexos`);
  assert.deepEqual(corpo.anexos.map((a) => a.nome).sort(), ['foto.jpg', 'video.MP4']);
});

test('criar põe o lead em Criando e na fila', async (t) => {
  const criador = criadorFalso();
  t.after(() => criador.liberar()); // antes do abrir: o encerramento dele espera a fila, que só termina com o portão aberto
  const { json, enviar } = await abrir(t, { criador });
  const id = await leadAprovado(json, enviar);

  assert.equal((await enviar('POST', `/api/leads/${id}/criar`, { ...respostas, instagram: 'dois ou mais' })).status, 400);
  assert.equal((await enviar('POST', `/api/leads/${id}/criar`, { ...respostas, links: ['javascript:alert(1)'] })).status, 400);
  assert.equal((await enviar('POST', `/api/leads/${id}/criar`, { ...respostas, nome: '' })).status, 400);
  assert.equal((await json(`/api/leads/${id}`)).corpo.lead.status, 'criar');

  const r = await enviar('POST', `/api/leads/${id}/criar`, respostas);
  assert.equal(r.status, 202);
  assert.equal((await json(`/api/leads/${id}`)).corpo.lead.status, 'criando');
  const lead = (await json(`/api/leads/${id}`)).corpo.lead;
  assert.equal(lead.instagram, '@mkbarbearia82'); // o questionário preenche a ficha
  assert.deepEqual(lead.links, ['https://exemplo.test/agenda']);
  await new Promise((ok) => setTimeout(ok, 30));
  const { corpo: criacao } = await json(`/api/leads/${id}/criacao`);
  assert.equal(criacao.estado, 'rodando');
  assert.equal(criacao.progresso, 'Montando');
  assert.deepEqual(criador.chamadas.criar[0].dados.links, ['https://exemplo.test/agenda']);
  // já foi: não entra de novo
  assert.equal((await enviar('POST', `/api/leads/${id}/criar`, respostas)).status, 400);
});

test('arrastar para Enviar prospecção sem link da página é recusado', async (t) => {
  const { json, enviar } = await abrir(t);
  const id = await leadAprovado(json, enviar);
  assert.equal((await enviar('PATCH', `/api/leads/${id}`, { status: 'enviar' })).status, 400);
  assert.equal((await enviar('PATCH', `/api/leads/${id}`, { status: 'revisar' })).status, 400);
  assert.equal((await json(`/api/leads/${id}`)).corpo.lead.status, 'criar');
});

test('tentar de novo, ajustar e descartar a página', async (t) => {
  let falhar = true;
  const ajustes = [];
  const criador = ({ store }) => ({
    async criar(id) {
      if (falhar) throw new Error('Build falhou');
      await store.update(id, (r) => { r.slug = 'mk'; });
      await store.setStatus(id, 'revisar', { sistema: true });
    },
    async ajustar(id, dados) { ajustes.push(dados.texto); await store.setStatus(id, 'revisar', { sistema: true }); },
  });
  const { json, enviar } = await abrir(t, { criador });
  const id = await leadAprovado(json, enviar);
  const espera = async () => {
    for (let i = 0; i < 100; i++) {
      const { corpo } = await json(`/api/leads/${id}/criacao`);
      if (!['fila', 'rodando'].includes(corpo.estado)) return corpo;
      await new Promise((ok) => setTimeout(ok, 20));
    }
    throw new Error('A fila não terminou.');
  };

  await enviar('POST', `/api/leads/${id}/criar`, respostas);
  const falha = await espera();
  assert.equal(falha.estado, 'falhou');
  assert.match(falha.erro, /Build falhou/);
  assert.equal((await json(`/api/leads/${id}`)).corpo.lead.status, 'criando');

  falhar = false;
  assert.equal((await enviar('POST', `/api/leads/${id}/tentar`, {})).status, 202);
  assert.equal((await espera()).estado, 'pronto');
  assert.equal((await json(`/api/leads/${id}`)).corpo.lead.status, 'revisar');
  assert.equal((await enviar('POST', `/api/leads/${id}/tentar`, {})).status, 409); // só o que falhou

  assert.equal((await enviar('POST', `/api/leads/${id}/ajustar`, { texto: '' })).status, 400);
  assert.equal((await enviar('POST', `/api/leads/${id}/ajustar`, { texto: 'mude a cor' })).status, 202);
  assert.equal((await espera()).estado, 'pronto');
  assert.deepEqual(ajustes, ['mude a cor']);
  assert.equal((await json(`/api/leads/${id}`)).corpo.lead.status, 'revisar');

  assert.equal((await enviar('POST', `/api/leads/${id}/descartar-pagina`, {})).status, 200);
  const lead = (await json(`/api/leads/${id}`)).corpo.lead;
  assert.equal(lead.status, 'criar');
  assert.ok(!lead.slug);
  assert.equal((await enviar('POST', `/api/leads/${id}/descartar-pagina`, {})).status, 400); // já não há página
});

test('integrações: estado do Instagram e conexão em segundo plano', async (t) => {
  let abriu = 0;
  let liberar;
  const aberto = new Promise((ok) => { liberar = ok; });
  const instagram = { estado: async () => ({ conectado: false }), conectar: async () => { abriu++; await aberto; } };
  const { json, enviar } = await abrir(t, { instagram });
  assert.deepEqual((await json('/api/integracoes')).corpo.instagram, { conectado: false, identificando: false, conectando: false });
  assert.equal((await enviar('POST', '/api/integracoes/instagram/conectar', {})).status, 202);
  assert.equal((await enviar('POST', '/api/integracoes/instagram/conectar', {})).status, 409);
  assert.equal((await json('/api/integracoes')).corpo.instagram.conectando, true);
  liberar();
  for (let i = 0; i < 100 && (await json('/api/integracoes')).corpo.instagram.conectando; i++) await new Promise((ok) => setTimeout(ok, 20));
  assert.equal((await json('/api/integracoes')).corpo.instagram.conectando, false);
  assert.equal(abriu, 1);
});

// Publicação: criador falso que entrega a página pronta e `publicacao` que só anota o que o servidor pede.
const CONFIG_HOSPEDAGEM = { instagram: '@meuarroba', projetoPages: 'previas-barbearia', enderecoPublicado: 'https://previas.pages.dev/' };
async function abrirPublicacao(t, { falhaNoEnvio = false, problemas = {}, whatsapp, aoPublicar } = {}) {
  const raiz = await fs.mkdtemp(path.join(os.tmpdir(), 'crm-pub-'));
  t.after(() => fs.rm(raiz, { recursive: true, force: true }));
  await fs.mkdir(path.join(raiz, 'out'));
  await fs.writeFile(path.join(raiz, 'out', 'mk.html'), '<p>prévia</p>');
  const chamadas = [];
  let loja;
  const criador = ({ store }) => {
    loja = store;
    return {
      async criar(id) { await store.update(id, (r) => { r.slug = 'mk'; }); await store.setStatus(id, 'revisar', { sistema: true }); },
      async ajustar() {},
    };
  };
  const anota = (nome, { falha } = {}) => async (...args) => { chamadas.push([nome, ...args.slice(1)]); if (falha) throw new Error('Cloudflare recusou'); };
  const publicacao = {
    renovar: anota('renovar'),
    conferirFonte: async (...a) => { await anota('conferirFonte')(...a); return problemas.conferirFonte ?? []; },
    conferirSaida: async (...a) => { await anota('conferirSaida')(...a); return problemas.conferirSaida ?? []; },
    compilar: anota('compilar'), podar: anota('podar'),
    publicar: async (...a) => { await anota('publicar', { falha: falhaNoEnvio })(...a); await aoPublicar?.(loja); }, // aoPublicar: o outro PC mexe no meio
  };
  const app = await abrir(t, { criador, publicacao, raiz, whatsapp });
  const id = await leadAprovado(app.json, app.enviar);
  const esperar = async () => {
    for (let i = 0; i < 100; i++) {
      const { corpo } = await app.json(`/api/leads/${id}/criacao`);
      if (!['fila', 'rodando'].includes(corpo.estado)) return corpo;
      await new Promise((ok) => setTimeout(ok, 20));
    }
    throw new Error('A fila não terminou.');
  };
  await app.enviar('POST', `/api/leads/${id}/criar`, respostas);
  await esperar();
  return { ...app, id, chamadas, esperar, loja: () => loja };
}

test('publicação grava o endereço e passa para Enviar prospecção', async (t) => {
  const { json, enviar, id, chamadas, esperar } = await abrirPublicacao(t);
  await enviar('PUT', '/api/config', CONFIG_HOSPEDAGEM);
  assert.equal((await enviar('POST', `/api/leads/${id}/publicar`, {})).status, 202);
  assert.equal((await esperar()).estado, 'pronto');

  const lead = (await json(`/api/leads/${id}`)).corpo.lead;
  assert.equal(lead.status, 'enviar');
  assert.equal(lead.publicUrl, 'https://previas.pages.dev/mk');
  assert.match(lead.previaCriada, /^\d{4}-\d{2}-\d{2}$/);
  assert.deepEqual(chamadas.map(([nome]) => nome), ['renovar', 'conferirFonte', 'compilar', 'conferirSaida', 'podar', 'publicar']);
  assert.deepEqual(chamadas.find(([nome]) => nome === 'compilar')[1], { NEXT_PUBLIC_SITE_URL: 'https://previas.pages.dev', NEXT_PUBLIC_MEU_INSTAGRAM: 'meuarroba' });
  assert.deepEqual(chamadas.find(([nome]) => nome === 'podar')[1], ['mk']);
  assert.equal(chamadas.find(([nome]) => nome === 'publicar')[1], 'previas-barbearia');
});

test('falha no envio deixa o lead em Revisar sem endereço', async (t) => {
  const { json, enviar, id, esperar } = await abrirPublicacao(t, { falhaNoEnvio: true });
  await enviar('PUT', '/api/config', CONFIG_HOSPEDAGEM);
  await enviar('POST', `/api/leads/${id}/publicar`, {});
  const situacao = await esperar();
  assert.equal(situacao.estado, 'falhou');
  assert.match(situacao.erro, /Cloudflare recusou/);
  const lead = (await json(`/api/leads/${id}`)).corpo.lead;
  assert.equal(lead.status, 'revisar');
  assert.ok(!lead.publicUrl);
});

test('sem arroba do dono, projeto ou endereço não publica', async (t) => {
  const { json, enviar, id, chamadas } = await abrirPublicacao(t);
  for (const falta of ['instagram', 'projetoPages', 'enderecoPublicado']) {
    await enviar('PUT', '/api/config', { ...CONFIG_HOSPEDAGEM, [falta]: '' });
    const r = await enviar('POST', `/api/leads/${id}/publicar`, {});
    assert.equal(r.status, 400, falta);
    assert.equal((await enviar('POST', '/api/republicar', {})).status, 400, falta);
  }
  assert.deepEqual(chamadas, []);
  assert.equal((await json(`/api/leads/${id}`)).corpo.lead.status, 'revisar');
});

test('página feita por fora: salva o link e libera Enviar prospecção', async (t) => {
  const { enviar, id } = await abrirPublicacao(t);
  assert.equal((await enviar('PATCH', `/api/leads/${id}`, { status: 'enviar' })).status, 400);
  assert.equal((await enviar('PATCH', `/api/leads/${id}`, { dados: { publicUrl: 'javascript:alert(1)' } })).status, 400);
  assert.equal((await enviar('PATCH', `/api/leads/${id}`, { dados: { publicUrl: 'https://meusite.com/barbearia' } })).corpo.lead.publicUrl, 'https://meusite.com/barbearia');
  assert.equal((await enviar('PATCH', `/api/leads/${id}`, { status: 'enviar' })).corpo.lead.status, 'enviar');
});

test('republicar tira do ar quem saiu da lista e não renova ninguém', async (t) => {
  const { json, enviar, id, chamadas, loja } = await abrirPublicacao(t);
  await enviar('PUT', '/api/config', CONFIG_HOSPEDAGEM);
  await loja().update(id, (r) => { r.publicUrl = 'https://previas.pages.dev/mk'; });
  await loja().setStatus(id, 'cancelado');
  assert.equal((await enviar('POST', '/api/republicar', {})).status, 202);
  for (let i = 0; i < 100 && !chamadas.some(([nome]) => nome === 'publicar'); i++) await new Promise((ok) => setTimeout(ok, 20));
  assert.deepEqual(chamadas.map(([nome]) => nome), ['compilar', 'podar', 'publicar']);
  assert.deepEqual(chamadas.find(([nome]) => nome === 'podar')[1], []);
  assert.equal((await json('/api/republicar')).corpo.estado, 'pronto');
});

// Dois PCs: a publicação leva minutos; o que o outro PC fez nesse meio vale sobre a leitura antiga.
test('página descartada em outro PC durante a publicação não ganha endereço nem vai a Enviar prospecção', async (t) => {
  let mexer;
  const { json, enviar, id, esperar } = await abrirPublicacao(t, { aoPublicar: (loja) => mexer?.(loja) });
  await enviar('PUT', '/api/config', CONFIG_HOSPEDAGEM);
  mexer = async (loja) => {
    await loja.update(id, (r) => { r.slug = null; r.publicUrl = null; });
    await loja.setStatus(id, 'criar', { sistema: true });
  };
  await enviar('POST', `/api/leads/${id}/publicar`, {});
  assert.equal((await esperar()).estado, 'pronto');
  const lead = (await json(`/api/leads/${id}`)).corpo.lead;
  assert.equal(lead.status, 'criar');
  assert.equal(lead.slug, null);
  assert.ok(!lead.publicUrl);
  assert.ok(!lead.previaCriada);
});

test('lead que mudou de status em outro PC durante a publicação não volta a Enviar prospecção', async (t) => {
  let mexer;
  const { json, enviar, id, esperar } = await abrirPublicacao(t, { aoPublicar: (loja) => mexer?.(loja) });
  await enviar('PUT', '/api/config', CONFIG_HOSPEDAGEM);
  mexer = (loja) => loja.setStatus(id, 'cancelado');
  await enviar('POST', `/api/leads/${id}/publicar`, {});
  assert.equal((await esperar()).estado, 'pronto');
  const lead = (await json(`/api/leads/${id}`)).corpo.lead;
  assert.equal(lead.status, 'cancelado');
  assert.equal(lead.publicUrl, 'https://previas.pages.dev/mk'); // a mesma página foi ao ar
  assert.deepEqual(lead.historico.filter((h) => h.tipo === 'status').map((h) => h.para), ['criar', 'criando', 'revisar', 'cancelado']);
});

// Envio e acompanhamento: lead já publicado (Enviar prospecção) com as mensagens padrão.
async function abrirEnvio(t, whatsapp) {
  const app = await abrirPublicacao(t, { whatsapp });
  await app.enviar('PUT', '/api/config', CONFIG_HOSPEDAGEM);
  await app.enviar('POST', `/api/leads/${app.id}/publicar`, {});
  await app.esperar();
  const mensagem = (tipo) => app.json(`/api/leads/${app.id}/mensagem`);
  const enviei = (tipo, canal) => app.enviar('POST', `/api/leads/${app.id}/enviei`, { tipo, canal });
  const lead = async () => (await app.json(`/api/leads/${app.id}`)).corpo.lead;
  return { ...app, mensagem, enviei, lead };
}

test('Enviei registra canal e data e muda o status', async (t) => {
  const { mensagem, enviei, lead, loja, id } = await abrirEnvio(t);
  const abertura = (await mensagem()).corpo;
  assert.equal(abertura.tipo, 'abertura');
  assert.equal(abertura.texto, 'Opa, MK Barbearia! Tudo bem?');
  assert.equal(abertura.whatsapp, `https://wa.me/5533988398451?text=${encodeURIComponent(abertura.texto)}`);
  assert.equal(abertura.instagram, 'https://ig.me/m/mkbarbearia82');
  assert.equal(abertura.precisaRenovar, false);

  assert.equal((await enviei('abertura', 'telegram')).status, 400);
  assert.equal((await enviei('apresentacao', 'whatsapp')).status, 409); // não é a mensagem da vez
  assert.equal((await lead()).status, 'enviar');
  assert.equal((await enviei('abertura', 'whatsapp')).status, 200);
  let atual = await lead();
  assert.equal(atual.status, 'abordado');
  const envio = atual.historico.findLast((h) => h.tipo === 'envio');
  assert.deepEqual([envio.canal, envio.mensagem], ['whatsapp', abertura.texto]);
  assert.match(envio.em, /^\d{4}-\d{2}-\d{2}T/);

  const apresentacao = (await mensagem()).corpo;
  assert.equal(apresentacao.tipo, 'apresentacao');
  assert.match(apresentacao.texto, /https:\/\/previas\.pages\.dev\/mk/);
  assert.equal((await enviei('apresentacao', 'instagram')).status, 200);
  atual = await lead();
  assert.equal(atual.status, 'apresentado');
  assert.ok(atual.apresentadoEm);

  assert.equal((await mensagem()).status, 400); // nada devido no dia da apresentação
  await loja().update(id, (r) => { r.apresentadoEm = new Date(Date.now() - 3 * 86400000).toISOString(); });
  assert.equal((await mensagem()).corpo.tipo, 'follow2');
  assert.equal((await enviei('follow2', 'whatsapp')).status, 200);
  atual = await lead();
  assert.equal(atual.status, 'apresentado');
  assert.deepEqual(atual.followups, [2]);
  assert.equal((await mensagem()).status, 400); // o do dia 2 já foi
});

// WhatsApp conectado: o envio e a leitura das respostas passam pelo objeto injetado (nenhum Baileys nos testes).
function falsoWhatsapp({ conectado = true, erroNoEnvio = null, aoEnviar } = {}) {
  const enviados = [], chamadas = [];
  let ouvinte;
  return {
    enviados, chamadas, receber: (mensagem) => ouvinte(mensagem),
    estado: () => ({ estado: conectado ? 'conectado' : 'desconectado' }),
    async desconectar() { chamadas.push('desconectar'); }, async retomar() {},
    aoReceber: (f) => { ouvinte = f; },
    conectar() { chamadas.push('conectar'); },
    async enviar(telefone, texto) { if (erroNoEnvio) throw erroNoEnvio; enviados.push([telefone, texto]); await aoEnviar?.(); },
  };
}

test('enviar pelo WhatsApp conectado manda, anota e anda com o status', async (t) => {
  const zap = falsoWhatsapp();
  const { mensagem, lead, enviar, id } = await abrirEnvio(t, zap);
  const abertura = (await mensagem()).corpo;
  assert.equal(abertura.whatsappAutomatico, true);
  const mandar = (tipo) => enviar('POST', `/api/leads/${id}/enviar-whatsapp`, { tipo });
  assert.equal((await mandar('apresentacao')).status, 409); // não é a da vez
  assert.equal((await enviar('POST', `/api/leads/${id}/enviar-whatsapp`, { tipo: 'abertura', canal: 'x' })).status, 400);
  assert.deepEqual(zap.enviados, []);
  assert.equal((await mandar('abertura')).status, 200);
  assert.deepEqual(zap.enviados, [['(33) 98839-8451', 'Opa, MK Barbearia! Tudo bem?']]);
  const atual = await lead();
  assert.equal(atual.status, 'abordado');
  assert.equal(atual.historico.findLast((h) => h.tipo === 'envio').canal, 'whatsapp');
});

test('envio quando outro PC já andou com o lead não faz o status voltar', async (t) => {
  let mexer;
  const zap = falsoWhatsapp({ aoEnviar: () => mexer?.() });
  const { lead, enviar, id, loja } = await abrirEnvio(t, zap);
  mexer = () => loja().setStatus(id, 'apresentado'); // o outro PC mandou abertura e apresentação enquanto este enviava
  assert.equal((await enviar('POST', `/api/leads/${id}/enviar-whatsapp`, { tipo: 'abertura' })).status, 200);
  const atual = await lead();
  assert.equal(atual.status, 'apresentado');
  assert.equal(atual.historico.findLast((h) => h.tipo === 'envio').mensagem, 'Opa, MK Barbearia! Tudo bem?'); // o envio fica anotado
  assert.ok(!atual.historico.some((h) => h.para === 'abordado'));
});

test('falha no envio pelo WhatsApp não anota nem muda o status', async (t) => {
  const erro = Object.assign(new Error('Espere 20 s antes do próximo envio.'), { status: 429 });
  const { lead, enviar, id } = await abrirEnvio(t, falsoWhatsapp({ erroNoEnvio: erro }));
  const resposta = await enviar('POST', `/api/leads/${id}/enviar-whatsapp`, { tipo: 'abertura' });
  assert.equal(resposta.status, 429);
  assert.match(resposta.corpo.error, /Espere 20 s/);
  const atual = await lead();
  assert.equal(atual.status, 'enviar');
  assert.ok(!atual.historico.some((h) => h.tipo === 'envio'));
});

test('sem WhatsApp conectado a mensagem não oferece o envio automático', async (t) => {
  const { mensagem } = await abrirEnvio(t, falsoWhatsapp({ conectado: false }));
  assert.equal((await mensagem()).corpo.whatsappAutomatico, false);
});

test('resposta do lead entra no histórico, vira tarefa e some quando o dono responde', async (t) => {
  const zap = falsoWhatsapp();
  const { lead, enviar, json, id } = await abrirEnvio(t, zap);
  await enviar('POST', `/api/leads/${id}/enviar-whatsapp`, { tipo: 'abertura' });
  await zap.receber({ telefone: '5533999999999', texto: 'de outra pessoa', daMim: false, em: '2026-12-16T10:00:00.000Z' }); // telefone desconhecido: ignorado
  assert.ok(!(await lead()).respondeuEm);

  // 553388398451: o mesmo celular sem o 9, como o WhatsApp entrega números antigos
  await zap.receber({ telefone: '553388398451', texto: 'Opa!\u0007 Fala aí', daMim: false, em: '2026-12-16T10:00:00.000Z' });
  const respondeu = await lead();
  assert.equal(respondeu.respondeuEm, '2026-12-16T10:00:00.000Z');
  assert.equal(respondeu.status, 'abordado'); // a intenção da resposta só o dono sabe
  assert.equal(respondeu.historico.findLast((h) => h.tipo === 'resposta').texto, 'Respondeu pelo WhatsApp: Opa!  Fala aí');
  assert.deepEqual((await json('/api/inicio')).corpo.hoje[0], { leadId: id, nome: 'MK Barbearia', acao: 'Responder no WhatsApp' });

  await zap.receber({ telefone: '5533988398451', texto: 'respondi pelo celular', daMim: true, em: '2026-12-16T11:00:00.000Z' });
  assert.equal((await lead()).respondeuEm, null);
  assert.ok(!(await json('/api/inicio')).corpo.hoje.some((h) => h.acao === 'Responder no WhatsApp'));
});

test('conectar e desconectar o WhatsApp pelas Configurações', async (t) => {
  const zap = falsoWhatsapp({ conectado: false });
  const { json, enviar } = await abrir(t, { whatsapp: zap });
  assert.deepEqual((await json('/api/integracoes')).corpo.whatsapp, { estado: 'desconectado' });
  assert.equal((await enviar('POST', '/api/integracoes/whatsapp/conectar', {})).status, 202);
  assert.equal((await enviar('POST', '/api/integracoes/whatsapp/desconectar', {})).status, 202);
  assert.deepEqual(zap.chamadas, ['conectar', 'desconectar']);
});

test('apresentação com prévia antiga pede renovação antes', async (t) => {
  const { mensagem, enviei, lead, loja, id } = await abrirEnvio(t);
  await enviei('abertura', 'whatsapp');
  await loja().update(id, (r) => { r.previaCriada = '2020-01-01'; });
  const { corpo } = await mensagem();
  assert.equal(corpo.tipo, 'apresentacao');
  assert.equal(corpo.precisaRenovar, true);
  assert.equal((await enviei('apresentacao', 'whatsapp')).status, 409);
  assert.equal((await lead()).status, 'abordado');
});

test('preço e fechamento seguem no mesmo status depois de Enviei', async (t) => {
  const { mensagem, enviei, lead, loja, id } = await abrirEnvio(t);
  await loja().setStatus(id, 'preco');
  const preco = (await mensagem()).corpo;
  assert.equal(preco.tipo, 'preco');
  assert.match(preco.texto, /Isso é só uma prévia/);
  assert.match(preco.texto, /R\$ 197 \+ R\$ 29,90 por mês/);
  assert.equal((await enviei('preco', 'whatsapp')).status, 200);
  assert.equal((await lead()).status, 'preco');
  await loja().setStatus(id, 'aceitou');
  assert.equal((await mensagem()).corpo.tipo, 'fechamento');
  assert.equal((await enviei('fechamento', 'whatsapp')).status, 200);
  assert.equal((await lead()).status, 'aceitou');
  await loja().setStatus(id, 'revisar');
  assert.equal((await mensagem()).status, 400); // sem mensagem nesse status
});

test('CRM fechado no meio: a pasta pela metade sai do caminho e o ajuste volta atrás', async (t) => {
  const raiz = await fs.mkdtemp(path.join(os.tmpdir(), 'crm-int-'));
  t.after(() => fs.rm(raiz, { recursive: true, force: true }));
  const gravar = async (arquivo, texto) => { await fs.mkdir(path.dirname(arquivo), { recursive: true }); await fs.writeFile(arquivo, texto); };
  const { json, enviar, server, dataDir } = await abrir(t, { raiz, criador: () => ({ criar: async () => {}, ajustar: async () => {} }) });
  const id = await leadAprovado(json, enviar);
  // criação interrompida: sobrou app/mkbarbearia82 sem página inteira
  await gravar(path.join(raiz, 'app/mkbarbearia82/page.tsx'), 'meia');
  await gravar(path.join(dataDir, 'fila.json'), JSON.stringify([{ tipo: 'criar', leadId: id, dados: { nome: 'MK Barbearia', instagram: '@mkbarbearia82' }, estado: 'rodando', progresso: 'x', erro: null }]));
  await server.retomarFila();
  assert.ok(!(await fs.access(path.join(raiz, 'app/mkbarbearia82')).then(() => true, () => false)));
  const [guardada] = await fs.readdir(path.join(raiz, '_work/mkbarbearia82'));
  assert.match(guardada, /^interrompida-/);
  const { corpo } = await json(`/api/leads/${id}/criacao`);
  assert.equal(corpo.estado, 'falhou');
  assert.match(corpo.erro, /Interrompida/);
});

test('ajuste interrompido volta a versão anterior e o lead segue em Revisar', async (t) => {
  const raiz = await fs.mkdtemp(path.join(os.tmpdir(), 'crm-int-'));
  t.after(() => fs.rm(raiz, { recursive: true, force: true }));
  const gravar = async (arquivo, texto) => { await fs.mkdir(path.dirname(arquivo), { recursive: true }); await fs.writeFile(arquivo, texto); };
  let loja;
  const criador = ({ store }) => { loja = store; return { criar: async () => {}, ajustar: async () => {} }; };
  const { json, enviar, server, dataDir } = await abrir(t, { raiz, criador });
  const id = await leadAprovado(json, enviar);
  await loja.update(id, (r) => { r.slug = 'mk'; });
  await loja.setStatus(id, 'criando', { sistema: true });
  await gravar(path.join(raiz, 'app/mk/page.tsx'), 'pela metade');
  await gravar(path.join(raiz, '_work/mk/anterior/app/page.tsx'), 'versão boa');
  await gravar(path.join(dataDir, 'fila.json'), JSON.stringify([{ tipo: 'ajustar', leadId: id, dados: { texto: 'x' }, estado: 'rodando', progresso: 'x', erro: null }]));
  await server.retomarFila();
  assert.equal(await fs.readFile(path.join(raiz, 'app/mk/page.tsx'), 'utf8'), 'versão boa');
  assert.equal((await json(`/api/leads/${id}`)).corpo.lead.status, 'revisar');
  assert.match((await json(`/api/leads/${id}/criacao`)).corpo.erro, /Interrompida/);
});

test('conferência que acha problema barra a publicação, antes e depois do build', async (t) => {
  for (const etapa of ['conferirFonte', 'conferirSaida']) {
    const { enviar, id, chamadas, esperar, json } = await abrirPublicacao(t, { problemas: { [etapa]: ['app/mk/page.tsx: proibido (wa.me).'] } });
    await enviar('PUT', '/api/config', CONFIG_HOSPEDAGEM);
    await enviar('POST', `/api/leads/${id}/publicar`, {});
    const situacao = await esperar();
    assert.equal(situacao.estado, 'falhou', etapa);
    assert.match(situacao.erro, /wa\.me/);
    assert.ok(!chamadas.some(([nome]) => nome === 'publicar'), `${etapa}: nada vai ao ar`);
    assert.equal(chamadas.some(([nome]) => nome === 'compilar'), etapa === 'conferirSaida');
    const lead = (await json(`/api/leads/${id}`)).corpo.lead;
    assert.equal(lead.status, 'revisar');
    assert.ok(!lead.publicUrl);
  }
});

test('página em revisão não vai ao ar com a publicação de outro lead', async (t) => {
  const { enviar, id, chamadas, loja, json } = await abrirPublicacao(t);
  await enviar('PUT', '/api/config', CONFIG_HOSPEDAGEM);
  // já publicado antes, voltou para Revisar e pode ter ajuste sem conferir
  await loja().update(id, (r) => { r.publicUrl = 'https://previas.pages.dev/mk'; r.previaCriada = '2026-12-01'; });
  assert.equal((await enviar('POST', '/api/republicar', {})).status, 202);
  for (let i = 0; i < 100 && !chamadas.some(([nome]) => nome === 'publicar'); i++) await new Promise((ok) => setTimeout(ok, 20));
  assert.deepEqual(chamadas.find(([nome]) => nome === 'podar')[1], []);
  // descartar a página limpa o endereço velho
  assert.equal((await enviar('POST', `/api/leads/${id}/descartar-pagina`, {})).status, 200);
  const lead = (await json(`/api/leads/${id}`)).corpo.lead;
  assert.ok(!lead.publicUrl && !lead.previaCriada);
});

// ---- Conferência dos leads ----
function conferenciaFalsa({ portao } = {}) {
  const chamadas = [];
  const conferencia = async (lead) => {
    chamadas.push(lead.nome);
    if (portao) await portao;
    return {
      conferidoEm: `2026-12-15T12:00:0${chamadas.length}.000Z`,
      site: { estado: 'sem_site', url: null },
      instagram: { estado: 'achado_no_site', url: 'https://www.instagram.com/achado/' },
      whatsapp: { tipo: 'celular', link: 'https://wa.me/5533988398451' },
    };
  };
  return { chamadas, conferencia };
}
const esperarConferencia = async (json) => {
  for (let i = 0; i < 100; i++) {
    const { corpo } = await json('/api/conferir');
    if (corpo.status === 'completed' || corpo.status === 'failed') return corpo;
    await new Promise((resolve) => setTimeout(resolve, 20));
  }
  throw new Error('A conferência não terminou.');
};

test('conferir um lead grava o resultado, preenche o Instagram vazio e não troca o que o dono editou', async (t) => {
  const { chamadas, conferencia } = conferenciaFalsa();
  const { json, enviar } = await abrir(t, { conferencia });
  const [{ id }] = (await json('/api/leads')).corpo.leads;

  const primeira = await enviar('POST', `/api/leads/${id}/conferir`, {});
  assert.equal(primeira.status, 200);
  assert.equal(primeira.corpo.lead.conferencia.instagram.estado, 'achado_no_site');
  assert.equal(primeira.corpo.lead.instagram, 'https://www.instagram.com/achado/');

  await enviar('PATCH', `/api/leads/${id}`, { dados: { instagram: 'https://www.instagram.com/meu.ig/', telefone: '(33) 91111-2222' } });
  const segunda = (await enviar('POST', `/api/leads/${id}/conferir`, {})).corpo.lead;
  assert.equal(segunda.instagram, 'https://www.instagram.com/meu.ig/');
  assert.equal(segunda.telefone, '(33) 91111-2222');
  assert.equal(segunda.conferencia.conferidoEm, '2026-12-15T12:00:02.000Z');
  assert.equal(segunda.historico.filter((h) => h.tipo === 'conferencia').length, 2);
  assert.equal(chamadas.length, 2);
});

test('conferir não troca o Instagram que outro PC preencheu enquanto conferia', async (t) => {
  let liberar;
  const portao = new Promise((resolve) => { liberar = resolve; });
  const { chamadas, conferencia } = conferenciaFalsa({ portao });
  const { json, enviar } = await abrir(t, { conferencia });
  const [{ id }] = (await json('/api/leads')).corpo.leads;
  const conferindo = enviar('POST', `/api/leads/${id}/conferir`, {});
  for (let i = 0; i < 200 && !chamadas.length; i++) await new Promise((ok) => setTimeout(ok, 10));
  assert.equal(chamadas.length, 1); // a conferência já leu o lead (sem Instagram) e está no site
  await enviar('PATCH', `/api/leads/${id}`, { dados: { instagram: 'https://www.instagram.com/do.outro.pc/' } });
  liberar();
  const { corpo } = await conferindo;
  assert.equal(corpo.lead.instagram, 'https://www.instagram.com/do.outro.pc/');
  assert.equal(corpo.lead.conferencia.instagram.estado, 'achado_no_site');
});

test('conferir todos confere só quem ainda não foi conferido e recusa uma segunda rodada em andamento', async (t) => {
  let liberar;
  const portao = new Promise((resolve) => { liberar = resolve; });
  const { chamadas, conferencia } = conferenciaFalsa({ portao });
  const { json, enviar } = await abrir(t, { conferencia });

  assert.equal((await enviar('POST', '/api/conferir', {})).status, 202);
  assert.equal((await enviar('POST', '/api/conferir', {})).status, 409);
  liberar();
  const fim = await esperarConferencia(json);
  assert.equal(fim.status, 'completed');
  assert.equal(fim.total, 1);
  assert.equal(fim.feitos, 1);

  assert.equal((await enviar('POST', '/api/conferir', {})).status, 202);
  assert.equal((await esperarConferencia(json)).total, 0);
  assert.equal(chamadas.length, 1);
});

test('ao terminar uma captura, os leads novos são conferidos sozinhos', async (t) => {
  const { chamadas, conferencia } = conferenciaFalsa();
  const { json, enviar, esperarJob } = await abrir(t, {
    conferencia, capturarMaps: async (consulta) => ({ consulta, leads: [doMaps('Barbearia Dois', 'dois')] }),
  });
  await enviar('POST', '/api/capturas', { fonte: 'maps', segmento: 'Barbearias', cidade: 'GV', limite: 5 });
  await esperarJob(['completed']);
  await esperarConferencia(json);
  assert.ok(chamadas.includes('Barbearia Dois'));
  assert.ok((await json('/api/leads')).corpo.leads.every((lead) => lead.conferencia));
});

test('início traz WhatsApp, entrada, captados no mês e por semana', async (t) => {
  const { json, enviar, banco } = await abrir(t, { semente: false });
  const diasAtras = (n) => new Date(Date.now() - n * 86400000).toISOString();
  const mesDe = (iso) => new Intl.DateTimeFormat('en-CA', { timeZone: 'America/Sao_Paulo' }).format(new Date(iso)).slice(0, 7);
  const antes = (mes) => { const [a, m] = mes.split('-').map(Number); return m === 1 ? `${a - 1}-12` : `${a}-${String(m - 1).padStart(2, '0')}`; };
  const datas = [diasAtras(0), diasAtras(8), diasAtras(40)];
  await semear(banco, [{ id: 'maps-datas', consulta: 'x', leads: [
    { ...doMaps('Hoje', 'hh'), capturado_em: datas[0] },
    { ...doMaps('Semana passada', 'ss'), telefone: '(33) 3271-0000', capturado_em: datas[1] },
    { ...doMaps('Antiga', 'aa'), capturado_em: datas[2] },
  ] }]);
  const { corpo: { leads } } = await json('/api/leads');
  const antiga = leads.find((lead) => lead.nome === 'Antiga');
  assert.equal((await enviar('PATCH', `/api/leads/${antiga.id}`, { status: 'cliente' })).status, 200);

  const { corpo: inicio } = await json('/api/inicio');
  assert.equal(inicio.comWhatsapp, 2);
  assert.equal(inicio.entradaCents, 19700);
  assert.equal(inicio.receitaCents, 2990);
  assert.deepEqual(inicio.porSemana, [0, 0, 1, 0, 0, 0, 1, 1]);
  const hoje = mesDe(datas[0]);
  assert.deepEqual(inicio.captados, {
    mes: datas.filter((d) => mesDe(d) === hoje).length, anterior: datas.filter((d) => mesDe(d) === antes(hoje)).length,
  });
});

test('início não quebra com data de captura inválida', async (t) => {
  const { json, banco } = await abrir(t, { semente: false });
  await semear(banco, [{ id: 'maps-ruim', consulta: 'x', leads: [{ ...doMaps('Data ruim', 'dd'), capturado_em: 'ontem' }] }]);
  const { status, corpo } = await json('/api/inicio');
  assert.equal(status, 200);
  assert.equal(corpo.leads, 1);
  // Data que o banco não aceitaria (timestamptz) vira a da captura, agora (store.cjs): o lead entra na semana atual.
  assert.deepEqual(corpo.porSemana, [...Array(7).fill(0), 1]);
});

test('banco fora do ar vira 502 e o servidor continua de pé', async (t) => {
  const { json } = await abrir(t, {
    semente: false,
    supabase: supabaseFalso({ falhar: (tabela, op) => (op === 'select' && tabela === 'crm_leads' ? new Error('fetch failed') : null) }),
  });
  const leads = await json('/api/leads');
  assert.equal(leads.status, 502);
  assert.match(leads.corpo.error, /banco de dados/);
  assert.equal((await json('/api/config')).status, 200);
  assert.equal((await json('/api/leads')).status, 502); // continua respondendo
});

test('erro 502 do banco fica registrado no console em uma linha', async (t) => {
  const { json } = await abrir(t, {
    semente: false,
    supabase: supabaseFalso({ falhar: (tabela, op) => (op === 'select' && tabela === 'crm_leads' ? new Error('fetch failed') : null) }),
  });
  const linhas = [];
  t.mock.method(console, 'error', (...args) => linhas.push(args));
  assert.equal((await json('/api/leads')).status, 502);
  t.mock.restoreAll();
  const do502 = linhas.filter((args) => args.some((a) => /fetch failed/.test(String(a))));
  assert.equal(do502.length, 1);
  assert.equal(do502[0].length, 1);
  assert.equal(typeof do502[0][0], 'string');
  assert.ok(!do502[0][0].includes('\n'), 'uma linha só');
  assert.match(do502[0][0], /502.*GET \/api\/leads.*banco de dados: fetch failed/);
});
