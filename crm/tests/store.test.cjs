const assert = require('node:assert/strict');
const test = require('node:test');
const { createStore } = require('../lib/store.cjs');
const { criarBanco } = require('../lib/banco.cjs');
const { supabaseFalso } = require('./fixtures/supabase-falso.cjs');
const { semear } = require('./fixtures/semear.cjs');

const precos = async () => ({ entradaCents: 19700, mensalidadeCents: 2990 });

// Cada teste tem o seu banco em memória; nenhum toca a rede.
async function novaLoja() {
  const supabase = supabaseFalso();
  const banco = criarBanco(supabase);
  return { banco, supabase, store: createStore(banco, { precos }) };
}

// Mesmo formato que o script de captura do Maps grava: sem `fonte` e sem data no topo.
const gravarMaps = (banco, id, leads) => semear(banco, [{ id, consulta: 'barbearias em gv', leads }], { precos });
const doMaps = (nome, lugar, extra = {}) => ({
  nome, telefone: '(33) 98839-8451', endereco: 'Rua A, 1', site: null,
  google_maps_url: `https://www.google.com/maps/place/${lugar}/data=!4m7!3m6!1s0x${lugar}:0x1!8m2`,
  origem: 'Google Maps', capturado_em: '2026-12-01T10:00:00.000Z', ...extra,
});
const doOsm = (extra = {}) => ({
  fonte: 'osm', consulta: 'Barbearias em Governador Valadares',
  leads: [{ nome: 'Barbearia do Zé', telefone: '+55 33 98839-8451', osm_url: 'https://www.openstreetmap.org/node/1', origem: 'OpenStreetMap', capturado_em: '2026-12-02T10:00:00+00:00', ...extra }],
});

test('mesma barbearia no Maps e no OSM com o mesmo telefone vira um lead e mantém o status', async () => {
  const { banco, store } = await novaLoja();
  await gravarMaps(banco, 'google-maps-2026-12-01', [doMaps('Barbearia do Zé', 'aa')]);
  const [lead] = (await store.listLeads()).leads;
  await store.setStatus(lead.id, 'criar');

  const id = await store.saveCapture(doOsm());
  assert.match(id, /^osm-\d{4}-\d{2}-\d{2}T[\d-]+Z$/);

  const { leads } = await store.listLeads();
  assert.equal(leads.length, 1);
  assert.equal(leads[0].id, lead.id);
  assert.equal(leads[0].status, 'criar');
  assert.equal(leads[0].origem, 'Google Maps');
  const { captures } = await store.listCaptures();
  assert.deepEqual(
    captures.map(({ id, fonte, novos, repetidos }) => ({ id, fonte, novos, repetidos })),
    [{ id, fonte: 'osm', novos: 0, repetidos: 1 }, { id: 'google-maps-2026-12-01', fonte: 'maps', novos: 1, repetidos: 0 }],
  );
  assert.equal(captures[1].capturadoEm, '2026-12-01T10:00:00.000Z');
});

test('duas unidades do Maps com o mesmo telefone continuam separadas', async () => {
  const { banco, store } = await novaLoja();
  await gravarMaps(banco, 'google-maps-1', [doMaps('Unidade centro', 'aa'), doMaps('Unidade bairro', 'bb')]);
  assert.equal((await store.listLeads()).leads.length, 2);
  // O OSM com o mesmo telefone se junta à primeira, sem criar uma terceira.
  await store.saveCapture(doOsm());
  assert.equal((await store.listLeads()).leads.length, 2);
});

test('captura repetida conta como repetido', async () => {
  const { banco, store } = await novaLoja();
  const leads = [doMaps('Um', 'aa'), doMaps('Dois', 'bb', { telefone: null })];
  await gravarMaps(banco, 'google-maps-1', leads);
  await gravarMaps(banco, 'google-maps-2', leads.map((lead) => ({ ...lead, capturado_em: '2026-12-03T10:00:00.000Z' })));
  const { captures } = await store.listCaptures();
  assert.equal(captures[0].id, 'google-maps-2');
  assert.deepEqual([captures[0].novos, captures[0].repetidos], [0, 2]);
});

test('perdido sem motivo é recusado; criando só pelo sistema', async () => {
  const { banco, store } = await novaLoja();
  await gravarMaps(banco, 'google-maps-1', [doMaps('Um', 'aa')]);
  const [{ id, status }] = (await store.listLeads()).leads;
  assert.equal(status, 'avaliar');
  await assert.rejects(store.setStatus(id, 'perdido'), { status: 400 });
  await assert.rejects(store.setStatus(id, 'perdido', { motivo: 'qualquer' }), { status: 400 });
  await assert.rejects(store.setStatus(id, 'criando'), { status: 400 });
  await assert.rejects(store.setStatus(id, 'inexistente'), { status: 400 });
  await assert.rejects(store.setStatus('f'.repeat(64), 'criar'), { status: 404 });
  await assert.rejects(store.getLead('f'.repeat(64)), { status: 404 });

  assert.equal((await store.setStatus(id, 'criando', { sistema: true })).status, 'criando');
  const perdido = await store.setStatus(id, 'perdido', { motivo: 'mensalidade' });
  assert.equal(perdido.motivoPerda, 'mensalidade');
  assert.equal(perdido.historico.at(-1).texto, 'Status alterado de Criando para Perdido.');
  assert.equal((await store.setStatus(id, 'avaliar')).motivoPerda, null);
  assert.ok((await store.setStatus(id, 'apresentado')).apresentadoEm);
});

test('cliente guarda o preço vigente', async () => {
  const { banco } = await novaLoja();
  let atual = { entradaCents: 19700, mensalidadeCents: 2990 };
  const store = createStore(banco, { precos: async () => atual });
  await gravarMaps(banco, 'google-maps-1', [doMaps('Um', 'aa')]);
  const [{ id }] = (await store.listLeads()).leads;
  await store.setStatus(id, 'cliente');
  atual = { entradaCents: 29700, mensalidadeCents: 3990 };
  await store.setStatus(id, 'cliente');
  const lead = await store.getLead(id);
  assert.equal(lead.entradaCents, 19700);
  assert.equal(lead.mensalidadeCents, 2990);
});

test('observação com revisão antiga é recusada', async () => {
  const { banco, store } = await novaLoja();
  await gravarMaps(banco, 'google-maps-1', [doMaps('Um', 'aa')]);
  const [{ id, revisao }] = (await store.listLeads()).leads;

  // Duas abas com a mesma revisão salvando ao mesmo tempo.
  const [primeira, segunda] = await Promise.allSettled([
    store.patchLead(id, { notas: 'da primeira aba', revisao }),
    store.patchLead(id, { notas: 'da segunda aba', revisao, dados: { nome: 'Não pode entrar' } }),
  ]);
  assert.equal(primeira.status, 'fulfilled');
  assert.equal(segunda.reason.status, 409);
  const lead = await store.getLead(id);
  assert.equal(lead.notas, 'da primeira aba');
  assert.equal(lead.nome, 'Um');

  // Mudar o status não invalida a observação que está sendo digitada.
  await store.setStatus(id, 'criar');
  assert.equal((await store.patchLead(id, { notas: 'de novo', revisao: lead.revisao })).notas, 'de novo');
  await assert.rejects(store.patchLead(id, { notas: 'x' }), { status: 409 });
  await assert.rejects(store.patchLead(id, { notas: 1, revisao: null }), { status: 400 });
  await assert.rejects(store.patchLead(id, { dados: { status: 'cliente' } }), { status: 400 });
  await assert.rejects(store.patchLead(id, {}), { status: 400 });
});

test('dados corrigidos e campos gravados por update aparecem no lead', async () => {
  const { banco, store } = await novaLoja();
  await gravarMaps(banco, 'google-maps-1', [
    doMaps('Um', 'aa', { site: 'https://www.instagram.com/um' }),
    doMaps('Dois', 'bb', { site: 'https://instagram.com.exemplo.net/dois', capturado_em: '2026-12-01T10:00:01.000Z' }),
  ]);
  const { leads, warnings } = await store.listLeads();
  assert.equal(leads[0].instagram, 'https://www.instagram.com/um');
  assert.equal(leads[0].linkMaps, doMaps('Um', 'aa').google_maps_url);
  assert.deepEqual(leads[0].links, []);
  assert.equal(leads[1].instagram, null);
  assert.deepEqual(warnings, []);

  const { id } = leads[0];
  await store.patchLead(id, { dados: { telefone: '(33) 3271-0000', links: ['https://exemplo.com'] } });
  const lead = await store.update(id, (registro) => { registro.publicUrl = 'https://exemplo.com/um'; });
  assert.equal(lead.publicUrl, 'https://exemplo.com/um');
  assert.equal(lead.telefone, '(33) 3271-0000');
  assert.deepEqual(lead.links, ['https://exemplo.com']);
  // Um update que estragaria o arquivo é recusado antes de gravar.
  await assert.rejects(store.update(id, (registro) => { registro.status = 'nada'; }));
  assert.equal((await store.getLead(id)).status, 'avaliar');
  await assert.rejects(store.saveCapture({ fonte: '../fora', leads: [] }), { status: 400 });
});

test('status continua se uma captura mais antiga aparecer depois', async () => {
  const { banco, store } = await novaLoja();
  await gravarMaps(banco, 'google-maps-1', [doMaps('Um', 'aa')]);
  const [{ id }] = (await store.listLeads()).leads;
  await store.setStatus(id, 'abordado');
  // Arquivo restaurado ou copiado à mão, com data anterior: passa a ser o primeiro capturado.
  await store.saveCapture(doOsm({ capturado_em: '2026-11-01T10:00:00.000Z' }));
  const { leads } = await store.listLeads();
  assert.equal(leads.length, 1);
  assert.equal(leads[0].id, id);
  assert.equal(leads[0].status, 'abordado');
});

test('lead expõe nota, avaliações, tipo de telefone e link do WhatsApp', async () => {
  const { banco, store } = await novaLoja();
  await gravarMaps(banco, 'google-maps-2026-12-01', [
    doMaps('Com nota', 'aa', { avaliacoes: 312, nota: 4.8 }),
    doMaps('Sem nota', 'bb', { telefone: '(33) 3271-0000' }),
  ]);
  const { leads } = await store.listLeads();
  const com = leads.find((lead) => lead.nome === 'Com nota'), sem = leads.find((lead) => lead.nome === 'Sem nota');
  assert.equal(com.avaliacoes, 312);
  assert.equal(com.nota, 4.8);
  assert.equal(com.telefoneTipo, 'celular');
  assert.match(com.whatsappLink, /^https:\/\/wa\.me\/55/);
  assert.equal(sem.avaliacoes, null);
  assert.equal(sem.nota, null);
  assert.equal(sem.telefoneTipo, 'fixo');
  assert.equal(sem.whatsappLink, null);
});

test('captura mais nova com avaliações vale sobre a mais antiga sem elas', async () => {
  const { banco, store } = await novaLoja();
  await gravarMaps(banco, 'google-maps-2026-12-01', [doMaps('Barbearia', 'aa')]);
  await gravarMaps(banco, 'google-maps-2026-12-05', [doMaps('Barbearia', 'aa', { avaliacoes: 40, nota: 4.2 })]);
  const { leads } = await store.listLeads();
  assert.equal(leads.length, 1);
  assert.equal(leads[0].avaliacoes, 40);
  assert.equal(leads[0].nota, 4.2);
});

test('avaliações e nota fora do possível viram null', async () => {
  const { banco, store } = await novaLoja();
  await gravarMaps(banco, 'google-maps-2026-12-01', [
    doMaps('A', 'aa', { avaliacoes: -3, nota: 9 }), doMaps('B', 'bb', { avaliacoes: 'muitas', nota: 'boa' }),
  ]);
  for (const lead of (await store.listLeads()).leads) {
    assert.equal(lead.avaliacoes, null);
    assert.equal(lead.nota, null);
  }
});

test('excluir esconde o lead, mesmo depois de capturar de novo', async () => {
  const { banco, store } = await novaLoja();
  await gravarMaps(banco, 'google-maps-2026-12-01', [doMaps('A', 'aa', { telefone: null }), doMaps('B', 'bb', { telefone: null, capturado_em: '2026-12-01T10:00:01.000Z' })]);
  const [a] = (await store.listLeads()).leads;
  await store.excluir(a.id);
  await gravarMaps(banco, 'google-maps-2026-12-02', [doMaps('A', 'aa', { telefone: null })]);
  assert.deepEqual((await store.listLeads()).leads.map((l) => l.nome), ['B']);
  await assert.rejects(store.getLead(a.id), { status: 404 });
});

test('lead manual entra como Avaliar, vira @ em link e recusa telefone repetido', async () => {
  const { store } = await novaLoja();
  const lead = await store.criarLead({ nome: ' Barbearia Nova ', telefone: '(33) 98100-0001', instagram: '@nova.barber', site: '', google_maps_url: '' });
  assert.equal(lead.nome, 'Barbearia Nova');
  assert.equal(lead.status, 'avaliar');
  assert.equal(lead.origem, 'Manual');
  assert.equal(lead.instagram, 'https://www.instagram.com/nova.barber/');
  assert.equal((await store.listLeads()).leads.length, 1);
  await assert.rejects(store.criarLead({ nome: 'Outra', telefone: '33 98100-0001' }), { status: 409 });
  await assert.rejects(store.criarLead({ nome: '' }), { status: 400 });
  await assert.rejects(store.criarLead({ nome: 'X', site: 'javascript:alert(1)' }), { status: 400 });
});

test('lead manual guarda outros links e recusa link que não é http', async () => {
  const { store } = await novaLoja();
  const lead = await store.criarLead({ nome: 'Com Links', links: ['https://tiktok.com/@a', ' https://agenda.com/a ', '', 'https://tiktok.com/@a'] });
  assert.deepEqual(lead.links, ['https://tiktok.com/@a', 'https://agenda.com/a']);
  await assert.rejects(store.criarLead({ nome: 'Ruim', links: ['javascript:alert(1)'] }), { status: 400 });
  await assert.rejects(store.criarLead({ nome: 'Ruim 2', links: 'https://x.com' }), { status: 400 });
});

// --- Banco compartilhado entre computadores ---

test('dois computadores mudando o mesmo lead não perdem nenhuma alteração', async () => {
  const { banco, store: pcA } = await novaLoja();
  await gravarMaps(banco, 'google-maps-1', [doMaps('Um', 'aa')]);
  // O PC B leu o lead e, antes de gravar, o PC A grava as observações: a primeira
  // tentativa do B encontra outra versão no banco, relê e reaplica a mudança.
  let tentativasB = 0;
  const pcB = createStore({
    ...banco,
    async atualizarLead(lead, versao) {
      if (++tentativasB === 1) await pcA.patchLead(lead.id, { notas: 'do PC A', revisao: null });
      return banco.atualizarLead(lead, versao);
    },
  }, { precos });
  const [{ id }] = (await pcA.listLeads()).leads;
  await pcA.getLead(id);
  await pcB.getLead(id);

  await pcB.setStatus(id, 'criar');

  assert.equal(tentativasB, 2);
  for (const store of [pcA, pcB]) {
    const lead = await store.getLead(id);
    assert.equal(lead.notas, 'do PC A');
    assert.equal(lead.status, 'criar');
    assert.deepEqual(lead.historico.map((item) => item.tipo), ['nota', 'status']);
  }
});

test('conflito que não resolve vira 409', async () => {
  const { banco, store } = await novaLoja();
  await gravarMaps(banco, 'google-maps-1', [doMaps('Um', 'aa')]);
  const [{ id }] = (await store.listLeads()).leads;
  let tentativas = 0;
  banco.atualizarLead = async () => { tentativas++; return false; };
  await assert.rejects(store.setStatus(id, 'criar'), { status: 409, message: /outro computador/ });
  assert.equal(tentativas, 5);
  assert.equal((await store.getLead(id)).status, 'avaliar');
});

test('a junção acontece na gravação: a segunda captura não recria o lead', async () => {
  const { banco, supabase, store } = await novaLoja();
  await gravarMaps(banco, 'google-maps-1', [doMaps('Barbearia do Zé', 'aa')]);
  await store.saveCapture(doOsm());
  assert.equal((await store.listLeads()).leads.length, 1);
  assert.equal(supabase.tabelas.crm_leads.length, 1);
  assert.deepEqual(supabase.tabelas.crm_leads[0].fontes, ['maps', 'osm']);
  assert.equal(supabase.tabelas.crm_leads[0].identidades.length, 2);
  const [ultima] = (await store.listCaptures()).captures;
  assert.deepEqual([ultima.fonte, ultima.novos, ultima.repetidos], ['osm', 0, 1]);
});

test('leads sem telefone de fontes diferentes continuam separados', async () => {
  const { banco, store } = await novaLoja();
  await gravarMaps(banco, 'google-maps-1', [doMaps('Barbearia do Zé', 'aa', { telefone: null })]);
  await store.saveCapture(doOsm({ telefone: null }));
  const { leads } = await store.listLeads();
  assert.equal(leads.length, 2);
  assert.notEqual(leads[0].id, leads[1].id);
});

test('lead excluído não volta ao recapturar', async () => {
  const { banco, supabase, store } = await novaLoja();
  await gravarMaps(banco, 'google-maps-1', [doMaps('Barbearia do Zé', 'aa')]);
  const [{ id }] = (await store.listLeads()).leads;
  await store.excluir(id);
  await store.saveCapture({ consulta: 'de novo', leads: [doMaps('Barbearia do Zé', 'aa')] });
  await store.saveCapture(doOsm()); // mesmo telefone, outra fonte
  assert.deepEqual((await store.listLeads()).leads, []);
  assert.equal(supabase.tabelas.crm_leads.length, 1);
  assert.equal(supabase.tabelas.crm_leads[0].excluido, true);
});

test('um campo gravado pelo servidor sem coluna sobrevive', async () => {
  const { banco, store } = await novaLoja();
  await gravarMaps(banco, 'google-maps-1', [doMaps('Um', 'aa')]);
  const [{ id }] = (await store.listLeads()).leads;
  await store.update(id, (r) => { r.naoAchado = ['x']; });
  assert.deepEqual((await store.getLead(id)).naoAchado, ['x']);
  // Outra mudança depois não apaga o campo.
  await store.setStatus(id, 'criar');
  assert.deepEqual((await store.getLead(id)).naoAchado, ['x']);
});

test('campos calculados na leitura não vão para o banco', async () => {
  const { banco, supabase, store } = await novaLoja();
  await gravarMaps(banco, 'google-maps-1', [doMaps('Um', 'aa', { site: 'https://www.instagram.com/um' })]);
  const [lido] = (await store.listLeads()).leads;
  assert.equal(lido.telefoneTipo, 'celular');
  await store.update(lido.id, (r) => { r.naoAchado = []; });
  await store.setStatus(lido.id, 'criar');
  const [linha] = supabase.tabelas.crm_leads;
  assert.deepEqual(Object.keys(linha.extras), ['naoAchado']);
  assert.equal(linha.instagram, null); // o Instagram tirado do site é só leitura, como antes
  assert.equal((await store.getLead(lido.id)).instagram, 'https://www.instagram.com/um');
});

test('captura com id já gravado é recusada sem mexer nos leads', async () => {
  const { banco, supabase, store } = await novaLoja();
  await gravarMaps(banco, 'google-maps-1', [doMaps('Um', 'aa')]);
  const antes = JSON.stringify(supabase.tabelas.crm_leads);
  await assert.rejects(store.saveCapture({ leads: [doMaps('Dois', 'bb')] }, { id: 'google-maps-1' }), { status: 409 });
  assert.equal(JSON.stringify(supabase.tabelas.crm_leads), antes);
  assert.equal(supabase.tabelas.crm_capturas.length, 1);
});

test('captura não apaga o que outro computador gravou no lead entre a leitura e a gravação', async () => {
  const { banco, store: pcB } = await novaLoja();
  await gravarMaps(banco, 'google-maps-1', [doMaps('Barbearia do Zé', 'aa')]);
  const [{ id }] = (await pcB.listLeads()).leads;
  let tentativas = 0;
  const pcA = createStore({
    ...banco,
    async atualizarLead(lead, versao) {
      if (++tentativas === 1) await pcB.setStatus(id, 'criar');
      return banco.atualizarLead(lead, versao);
    },
  }, { precos });

  await pcA.saveCapture(doOsm({ avaliacoes: 10, nota: 4.5 }));

  assert.equal(tentativas, 2);
  const lead = await pcA.getLead(id);
  assert.equal(lead.status, 'criar');
  assert.deepEqual(lead.historico.map((item) => item.para), ['criar']);
  assert.deepEqual(lead.fontes, ['maps', 'osm']);
  assert.equal(lead.identidades.length, 2);
  assert.deepEqual([lead.avaliacoes, lead.nota], [10, 4.5]);
  const [ultima] = (await pcA.listCaptures()).captures;
  assert.deepEqual([ultima.novos, ultima.repetidos], [0, 1]);
});

test('captura que não muda nada nos leads existentes não grava neles', async () => {
  const { banco } = await novaLoja();
  const leads = [doMaps('Um', 'aa', { avaliacoes: 5, nota: 4 }), doMaps('Dois', 'bb', { telefone: null })];
  await gravarMaps(banco, 'google-maps-1', leads);
  const chamadas = { atualizarLead: 0, salvarLeads: 0 };
  const contado = {
    ...banco,
    async atualizarLead(...args) { chamadas.atualizarLead++; return banco.atualizarLead(...args); },
    async salvarLeads(...args) { chamadas.salvarLeads++; return banco.salvarLeads(...args); },
  };
  const store = createStore(contado, { precos });
  await store.saveCapture({ consulta: 'de novo', leads });
  assert.deepEqual(chamadas, { atualizarLead: 0, salvarLeads: 0 });
  const [ultima] = (await store.listCaptures()).captures;
  assert.deepEqual([ultima.novos, ultima.repetidos], [0, 2]);
});

test('captura com conflito que não resolve vira 409 e não grava a captura', async () => {
  const { banco, supabase, store } = await novaLoja();
  await gravarMaps(banco, 'google-maps-1', [doMaps('Barbearia do Zé', 'aa')]);
  let tentativas = 0;
  banco.atualizarLead = async () => { tentativas++; return false; };
  await assert.rejects(store.saveCapture(doOsm()), { status: 409, message: /outro computador/ });
  assert.equal(tentativas, 5);
  assert.equal(supabase.tabelas.crm_capturas.length, 1);
  assert.deepEqual(supabase.tabelas.crm_leads[0].fontes, ['maps']);
});

test('getLead, update e a junção da captura não leem a tabela inteira', async () => {
  const { banco, store: outro } = await novaLoja();
  await gravarMaps(banco, 'google-maps-1', [doMaps('Barbearia do Zé', 'aa'), doMaps('Dois', 'bb', { telefone: null })]);
  const { leads } = await outro.listLeads();
  const { id } = leads.find((l) => l.nome === 'Barbearia do Zé'), { id: idDois } = leads.find((l) => l.nome === 'Dois');
  await outro.excluir(idDois);
  const chamadas = { listarLeads: 0, lerLead: 0 };
  let tentativas = 0;
  let interferir = (leadId) => outro.patchLead(leadId, { notas: 'do outro PC', revisao: null });
  const contado = {
    ...banco,
    async listarLeads() { chamadas.listarLeads++; return banco.listarLeads(); },
    async lerLead(...args) { chamadas.lerLead++; return banco.lerLead(...args); },
    async atualizarLead(lead, versao) {
      if (++tentativas === 1) await interferir(lead.id); // o outro PC grava antes: força uma releitura
      return banco.atualizarLead(lead, versao);
    },
  };
  const store = createStore(contado, { precos });

  assert.equal((await store.getLead(id)).nome, 'Barbearia do Zé');
  await assert.rejects(store.getLead(idDois), { status: 404 }); // excluído
  await assert.rejects(store.getLead('f'.repeat(64)), { status: 404 });
  await store.setStatus(id, 'criar'); // a 1ª tentativa dá conflito: relê só o lead
  await store.patchLead(id, { dados: { site: 'https://ze.example' } });
  await assert.rejects(store.update('f'.repeat(64), () => {}), { status: 404 });
  assert.equal(chamadas.listarLeads, 0);
  assert.ok(chamadas.lerLead >= 6, `lerLead: ${chamadas.lerLead}`);

  tentativas = 0;
  interferir = (leadId) => outro.patchLead(leadId, { dados: { endereco: 'Rua B, 2' } });
  await store.saveCapture(doOsm({ avaliacoes: 10, nota: 4.5 })); // junção com conflito: relê só o lead
  assert.equal(chamadas.listarLeads, 1, 'só a leitura inicial da captura');
  const lead = await store.getLead(id);
  assert.deepEqual([lead.status, lead.notas, lead.avaliacoes, lead.site, lead.endereco], ['criar', 'do outro PC', 10, 'https://ze.example', 'Rua B, 2']);
  assert.deepEqual(lead.fontes, ['maps', 'osm']);
});

test('setStatus com `se` só muda se o status atual ainda for o esperado', async () => {
  const { banco, supabase, store } = await novaLoja();
  await gravarMaps(banco, 'google-maps-1', [doMaps('Um', 'aa')]);
  const [{ id }] = (await store.listLeads()).leads;
  await store.setStatus(id, 'apresentado');
  const antes = structuredClone(supabase.tabelas.crm_leads[0]);
  const lead = await store.setStatus(id, 'abordado', { se: 'enviar' }); // outro PC já andou com o lead
  assert.equal(lead.status, 'apresentado');
  assert.deepEqual(supabase.tabelas.crm_leads[0], antes, 'nada gravado, nem histórico');
  const andou = await store.setStatus(id, 'preco', { se: 'apresentado' });
  assert.equal(andou.status, 'preco');
  assert.deepEqual(andou.historico.map((h) => h.para), ['apresentado', 'preco']);
});
