const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const test = require('node:test');
const { criarBanco, COLUNAS_LEADS, COLUNAS_CAPTURAS, COLUNAS_CONFIG } = require('../lib/banco.cjs');
const { supabaseFalso } = require('./fixtures/supabase-falso.cjs');

const leadCompleto = (extra = {}) => ({
  id: 'L1', nome: 'Padaria Boa', telefone: '(11) 99999-0000', telefoneChave: '5511999990000',
  endereco: 'Rua A, 1', site: 'https://padaria.example', instagram: 'https://www.instagram.com/padaria/',
  linkMaps: 'https://www.google.com/maps/place/padaria', links: ['https://a.example', 'https://b.example'],
  avaliacoes: 12, nota: 4.5, origem: 'Google Maps', capturadoEm: '2026-12-20T10:00:00.000Z',
  identidades: ['h1', 'h2'], fontes: ['maps', 'osm'], status: 'abordado', motivoPerda: 'sem verba',
  entradaCents: 50000, mensalidadeCents: 9900, apresentadoEm: '2026-12-21T12:00:00.000Z',
  followups: [{ em: '2026-12-22T09:00:00.000Z', feito: false }], notas: 'ligar de manhã', revisao: 'ok',
  historico: [{ em: '2026-12-21T12:00:00.000Z', tipo: 'status', texto: 'Abordado' }],
  conferencia: { itens: [1, 2], ok: true }, slug: 'padaria-boa', publicUrl: 'https://padaria.example/katana',
  excluido: false, ...extra,
});

const semVersao = ({ atualizadoEm, ...resto }) => resto;

test('salvarLeads e listarLeads fazem ida e volta sem perder nada', async () => {
  const supabase = supabaseFalso();
  const banco = criarBanco(supabase);
  const lead = leadCompleto({ naoAchado: ['a'], previaCriada: '2026-12-20' });
  await banco.salvarLeads([lead]);
  const lidos = await banco.listarLeads();
  assert.equal(lidos.length, 1);
  assert.deepEqual(semVersao(lidos[0]), lead);
  assert.match(lidos[0].atualizadoEm, /^\d{4}-\d\d-\d\dT[\d:.]+Z$/);
  assert.deepEqual(supabase.tabelas.crm_leads[0].extras, { naoAchado: ['a'], previaCriada: '2026-12-20' });
  assert.equal(supabase.tabelas.crm_leads[0].telefone_chave, '5511999990000');
});

test('salvarLeads regrava o mesmo id sem duplicar e listarLeads traz os excluídos', async () => {
  const supabase = supabaseFalso();
  const banco = criarBanco(supabase);
  await banco.salvarLeads([leadCompleto(), leadCompleto({ id: 'L2', excluido: true })]);
  await banco.salvarLeads([leadCompleto({ notas: 'nova' })]);
  const lidos = await banco.listarLeads();
  assert.equal(lidos.length, 2);
  assert.equal(lidos.find((l) => l.id === 'L1').notas, 'nova');
  assert.equal(lidos.find((l) => l.id === 'L2').excluido, true);
});

test('lead mínimo recebe os padrões das colunas obrigatórias', async () => {
  const supabase = supabaseFalso();
  const banco = criarBanco(supabase);
  await banco.salvarLeads([{ id: 'M1' }]);
  const linha = supabase.tabelas.crm_leads[0];
  assert.deepEqual([linha.identidades, linha.fontes, linha.links, linha.status, linha.notas, linha.excluido],
    [[], [], [], 'avaliar', '', false]);
  assert.deepEqual(linha.extras, {});
});

test('listarLeads lê além do limite de linhas por consulta do Supabase', async () => {
  const supabase = supabaseFalso({ limite: 1000 });
  const banco = criarBanco(supabase);
  const leads = Array.from({ length: 2500 }, (_, i) => leadCompleto({ id: `L${String(i).padStart(5, '0')}` }));
  await banco.salvarLeads(leads);
  const lidos = await banco.listarLeads();
  assert.equal(lidos.length, 2500);
  assert.equal(new Set(lidos.map((l) => l.id)).size, 2500);
});

test('atualizarLead só grava se a versão bate', async () => {
  const banco = criarBanco(supabaseFalso());
  const lead = leadCompleto();
  await banco.salvarLeads([lead]);
  const v1 = (await banco.listarLeads())[0].atualizadoEm;
  assert.equal(await banco.atualizarLead({ ...lead, notas: 'A' }, v1), true);
  const v2 = (await banco.listarLeads())[0];
  assert.equal(v2.notas, 'A');
  assert.notEqual(v2.atualizadoEm, v1);
  assert.equal(await banco.atualizarLead({ ...lead, notas: 'B' }, v1), false);
  assert.equal((await banco.listarLeads())[0].notas, 'A');
  assert.equal(await banco.atualizarLead({ ...lead, notas: 'C' }, v2.atualizadoEm), true);
});

test('atualizarLead devolve false para um id que não existe', async () => {
  const banco = criarBanco(supabaseFalso());
  assert.equal(await banco.atualizarLead(leadCompleto({ id: 'nada' }), '2026-12-22T10:00:00.000Z'), false);
});

test('datas voltam em ISO com Z e mantêm os microssegundos que o Postgres guarda', async () => {
  const supabase = supabaseFalso();
  const banco = criarBanco(supabase);
  await banco.salvarLeads([leadCompleto()]);
  supabase.tabelas.crm_leads[0].atualizado_em = '2026-12-22T10:00:00.123456+00:00';
  supabase.tabelas.crm_leads[0].capturado_em = '2026-12-20T10:00:00+00:00';
  const [lido] = await banco.listarLeads();
  assert.equal(lido.atualizadoEm, '2026-12-22T10:00:00.123456Z');
  assert.equal(lido.capturadoEm, '2026-12-20T10:00:00.000Z');
  // A versão lida volta inteira (com os microssegundos) e a atualização passa.
  assert.equal(await banco.atualizarLead({ ...lido, notas: 'X' }, lido.atualizadoEm), true);
  assert.equal(supabase.tabelas.crm_leads[0].notas, 'X');
});

test('atualizarLead recusa uma versão que difere só nos microssegundos', async () => {
  const supabase = supabaseFalso();
  const banco = criarBanco(supabase);
  await banco.salvarLeads([leadCompleto()]);
  supabase.tabelas.crm_leads[0].atualizado_em = '2026-12-22T10:00:00.123456+00:00';
  assert.equal(await banco.atualizarLead(leadCompleto({ notas: 'Y' }), '2026-12-22T10:00:00.123Z'), false);
  assert.equal(await banco.atualizarLead(leadCompleto({ notas: 'Y' }), '2026-12-22T10:00:00.123457Z'), false);
  assert.equal(supabase.tabelas.crm_leads[0].notas, 'ligar de manhã');
});

test('o novo carimbo é posterior à versão anterior, mesmo com microssegundos e relógio atrasado', async () => {
  const supabase = supabaseFalso();
  const banco = criarBanco(supabase);
  await banco.salvarLeads([leadCompleto()]);
  supabase.tabelas.crm_leads[0].atualizado_em = '2999-01-01T00:00:00.123456+00:00';
  assert.equal(await banco.atualizarLead(leadCompleto(), '2999-01-01T00:00:00.123456Z'), true);
  const novo = (await banco.listarLeads())[0].atualizadoEm;
  assert.ok(novo > '2999-01-01T00:00:00.123456Z', novo);
});

test('inserirCaptura devolve false para id repetido', async () => {
  const supabase = supabaseFalso();
  const banco = criarBanco(supabase);
  const captura = { id: 'maps-1', fonte: 'maps', consulta: 'padaria', capturadoEm: '2026-12-20T10:00:00.000Z', novos: 3, repetidos: 1 };
  assert.equal(await banco.inserirCaptura(captura), true);
  assert.equal(await banco.inserirCaptura({ ...captura, novos: 99 }), false);
  assert.equal(supabase.tabelas.crm_capturas.length, 1);
  assert.equal(supabase.tabelas.crm_capturas[0].novos, 3);
});

test('listarCapturas devolve a mais nova primeiro', async () => {
  const banco = criarBanco(supabaseFalso());
  const base = { fonte: 'maps', consulta: 'q', novos: 1, repetidos: 0 };
  await banco.inserirCaptura({ ...base, id: 'a', capturadoEm: '2026-12-18T10:00:00.000Z' });
  await banco.inserirCaptura({ ...base, id: 'c', capturadoEm: '2026-12-20T10:00:00.000Z' });
  await banco.inserirCaptura({ ...base, id: 'b', capturadoEm: '2026-12-19T10:00:00.000Z' });
  const lidas = await banco.listarCapturas();
  assert.deepEqual(lidas.map((c) => c.id), ['c', 'b', 'a']);
  assert.deepEqual(lidas[0], { ...base, id: 'c', capturadoEm: '2026-12-20T10:00:00.000Z' });
});

test('lerConfig devolve null sem linha e gravarConfig regrava a mesma linha', async () => {
  const supabase = supabaseFalso();
  const banco = criarBanco(supabase);
  assert.equal(await banco.lerConfig(), null);
  await banco.gravarConfig({ precos: { entrada: 1 } });
  await banco.gravarConfig({ precos: { entrada: 2 }, outro: true });
  assert.equal(supabase.tabelas.crm_config.length, 1);
  assert.deepEqual(await banco.lerConfig(), { precos: { entrada: 2 }, outro: true });
});

test('erro de rede vira 502 em português', async () => {
  const banco = criarBanco(supabaseFalso({ falhar: () => new Error('fetch failed') }));
  await assert.rejects(banco.listarLeads(), (erro) =>
    erro.status === 502 && /Não foi possível falar com o banco/.test(erro.message) && /fetch failed/.test(erro.message));
});

test('erro de rede ao gravar vira 502 e não grava nada', async () => {
  const supabase = supabaseFalso({ falhar: (tabela, operacao) => (operacao === 'upsert' ? new Error('timeout') : null) });
  const banco = criarBanco(supabase);
  await assert.rejects(banco.salvarLeads([leadCompleto()]), (erro) => erro.status === 502);
  await assert.rejects(banco.gravarConfig({ a: 1 }), (erro) => erro.status === 502);
  assert.equal(supabase.tabelas.crm_leads.length, 0);
  assert.equal(supabase.tabelas.crm_config.length, 0);
});

test('erro de rede em inserirCaptura e atualizarLead é 502, não "false"', async () => {
  const banco = criarBanco(supabaseFalso({ falhar: () => new Error('fetch failed') }));
  await assert.rejects(banco.inserirCaptura({ id: 'x', fonte: 'maps', capturadoEm: '2026-12-20T10:00:00.000Z' }), (e) => e.status === 502);
  await assert.rejects(banco.atualizarLead(leadCompleto(), '2026-12-22T10:00:00.000Z'), (e) => e.status === 502);
});

// --- colunas gravadas x migration ---------------------------------------------------------
const SQL = fs.readFileSync(path.join(__dirname, '..', '..', 'supabase', 'migrations', '0001_crm.sql'), 'utf8');

function colunasDaMigration(tabela, sql = SQL) {
  const texto = sql.replace(/\r/g, ''); // checkout no Windows pode trazer CRLF
  const inicio = texto.indexOf(`create table if not exists ${tabela} (`);
  assert.notEqual(inicio, -1, `tabela ${tabela} não encontrada na migration`);
  const corpo = texto.slice(inicio).split(/\n\);/)[0].split('\n').slice(1);
  const todas = [];
  const obrigatorias = [];
  for (const linha of corpo) {
    const m = linha.match(/^ {2}([a-z_]+) (.+)$/); // colunas têm 2 espaços; continuações têm 4
    if (!m) continue;
    todas.push(m[1]);
    if (/not null|primary key/i.test(m[2]) && !/default/i.test(m[2])) obrigatorias.push(m[1]);
  }
  return { todas, obrigatorias };
}

test('as colunas que o banco grava existem na migration', () => {
  for (const [tabela, gravadas] of [['crm_leads', COLUNAS_LEADS], ['crm_capturas', COLUNAS_CAPTURAS], ['crm_config', COLUNAS_CONFIG]]) {
    const { todas, obrigatorias } = colunasDaMigration(tabela);
    assert.ok(todas.includes('id'), `o parser não achou as colunas de ${tabela}`);
    assert.deepEqual(gravadas.filter((c) => !todas.includes(c)), [], `${tabela}: o banco grava colunas que a migration não tem`);
    assert.deepEqual(obrigatorias.filter((c) => !gravadas.includes(c)), [], `${tabela}: colunas obrigatórias que o banco não grava`);
    // Igualdade estrita: coluna nova na migration sem par em banco.cjs iria calada para `extras`.
    assert.deepEqual([...todas].sort(), [...gravadas].sort(), `${tabela}: colunas da migration e do banco divergem`);
  }
  assert.deepEqual(colunasDaMigration('crm_leads').obrigatorias.sort(), ['fontes', 'id', 'identidades']);
});

test('o leitor da migration funciona também com quebras de linha CRLF', () => {
  const crlf = SQL.replace(/\r?\n/g, '\r\n');
  assert.ok(crlf.includes('\r\n'));
  for (const tabela of ['crm_leads', 'crm_capturas', 'crm_config']) {
    assert.deepEqual(colunasDaMigration(tabela, crlf), colunasDaMigration(tabela, SQL.replace(/\r/g, '')));
    assert.ok(colunasDaMigration(tabela, crlf).todas.length >= 3);
  }
});

// --- leitura de um lead só e páginas menores que o pedido ----------------------------------
test('lerLead traz só o lead pedido, null se não existe, e erro de rede é 502', async () => {
  const supabase = supabaseFalso();
  const banco = criarBanco(supabase);
  await banco.salvarLeads([leadCompleto({ naoAchado: ['a'] }), leadCompleto({ id: 'L2', nome: 'Outro' })]);
  const [primeiro] = await banco.listarLeads();
  assert.deepEqual(await banco.lerLead('L1'), primeiro);
  assert.equal((await banco.lerLead('L2')).nome, 'Outro');
  assert.equal(await banco.lerLead('nao-existe'), null);
  const offline = criarBanco(supabaseFalso({ falhar: () => new Error('fetch failed') }));
  await assert.rejects(offline.lerLead('L1'), (erro) => erro.status === 502 && /fetch failed/.test(erro.message));
});

test('listarLeads e listarCapturas não perdem linhas se o projeto devolve páginas menores que 1000', async () => {
  const supabase = supabaseFalso({ limite: 2 }); // max_rows do projeto abaixo do tamanho de página pedido
  const banco = criarBanco(supabase);
  await banco.salvarLeads(Array.from({ length: 5 }, (_, i) => leadCompleto({ id: `L${i}` })));
  for (let i = 0; i < 3; i++) await banco.inserirCaptura({ id: `c${i}`, fonte: 'maps', capturadoEm: `2026-12-2${i}T10:00:00.000Z` });
  assert.deepEqual((await banco.listarLeads()).map((l) => l.id), ['L0', 'L1', 'L2', 'L3', 'L4']);
  assert.deepEqual((await banco.listarCapturas()).map((c) => c.id), ['c2', 'c1', 'c0']);
});
