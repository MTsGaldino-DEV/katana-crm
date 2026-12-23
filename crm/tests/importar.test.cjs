const assert = require('node:assert/strict');
const test = require('node:test');
const fs = require('node:fs/promises');
const os = require('node:os');
const path = require('node:path');
const { createHash } = require('node:crypto');
const { createStore } = require('../lib/store.cjs');
const { criarBanco } = require('../lib/banco.cjs');
const { supabaseFalso } = require('./fixtures/supabase-falso.cjs');
const { semear } = require('./fixtures/semear.cjs');
const { importar, lerArgumentos } = require('../scripts/importar-supabase.cjs');

const precos = async () => ({ entradaCents: 19700, mensalidadeCents: 2990 });

// Mesma conta de identidade() em store.cjs para um lead com link do Maps /data=!1s<lugar>.
const idDe = (lugar) => createHash('sha256').update(`maps:place:${lugar}`).digest('hex');
const doMaps = (nome, lugar, extra = {}) => ({
  nome, telefone: '(33) 98839-8451', endereco: 'Rua A, 1', site: null,
  google_maps_url: `https://www.google.com/maps/place/x/data=!4m7!3m6!1s${lugar}!8m2`,
  origem: 'Google Maps', capturado_em: '2026-12-01T10:00:00.000Z', ...extra,
});
const registro = (extra = {}) => ({
  status: 'avaliar', motivoPerda: null, entradaCents: null, mensalidadeCents: null, apresentadoEm: null,
  followups: [], notas: '', revisao: null, historico: [], ...extra,
});
const entrada = (em, texto = 'x') => ({ em, tipo: 'nota', texto });

// Pasta temporária no formato antigo de crm/data/. Nunca toca o crm/data/ de verdade.
async function pastaDeDados({ capturas = {}, stages, config } = {}) {
  const dir = await fs.mkdtemp(path.join(os.tmpdir(), 'crm-importar-'));
  await fs.mkdir(path.join(dir, 'capturas', '.crm'), { recursive: true });
  for (const [nome, conteudo] of Object.entries(capturas)) {
    await fs.writeFile(path.join(dir, 'capturas', `${nome}.json`), typeof conteudo === 'string' ? conteudo : JSON.stringify(conteudo));
  }
  if (stages !== undefined) await fs.writeFile(path.join(dir, 'capturas', '.crm', 'stages.json'), JSON.stringify(stages));
  if (config !== undefined) await fs.writeFile(path.join(dir, 'config.json'), JSON.stringify(config));
  return dir;
}

function novoBanco() {
  const supabase = supabaseFalso();
  const banco = criarBanco(supabase);
  return { supabase, banco, store: createStore(banco, { precos }) };
}

const captura = (leads) => ({ consulta: 'barbearias em gv', leads });
const ID_A = idDe('0xaa:0x1');

test('importa capturas e preserva o status e o histórico do arquivo', async () => {
  const dir = await pastaDeDados({
    capturas: { 'maps-a': captura([doMaps('Barbearia A', '0xaa:0x1')]) },
    stages: { [ID_A]: registro({ status: 'subir', notas: 'ligar de manhã', historico: [entrada('2026-12-05T10:00:00.000Z'), entrada('2026-12-06T10:00:00.000Z')] }) },
  });
  const { banco, store } = novoBanco();
  const resumo = await importar({ dataDir: dir, banco, precos });
  assert.equal(resumo.capturas, 1);
  assert.equal(resumo.leads, 1);
  assert.equal(resumo.status, 1);
  assert.equal(resumo.pulados, 0);
  const lead = await store.getLead(ID_A);
  assert.equal(lead.status, 'subir');
  assert.equal(lead.notas, 'ligar de manhã');
  assert.equal(lead.historico.length, 2);
  assert.equal(lead.nome, 'Barbearia A');
});

test('rodar duas vezes não duplica nada', async () => {
  const dir = await pastaDeDados({
    capturas: { 'maps-a': captura([doMaps('Barbearia A', '0xaa:0x1')]) },
    stages: { [ID_A]: registro({ status: 'subir', historico: [entrada('2026-12-05T10:00:00.000Z')] }) },
  });
  const { banco, supabase, store } = novoBanco();
  const primeira = await importar({ dataDir: dir, banco, precos });
  const leadAntes = await store.getLead(ID_A);
  const linhas = supabase.tabelas.crm_leads.length;
  const segunda = await importar({ dataDir: dir, banco, precos });
  assert.equal(segunda.capturas, 0);
  assert.equal(segunda.leads, primeira.leads);
  assert.equal(segunda.status, 0);
  assert.equal(supabase.tabelas.crm_leads.length, linhas);
  assert.equal(supabase.tabelas.crm_capturas.length, 1);
  assert.deepEqual(await store.getLead(ID_A), leadAntes);
});

test('lead que já está no banco com histórico mais novo não é sobrescrito', async () => {
  const dir = await pastaDeDados({
    capturas: { 'maps-a': captura([doMaps('Barbearia A', '0xaa:0x1')]) },
    stages: { [ID_A]: registro({ status: 'criar', historico: [entrada('2026-12-10T10:00:00.000Z')] }) },
  });
  const { banco, store } = novoBanco();
  await semear(banco, [{ id: 'maps-a', ...captura([doMaps('Barbearia A', '0xaa:0x1')]) }], { precos });
  const [gravado] = await banco.listarLeads();
  assert.equal(await banco.atualizarLead({ ...gravado, status: 'enviar', historico: [entrada('2026-12-21T10:00:00.000Z')] }, gravado.atualizadoEm), true);

  const resumo = await importar({ dataDir: dir, banco, precos });
  assert.equal(resumo.pulados, 1);
  assert.equal(resumo.status, 0);
  const lead = await store.getLead(ID_A);
  assert.equal(lead.status, 'enviar');
  assert.equal(lead.historico[0].em, '2026-12-21T10:00:00.000Z');
});

test('registro sem lead vira órfão e não quebra', async () => {
  const sem = 'f'.repeat(64);
  const dir = await pastaDeDados({
    capturas: { 'maps-a': captura([doMaps('Barbearia A', '0xaa:0x1')]) },
    stages: { [sem]: registro({ status: 'subir' }), [ID_A]: registro({ status: 'criar' }) },
  });
  const { banco, store } = novoBanco();
  const resumo = await importar({ dataDir: dir, banco, precos });
  assert.deepEqual(resumo.orfaos, [sem]);
  assert.equal(resumo.status, 1);
  assert.equal((await store.getLead(ID_A)).status, 'criar');
});

test('--dry-run não grava', async () => {
  const dir = await pastaDeDados({
    capturas: { 'maps-a': captura([doMaps('Barbearia A', '0xaa:0x1')]) },
    stages: { [ID_A]: registro({ status: 'subir', historico: [entrada('2026-12-05T10:00:00.000Z')] }) },
    config: { entradaCents: 25000 },
  });
  const { banco, supabase } = novoBanco();
  const resumo = await importar({ dataDir: dir, banco, precos, dryRun: true });
  assert.equal(supabase.tabelas.crm_leads.length, 0);
  assert.equal(supabase.tabelas.crm_capturas.length, 0);
  assert.equal(supabase.tabelas.crm_config.length, 0);
  // O resumo é o mesmo que a importação de verdade daria.
  assert.deepEqual({ ...resumo, dryRun: undefined }, { capturas: 1, capturasPuladas: 0, leads: 1, status: 1, pulados: 0, orfaos: [], orfaosDetalhe: [], duplicados: [], idsTrocados: [], config: true, avisos: [], dryRun: undefined });
});

test('--dry-run sobre um banco já preenchido não muda nenhuma tabela', async () => {
  const dir = await pastaDeDados({
    capturas: { 'maps-a': captura([doMaps('Barbearia A', '0xaa:0x1')]), 'maps-b': captura([doMaps('Barbearia B', '0xbb:0x2', { telefone: '(33) 91111-2222' })]) },
    stages: { [ID_A]: registro({ status: 'subir' }) },
    config: { entradaCents: 25000 },
  });
  const { banco, supabase } = novoBanco();
  await semear(banco, [{ id: 'maps-a', ...captura([doMaps('Barbearia A', '0xaa:0x1')]) }], { precos });
  const antes = JSON.stringify(supabase.tabelas);
  const resumo = await importar({ dataDir: dir, banco, precos, dryRun: true });
  assert.equal(JSON.stringify(supabase.tabelas), antes);
  assert.equal(resumo.capturas, 1);
  assert.equal(resumo.leads, 2);
  assert.equal(resumo.status, 1);
});

test('config só entra se o banco não tiver', async () => {
  const { banco } = novoBanco();
  const primeira = await pastaDeDados({ config: { entradaCents: 25000, mensalidadeCents: 3500 } });
  const segunda = await pastaDeDados({ config: { entradaCents: 99900 } });
  assert.equal((await importar({ dataDir: primeira, banco, precos })).config, true);
  assert.equal((await importar({ dataDir: segunda, banco, precos })).config, false);
  assert.deepEqual(await banco.lerConfig(), { entradaCents: 25000, mensalidadeCents: 3500 });
});

test('captura que já existe no banco é pulada sem 409', async () => {
  const dir = await pastaDeDados({
    capturas: { 'maps-a': captura([doMaps('Barbearia A', '0xaa:0x1')]), 'maps-b': captura([doMaps('Barbearia B', '0xbb:0x2', { telefone: '(33) 91111-2222' })]) },
  });
  const { banco, supabase } = novoBanco();
  await semear(banco, [{ id: 'maps-a', ...captura([doMaps('Barbearia A', '0xaa:0x1')]) }], { precos });
  const resumo = await importar({ dataDir: dir, banco, precos });
  assert.equal(resumo.capturas, 1);
  assert.equal(resumo.capturasPuladas, 1);
  assert.equal(resumo.leads, 2);
  assert.deepEqual(supabase.tabelas.crm_capturas.map((c) => c.id).sort(), ['maps-a', 'maps-b']);
});

test('campo do registro sem coluna sobrevive pelo extras, e os demais campos também', async () => {
  const dir = await pastaDeDados({
    capturas: { 'maps-a': captura([doMaps('Barbearia A', '0xaa:0x1')]) },
    stages: { [ID_A]: registro({
      status: 'perdido', motivoPerda: 'sem interesse', naoAchado: true, suposto: 'Barbearia A?', previaCriada: '2026-12-03T10:00:00.000Z',
      slug: 'barbearia-a', publicUrl: 'https://exemplo.com/a', analise: { nota: 7 }, conferencia: { ok: true }, excluido: false,
      entradaCents: 19700, mensalidadeCents: 2990, apresentadoEm: '2026-12-04T10:00:00.000Z', followups: [{ dia: 2 }],
    }) },
  });
  const { banco, store } = novoBanco();
  await importar({ dataDir: dir, banco, precos });
  const lead = await store.getLead(ID_A);
  assert.equal(lead.naoAchado, true);
  assert.equal(lead.suposto, 'Barbearia A?');
  assert.deepEqual(lead.analise, { nota: 7 });
  assert.equal(lead.slug, 'barbearia-a');
  assert.equal(lead.publicUrl, 'https://exemplo.com/a');
  assert.deepEqual(lead.conferencia, { ok: true });
  assert.equal(lead.status, 'perdido');
  assert.equal(lead.motivoPerda, 'sem interesse');
  assert.equal(lead.apresentadoEm, '2026-12-04T10:00:00.000Z');
  assert.deepEqual(lead.followups, [{ dia: 2 }]);
});

test('registro com a chave de outra identidade do lead acha o lead', async () => {
  // Mesmo telefone no Maps e no OSM: um lead só, com duas identidades. O registro usa a segunda.
  const idOsm = createHash('sha256').update('osm:https://www.openstreetmap.org/node/1').digest('hex');
  const dir = await pastaDeDados({
    capturas: {
      'maps-a': captura([doMaps('Barbearia A', '0xaa:0x1')]),
      'osm-a': { fonte: 'osm', consulta: 'osm', capturado_em: '2026-12-02T10:00:00.000Z', leads: [{ nome: 'Barbearia A', telefone: '33988398451', osm_url: 'https://www.openstreetmap.org/node/1', capturado_em: '2026-12-02T10:00:00.000Z' }] },
    },
    stages: { [idOsm]: registro({ status: 'subir' }) },
  });
  const { banco, store } = novoBanco();
  const resumo = await importar({ dataDir: dir, banco, precos });
  assert.deepEqual(resumo.orfaos, []);
  assert.equal(resumo.leads, 1);
  assert.equal((await store.getLead(ID_A)).status, 'subir');
  // O CRM antigo mostrava este lead com o id do registro; no banco o id é o da primeira captura.
  assert.deepEqual(resumo.idsTrocados, [{ de: idOsm, para: ID_A }]);
  assert.deepEqual(resumo.duplicados, []);
});

test('arquivo de status inválido interrompe antes de gravar qualquer coisa', async () => {
  const dir = await pastaDeDados({
    capturas: { 'maps-a': captura([doMaps('Barbearia A', '0xaa:0x1')]) },
    stages: { [ID_A]: { status: 'inventado', notas: '', historico: [], followups: [] } },
  });
  const { banco, supabase } = novoBanco();
  await assert.rejects(importar({ dataDir: dir, banco, precos }), /status/i);
  assert.equal(supabase.tabelas.crm_leads.length, 0);
  assert.equal(supabase.tabelas.crm_capturas.length, 0);
});

test('captura ilegível vira aviso e as outras entram', async () => {
  const dir = await pastaDeDados({
    capturas: { 'maps-a': captura([doMaps('Barbearia A', '0xaa:0x1')]), 'maps-quebrada': '{ não é json' },
  });
  const { banco } = novoBanco();
  const resumo = await importar({ dataDir: dir, banco, precos });
  assert.equal(resumo.capturas, 1);
  assert.equal(resumo.avisos.length, 1);
  assert.match(resumo.avisos[0], /maps-quebrada\.json/);
});

test('capturas entram da mais antiga para a mais nova (vale o primeiro capturado)', async () => {
  const antiga = captura([doMaps('Nome Antigo', '0xaa:0x1', { capturado_em: '2026-11-01T10:00:00.000Z' })]);
  const nova = captura([doMaps('Nome Novo', '0xaa:0x1', { capturado_em: '2026-12-01T10:00:00.000Z' })]);
  // O nome do arquivo da mais nova vem primeiro na ordem alfabética.
  const dir = await pastaDeDados({ capturas: { 'a-nova': nova, 'z-antiga': antiga } });
  const { banco, store } = novoBanco();
  await importar({ dataDir: dir, banco, precos });
  assert.equal((await store.getLead(ID_A)).nome, 'Nome Antigo');
});

test('lerArgumentos: padrão, --dir e --dry-run', () => {
  const padrao = lerArgumentos([]);
  assert.equal(padrao.dryRun, false);
  assert.equal(path.basename(padrao.dir), 'data');
  assert.equal(path.basename(path.dirname(padrao.dir)), 'crm');
  assert.deepEqual(lerArgumentos(['--dry-run']).dryRun, true);
  assert.equal(lerArgumentos(['--dir', 'C:/outra/pasta']).dir, path.resolve('C:/outra/pasta'));
  const ambos = lerArgumentos(['--dry-run', '--dir', 'x']);
  assert.equal(ambos.dryRun, true);
  assert.equal(ambos.dir, path.resolve('x'));
});

test('lerArgumentos: opção desconhecida ou --dir sem valor é erro em português', () => {
  assert.throws(() => lerArgumentos(['--apagar']), /desconhecid/i);
  assert.throws(() => lerArgumentos(['--dir']), /--dir/);
  assert.throws(() => lerArgumentos(['--dir', '--dry-run']), /--dir/);
});

// Um lead com duas identidades (Maps + OSM, mesmo telefone), para os testes de registro repetido.
const capturasDoisIds = () => ({
  'maps-a': captura([doMaps('Barbearia A', '0xaa:0x1')]),
  'osm-a': { fonte: 'osm', consulta: 'osm', capturado_em: '2026-12-02T10:00:00.000Z', leads: [{ nome: 'Barbearia A', telefone: '33988398451', osm_url: 'https://www.openstreetmap.org/node/1', capturado_em: '2026-12-02T10:00:00.000Z' }] },
});
const ID_OSM = createHash('sha256').update('osm:https://www.openstreetmap.org/node/1').digest('hex');

test('dois registros no mesmo lead: vale só o da regra antiga, em qualquer ordem do arquivo', async () => {
  const doMapsReg = registro({ status: 'criar', notas: 'do maps', historico: [entrada('2026-12-05T10:00:00.000Z')] });
  const doOsmReg = registro({ status: 'subir', notas: 'do osm', historico: [entrada('2026-12-09T10:00:00.000Z')] });
  for (const stages of [{ [ID_A]: doMapsReg, [ID_OSM]: doOsmReg }, { [ID_OSM]: doOsmReg, [ID_A]: doMapsReg }]) {
    const dir = await pastaDeDados({ capturas: capturasDoisIds(), stages });
    const { banco, store } = novoBanco();
    const resumo = await importar({ dataDir: dir, banco, precos });
    const lead = await store.getLead(ID_A);
    assert.equal(lead.status, 'criar');
    assert.equal(lead.notas, 'do maps');
    assert.equal(resumo.status, 1);
    assert.deepEqual(resumo.duplicados, [{ id: ID_OSM, usado: ID_A }]);
    assert.deepEqual(resumo.idsTrocados, []);
    assert.deepEqual(resumo.orfaos, []);
  }
});

test('registro só na identidade alternativa: o status chega e idsTrocados diz de qual id para qual', async () => {
  const dir = await pastaDeDados({ capturas: capturasDoisIds(), stages: { [ID_OSM]: registro({ status: 'aceitou' }) } });
  const { banco, store } = novoBanco();
  const resumo = await importar({ dataDir: dir, banco, precos });
  assert.equal((await store.getLead(ID_A)).status, 'aceitou');
  assert.deepEqual(resumo.idsTrocados, [{ de: ID_OSM, para: ID_A }]);
  assert.deepEqual(resumo.duplicados, []);
});

test('órfão traz status, nº de entradas e data da última entrada (sem dados pessoais)', async () => {
  const sem = 'e'.repeat(64), semHistorico = 'd'.repeat(64);
  const dir = await pastaDeDados({
    capturas: { 'maps-a': captura([doMaps('Barbearia A', '0xaa:0x1')]) },
    stages: {
      [sem]: registro({ status: 'cliente', notas: 'telefone 33 99999-0000', historico: [entrada('2026-12-01T10:00:00.000Z'), entrada('2026-12-08T10:00:00.000Z')] }),
      [semHistorico]: registro({ status: 'aceitou' }),
    },
  });
  const { banco } = novoBanco();
  const resumo = await importar({ dataDir: dir, banco, precos });
  assert.deepEqual(resumo.orfaos, [sem, semHistorico]);
  assert.deepEqual(resumo.orfaosDetalhe, [
    { id: sem, status: 'cliente', entradas: 2, ultimaEm: '2026-12-08T10:00:00.000Z' },
    { id: semHistorico, status: 'aceitou', entradas: 0, ultimaEm: null },
  ]);
  assert.doesNotMatch(JSON.stringify(resumo.orfaosDetalhe), /99999|telefone|Barbearia/);
});

test('--dir para uma pasta que não existe falha em português e não grava nada', async () => {
  const { banco, supabase } = novoBanco();
  const inexistente = path.join(os.tmpdir(), 'crm-importar-nao-existe-' + Date.now());
  await assert.rejects(importar({ dataDir: inexistente, banco, precos }), (erro) => /não existe/.test(erro.message) && /--dir/.test(erro.message));
  await assert.rejects(importar({ dataDir: inexistente, banco, precos, dryRun: true }), /não existe/);
  assert.equal(supabase.tabelas.crm_config.length, 0);
});

test('--dir para uma pasta que não é a crm/data (sem capturas nem config.json) também falha', async () => {
  const vazia = await fs.mkdtemp(path.join(os.tmpdir(), 'crm-importar-vazia-'));
  const { banco } = novoBanco();
  await assert.rejects(importar({ dataDir: vazia, banco, precos }), /não parece ser a crm\/data/);
});
