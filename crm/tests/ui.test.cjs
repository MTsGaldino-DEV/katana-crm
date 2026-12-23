// Telas do Katana no Chromium sem janela, contra o servidor real em porta 0 e pasta temporária.
const assert = require('node:assert/strict');
const fs = require('node:fs/promises');
const os = require('node:os');
const path = require('node:path');
const test = require('node:test');
const { chromium } = require('playwright');
const { createServer } = require('../server.cjs');
const { criarBanco } = require('../lib/banco.cjs');
const { supabaseFalso } = require('./fixtures/supabase-falso.cjs');
const { semear } = require('./fixtures/semear.cjs');
const { encerrar } = require('./fixtures/encerrar.cjs');

const doMaps = (nome, lugar, extra = {}) => ({
  nome, telefone: `(33) 9${lugar.charCodeAt(0)}00-0000`, endereco: `Rua ${lugar}, 1`, site: null,
  google_maps_url: `https://www.google.com/maps/place/${lugar}/data=!4m7!3m6!1s0x${lugar}:0x1!8m2`,
  origem: 'Google Maps', capturado_em: '2026-12-01T10:00:00.000Z', ...extra,
});

// Sobe o servidor com as barbearias dadas, abre uma página e fecha tudo no fim do teste.
// Falha de script ou de CSP no console derruba o teste.
async function abrirUi(t, leads, { largura = 1280, servidor = {} } = {}) {
  const dataDir = await fs.mkdtemp(path.join(os.tmpdir(), 'crm-ui-'));
  const banco = criarBanco(supabaseFalso());
  await semear(banco, [{ id: 'maps-teste', consulta: 'barbearias em gv', leads }]);
  const server = createServer({ banco, dataDir, ...servidor });
  await new Promise((resolve) => server.listen(0, '127.0.0.1', resolve));
  const browser = await chromium.launch();
  t.after(async () => {
    await browser.close();
    await encerrar(server, dataDir);
  });
  const page = await browser.newPage({ viewport: { width: largura, height: 800 } });
  await page.route(/fonts\.(googleapis|gstatic)\.com/, (rota) => rota.abort());
  const erros = [];
  page.on('pageerror', (e) => erros.push(`erro de script: ${e.message}`));
  page.on('console', (m) => { if (/Content Security Policy|Refused to/i.test(m.text())) erros.push(`CSP: ${m.text()}`); });
  await page.goto(`http://127.0.0.1:${server.address().port}/`);
  await page.waitForSelector('#kanban .col', { state: 'attached' });
  return { page, erros, base: `http://127.0.0.1:${server.address().port}` };
}
const irParaLeads = (page) => page.click('aside button[data-t=leads]');
const irParaKanban = async (page) => { await irParaLeads(page); await page.click('#modo button[data-m=kanban]'); };
const cartoes = (page, status) => page.locator(`.col[data-s="${status}"] .lead`);
// O kanban rola para o lado; dragAndDrop do Playwright rola o destino para a vista antes de começar o arrasto
// e o navegador não inicia o drag. Aqui o arrasto começa na origem e só depois o destino é trazido para a vista.
async function arrastar(page, origem, destino) {
  await page.locator(origem).scrollIntoViewIfNeeded();
  const o = await page.locator(origem).boundingBox();
  await page.mouse.move(o.x + 20, o.y + 10);
  await page.mouse.down();
  await page.mouse.move(o.x + 60, o.y + 30, { steps: 5 });
  await page.locator(destino).scrollIntoViewIfNeeded();
  const d = await page.locator(destino).boundingBox();
  await page.mouse.move(d.x + 50, d.y + 100, { steps: 10 });
  await page.mouse.up();
}
const arrastarParaPerdido = (page) => arrastar(page, '.col[data-s="avaliar"] .lead', '.col[data-s="perdido"]');

test('aprovar pela ficha move o cartão para Preparar', async (t) => {
  const { page, erros } = await abrirUi(t, [doMaps('Barbearia Um', 'a')]);
  await irParaKanban(page);
  assert.equal(await cartoes(page, 'avaliar').count(), 1);
  await cartoes(page, 'avaliar').first().click();
  await page.locator('#ficha button', { hasText: 'Aprovar' }).click();
  await page.locator('#ficha .pill', { hasText: 'Preparar' }).waitFor();
  await page.locator('#ficha button', { hasText: 'Fechar' }).click();
  assert.equal(await cartoes(page, 'avaliar').count(), 0);
  assert.equal(await cartoes(page, 'criar').count(), 1);
  assert.match(await cartoes(page, 'criar').first().textContent(), /Barbearia Um/);
  assert.deepEqual(erros, []);
});

test('nome com HTML aparece como texto e não executa', async (t) => {
  const nome = '<img src=x onerror="window.__xss=1"><b>negrito</b>';
  const { page, erros } = await abrirUi(t, [doMaps(nome, 'b', { site: 'javascript:window.__xss=2' })]);
  await irParaKanban(page);
  const cartao = cartoes(page, 'avaliar').first();
  assert.equal(await cartao.locator('b').textContent(), nome);
  assert.equal(await page.locator('.lead img, #kanban img').count(), 0);
  await cartao.click();
  assert.equal(await page.locator('#f-nome').textContent(), nome);
  assert.equal(await page.locator('#ficha img').count(), 0);
  assert.equal(await page.locator('#ficha a[href^="javascript:"]').count(), 0); // href só http e https
  await page.locator('#ficha button', { hasText: 'Fechar' }).click();
  await page.click('aside button[data-t=inicio]');
  assert.equal(await page.evaluate(() => window.__xss), undefined);
  assert.deepEqual(erros, []);
});

test('arrastar para Perdido pede o motivo', async (t) => {
  const { page, erros, base } =await abrirUi(t, [doMaps('Barbearia Um', 'a')]);
  await irParaKanban(page);
  await arrastarParaPerdido(page);
  const motivo = page.locator('#motivo');
  await motivo.waitFor({ state: 'visible' });
  // Cancelar não muda nada.
  await motivo.locator('button', { hasText: 'Cancelar' }).click();
  assert.equal(await cartoes(page, 'avaliar').count(), 1);
  await arrastarParaPerdido(page);
  await motivo.locator('select').selectOption('preco');
  await motivo.locator('button', { hasText: 'Confirmar' }).click();
  await cartoes(page, 'perdido').first().waitFor();
  assert.equal(await cartoes(page, 'avaliar').count(), 0);
  const { leads: [lead] } = await (await page.request.get(`${base}/api/leads`)).json();
  assert.equal(lead.status, 'perdido');
  assert.equal(lead.motivoPerda, 'preco');
  assert.deepEqual(erros, []);
});

test('observações salvas e aviso quando a ficha mudou em outra aba', async (t) => {
  const { page, erros, base } = await abrirUi(t, [doMaps('Barbearia Um', 'a')]);
  await irParaKanban(page);
  await cartoes(page, 'avaliar').first().click();
  await page.locator('#ficha textarea').fill('primeira nota');
  await page.locator('#ficha button', { hasText: 'Salvar observações' }).click();
  await page.locator('#f-aviso', { hasText: 'salvas' }).waitFor();
  // Outra aba altera as observações: a revisão local fica velha.
  const { leads } = await (await page.request.get(`${base}/api/leads`)).json();
  const atual = leads[0];
  const r = await page.request.patch(`${base}/api/leads/${atual.id}`, { data: { notas: 'de outra aba', revisao: atual.revisao }, headers: { origin: base } });
  assert.equal(r.status(), 200);
  await page.locator('#ficha textarea').fill('segunda nota');
  await page.locator('#ficha button', { hasText: 'Salvar observações' }).click();
  await page.locator('#f-aviso', { hasText: 'outra aba' }).waitFor();
  assert.equal((await (await page.request.get(`${base}/api/leads/${atual.id}`)).json()).lead.notas, 'de outra aba');
  assert.deepEqual(erros, []);
});

test('em 390px de largura a página não rola para o lado', async (t) => {
  const leads = Array.from({ length: 8 }, (_, i) => doMaps(`Barbearia com nome bem comprido número ${i}`, String.fromCharCode(97 + i)));
  const { page, erros } = await abrirUi(t, leads, { largura: 390 });
  const larguras = () => page.evaluate(() => [document.documentElement.scrollWidth, window.innerWidth]);
  const cabe = async (onde) => { const [scroll, janela] = await larguras(); assert.ok(scroll <= janela, `${onde}: ${scroll} > ${janela}`); };
  await cabe('início');
  await irParaKanban(page);
  await cabe('kanban');
  await page.click('#modo button[data-m=lista]');
  await cabe('lista');
  await page.locator('#lista button', { hasText: 'Abrir' }).first().click();
  await cabe('ficha');
  assert.deepEqual(erros, []);
});

test('descartar e voltar para avaliar pela ficha', async (t) => {
  const { page, erros } = await abrirUi(t, [doMaps('Barbearia Um', 'a')]);
  await irParaKanban(page);
  await cartoes(page, 'avaliar').first().click();
  await page.locator('#ficha button', { hasText: 'Descartar' }).click();
  await page.locator('#ficha button', { hasText: 'Voltar para avaliar' }).click();
  await page.locator('#ficha button', { hasText: 'Aprovar' }).waitFor();
  await page.locator('#ficha button', { hasText: 'Fechar' }).click();
  assert.equal(await cartoes(page, 'avaliar').count(), 1);
  assert.equal(await cartoes(page, 'descartada').count(), 0);
  assert.deepEqual(erros, []);
});

// Capturas: o Maps falso espera o teste liberar, para dar tempo de ver o andamento na tela.
function mapsLento(leads) {
  let liberar;
  const espera = new Promise((resolve) => { liberar = resolve; });
  const capturarMaps = async (consulta, { onProgress }) => {
    onProgress({ stage: 'details', found: 2, collected: 1, total: 2 });
    await espera;
    return { consulta, leads };
  };
  return { capturarMaps, liberar };
}
const iniciarCaptura = async (page, segmento = 'Barbearia', cidade = 'Governador Valadares') => {
  await page.click('aside button[data-t=captura]');
  await page.fill('#seg', segmento);
  await page.fill('#cid', cidade);
  await page.fill('#lim', '2');
  await page.click('#cap-iniciar');
};

test('captura mostra andamento e os leads novos aparecem em Avaliar', async (t) => {
  const { capturarMaps, liberar } = mapsLento([doMaps('<img src=x onerror="window.__xss=1">Barbearia Nova', 'n'), doMaps('Barbearia Dois', 'o')]);
  const { page, erros } = await abrirUi(t, [], { servidor: { capturarMaps } });
  await iniciarCaptura(page);
  await page.locator('#cap-estado', { hasText: '1 de 2' }).waitFor();
  assert.equal(await page.locator('#cap-iniciar').isDisabled(), true);
  liberar();
  await page.locator('#cap-estado', { hasText: 'Captura concluída' }).waitFor();
  assert.match(await page.locator('#cap-estado').textContent(), /2 novos/);
  assert.equal(await page.locator('#cap-iniciar').isDisabled(), false);
  const linha = page.locator('#cap-tabela tr', { hasText: 'Barbearia em Governador Valadares' });
  assert.match(await linha.textContent(), /Google Maps/);
  await irParaKanban(page);
  assert.equal(await cartoes(page, 'avaliar').count(), 2);
  assert.match(await cartoes(page, 'avaliar').first().textContent(), /Barbearia/);
  assert.equal(await page.locator('#kanban img').count(), 0);
  assert.equal(await page.evaluate(() => window.__xss), undefined);
  assert.deepEqual(erros, []);
});

test('busca com HTML aparece como texto na tabela de capturas', async (t) => {
  const { capturarMaps, liberar } = mapsLento([doMaps('Barbearia Um', 'a')]);
  liberar();
  const { page, erros } = await abrirUi(t, [], { servidor: { capturarMaps } });
  const segmento = '<img src=x onerror="window.__xss=1">';
  await iniciarCaptura(page, segmento);
  await page.locator('#cap-estado', { hasText: 'Captura concluída' }).waitFor();
  assert.match(await page.locator('#cap-tabela').textContent(), /<img src=x onerror="window.__xss=1"> em Governador Valadares/);
  assert.equal(await page.locator('#captura img').count(), 0);
  assert.equal(await page.evaluate(() => window.__xss), undefined);
  assert.deepEqual(erros, []);
});

test('captura sem resultado mostra a mensagem e o Lead Scraper indisponível não trava o Maps', async (t) => {
  const capturarMaps = async () => ({ leads: [] });
  const { page, erros } = await abrirUi(t, [], { servidor: { capturarMaps } });
  await page.click('aside button[data-t=captura]');
  await page.locator('#cap-osm-aviso').waitFor(); // servidor sem a ponte: o aviso explica
  assert.equal(await page.locator('.fonte[data-f=osm]').isDisabled(), true);
  await page.fill('#seg', 'Barbearia');
  await page.fill('#cid', 'Governador Valadares');
  await page.click('#cap-iniciar');
  await page.locator('#cap-estado', { hasText: 'Nenhum resultado encontrado' }).waitFor();
  assert.equal(await page.locator('#cap-iniciar').isDisabled(), false);
  assert.deepEqual(erros, []);
});

test('Lead Scraper usa cidade e segmento da ponte e limita o raio a 25 km', async (t) => {
  const pedidos = [];
  const osm = {
    opcoes: async () => ({ cidades: ['Governador Valadares', 'Ipatinga'], segmentos: ['barbearia', 'academia'] }),
    capturarOsm: async (pedido) => { pedidos.push(pedido); return { consulta: `${pedido.segmento} em ${pedido.cidade}`, leads: [doMaps('Barbearia Osm', 'z', { origem: 'OpenStreetMap' })] }; },
  };
  const { page, erros } = await abrirUi(t, [], { servidor: { osm } });
  await page.click('aside button[data-t=captura]');
  await page.click('.fonte[data-f=osm]');
  await page.selectOption('#seg-osm', 'academia');
  await page.selectOption('#cid-osm', 'Ipatinga');
  await page.fill('#raio', '30');
  await page.click('#cap-iniciar');
  await page.locator('#cap-estado', { hasText: 'entre 0,2 e 25' }).waitFor(); // raio acima de 25 km não vai ao servidor
  assert.equal(pedidos.length, 0);
  await page.fill('#raio', '7');
  await page.click('#cap-iniciar');
  await page.locator('#cap-estado', { hasText: 'Captura concluída' }).waitFor();
  assert.deepEqual(pedidos.map(({ segmento, cidade, raioKm }) => ({ segmento, cidade, raioKm })), [{ segmento: 'academia', cidade: 'Ipatinga', raioKm: 7 }]);
  assert.match(await page.locator('#cap-tabela').textContent(), /Lead Scraper/);
  assert.deepEqual(erros, []);
});

test('preço salvo continua depois de recarregar', async (t) => {
  const { page, erros, base } = await abrirUi(t, []);
  const abrirPrecos = async () => {
    await page.click('aside button[data-t=config]');
    await page.click('#abas button[data-a=precos]');
  };
  await abrirPrecos();
  assert.equal(await page.inputValue('#cfg-entrada'), '197');
  assert.equal(await page.inputValue('#cfg-mensalidade'), '29,90');
  await page.fill('#cfg-entrada', '250');
  await page.fill('#cfg-mensalidade', '35,50');
  await page.click('[data-aba=precos] button:has-text("Salvar")');
  await page.locator('#cfg-aviso', { hasText: 'salvas' }).waitFor();
  const { config } = await (await page.request.get(`${base}/api/config`)).json();
  assert.deepEqual([config.entradaCents, config.mensalidadeCents], [25000, 3550]);
  await page.reload();
  await abrirPrecos();
  assert.equal(await page.inputValue('#cfg-entrada'), '250');
  assert.equal(await page.inputValue('#cfg-mensalidade'), '35,50');
  assert.deepEqual(erros, []);
});

test('configurações: valor inválido é recusado e mensagens são salvas', async (t) => {
  const { page, erros, base } = await abrirUi(t, []);
  await page.click('aside button[data-t=config]');
  await page.locator('#wa-estado', { hasText: 'Não conectado.' }).waitFor(); // WhatsApp sem sessão: só o botão Conectar
  assert.deepEqual([await page.locator('#wa-conectar').isVisible(), await page.locator('#wa-desconectar').isVisible(), await page.locator('#wa-qr').isVisible()], [true, false, false]);
  await page.click('#abas button[data-a=precos]');
  await page.fill('#cfg-entrada', 'abc');
  await page.click('[data-aba=precos] button:has-text("Salvar")');
  await page.locator('#cfg-aviso', { hasText: 'Informe' }).waitFor();
  await page.click('#abas button[data-a=msgs]');
  assert.equal(await page.locator('[data-aba=msgs] textarea').count(), 8);
  await page.fill('#msg-abertura', 'Oi, {nome}!');
  await page.click('[data-aba=msgs] button:has-text("Salvar")');
  await page.locator('#cfg-aviso', { hasText: 'salvas' }).waitFor();
  assert.equal((await (await page.request.get(`${base}/api/config`)).json()).config.mensagens.abertura, 'Oi, {nome}!');
  assert.deepEqual(erros, []);
});

test('captura e configurações em 390px não rolam para o lado', async (t) => {
  const { page, erros } = await abrirUi(t, [], { largura: 390 });
  const cabe = async (onde) => {
    const [scroll, janela] = await page.evaluate(() => [document.documentElement.scrollWidth, window.innerWidth]);
    assert.ok(scroll <= janela, `${onde}: ${scroll} > ${janela}`);
  };
  await page.click('aside button[data-t=captura]');
  await cabe('captura');
  await page.click('aside button[data-t=config]');
  await cabe('integrações');
  for (const aba of ['precos', 'msgs']) { await page.click(`#abas button[data-a=${aba}]`); await cabe(aba); }
  assert.deepEqual(erros, []);
});

// ---- Entrega 2: questionário e revisão ----
const instagramFalso = { estado: async () => ({ conectado: true, conectadoEm: '2026-12-15T10:00:00.000Z' }), conectar: async () => {} };

test('questionário envia os links acrescentados', { skip: 'criação do biolink fora da interface' }, async (t) => {
  const recebidos = [];
  const criador = { criar: async (id, dados) => { recebidos.push(dados); }, ajustar: async () => {} };
  const { page, erros } = await abrirUi(t, [doMaps('Barbearia Um', 'a')], { servidor: { criador, instagram: instagramFalso } });
  await irParaKanban(page);
  await cartoes(page, 'avaliar').first().click();
  await page.locator('#ficha button', { hasText: 'Aprovar' }).click();
  await page.locator('#ficha button', { hasText: 'Criar biolink' }).waitFor();
  // os dados do lead já vêm preenchidos
  assert.equal(await page.inputValue('#q-nome'), 'Barbearia Um');
  assert.equal(await page.inputValue('#q-endereco'), 'Rua a, 1');

  await page.fill('#q-instagram', '@mkbarbearia82');
  await page.fill('#q-maps', 'https://maps.app.goo.gl/x');
  await page.locator('#ficha button', { hasText: 'Acrescentar link' }).click();
  await page.locator('#ficha .q-link').last().fill('https://exemplo.test/agenda');
  await page.locator('#ficha button', { hasText: 'Acrescentar link' }).click();
  await page.locator('#ficha .q-link').last().fill('https://exemplo.test/tiktok');
  await page.locator('#ficha button', { hasText: 'Criar biolink' }).click();

  await page.locator('#ficha .pill', { hasText: 'Criando' }).waitFor();
  assert.equal(recebidos.length, 1);
  assert.equal(recebidos[0].instagram, '@mkbarbearia82');
  assert.equal(recebidos[0].linkMaps, 'https://maps.app.goo.gl/x');
  assert.deepEqual(recebidos[0].links, ['https://exemplo.test/agenda', 'https://exemplo.test/tiktok']);
  assert.deepEqual(erros, []);
});

test('link inválido no questionário mostra o erro e mantém o que foi digitado', { skip: 'criação do biolink fora da interface' }, async (t) => {
  const { page, erros } = await abrirUi(t, [doMaps('Barbearia Um', 'a')], { servidor: { criador: { criar: async () => {}, ajustar: async () => {} }, instagram: instagramFalso } });
  await irParaKanban(page);
  await cartoes(page, 'avaliar').first().click();
  await page.locator('#ficha button', { hasText: 'Aprovar' }).click();
  await page.fill('#q-instagram', '@mk');
  await page.locator('#ficha button', { hasText: 'Acrescentar link' }).click();
  await page.locator('#ficha .q-link').last().fill('javascript:alert(1)');
  await page.locator('#ficha button', { hasText: 'Criar biolink' }).click();
  await page.locator('#f-aviso', { hasText: 'http' }).waitFor();
  assert.equal(await page.inputValue('#q-instagram'), '@mk');
  assert.equal(await page.locator('#ficha button', { hasText: 'Criar biolink' }).isEnabled(), true);
  assert.deepEqual(erros, []);
});

test('revisão mostra a prévia, o que não foi achado e aceita pedido de ajuste', { skip: 'criação do biolink fora da interface' }, async (t) => {
  const raiz = await fs.mkdtemp(path.join(os.tmpdir(), 'crm-raiz-'));
  t.after(() => fs.rm(raiz, { recursive: true, force: true }));
  await fs.mkdir(path.join(raiz, 'out'));
  await fs.writeFile(path.join(raiz, 'out', 'mk.html'), '<p>prévia</p>');
  const ajustes = [];
  let liberar;
  const portao = new Promise((r) => { liberar = r; });
  const criador = ({ store }) => ({
    criar: async (id) => {
      await store.update(id, (r) => { Object.assign(r, { slug: 'mk', naoAchado: ['serviços e preços'], suposto: ['texto dos botões'] }); });
      await store.setStatus(id, 'revisar', { sistema: true });
    },
    ajustar: async (id, dados) => { ajustes.push(dados.texto); await portao; await store.setStatus(id, 'revisar', { sistema: true }); },
  });
  const { page, erros } = await abrirUi(t, [doMaps('Barbearia Um', 'a')], { servidor: { criador, instagram: instagramFalso, raiz } });
  await irParaKanban(page);
  await cartoes(page, 'avaliar').first().click();
  await page.locator('#ficha button', { hasText: 'Aprovar' }).click();
  await page.fill('#q-instagram', '@mk');
  await page.locator('#ficha button', { hasText: 'Criar biolink' }).click();

  await page.locator('#ficha .pill', { hasText: 'Revisar' }).waitFor({ timeout: 10000 });
  const quadro = page.locator('#ficha iframe');
  await quadro.waitFor();
  assert.match(await quadro.getAttribute('src'), /^http:\/\/127\.0\.0\.1:3201\/mk$/);
  assert.match(await page.locator('#ficha').textContent(), /serviços e preços/);
  assert.match(await page.locator('#ficha').textContent(), /texto dos botões/);

  await page.fill('#q-ajuste', 'deixe o título maior');
  await page.locator('#ficha button', { hasText: 'Pedir ajuste' }).click();
  await page.locator('#ficha .pill', { hasText: 'Criando' }).waitFor();
  liberar();
  await page.locator('#ficha .pill', { hasText: 'Revisar' }).waitFor({ timeout: 10000 });
  assert.deepEqual(ajustes, ['deixe o título maior']);
  assert.deepEqual(erros, []);
});

test('botão do Instagram copia a mensagem e Enviei anda o status', async (t) => {
  const hoje = new Intl.DateTimeFormat('en-CA', { timeZone: 'America/Sao_Paulo' }).format(new Date());
  const { page, erros, base } = await abrirUi(t, [doMaps('Barbearia Um', 'a')], { servidor: { instagram: instagramFalso } });
  await page.context().grantPermissions(['clipboard-read', 'clipboard-write'], { origin: base });
  await page.context().route(/^https:\/\/ig\.me\//, (rota) => rota.abort()); // a aba do Instagram não precisa abrir de verdade
  await irParaKanban(page);
  await cartoes(page, 'avaliar').first().click();
  await page.locator('#ficha button', { hasText: 'Aprovar' }).click();
  // Espera a ficha terminar de se redesenhar com o status novo: um redesenho atrasado trocaria o botão no meio do clique abaixo.
  await page.locator('#ficha .pill', { hasText: 'Preparar' }).waitFor();
  // a página é feita por fora: o dono cola o link e libera o envio
  await page.evaluate(async ([id, hoje]) => {
    await api('/api/leads/' + id, { method: 'PATCH', body: { dados: { instagram: 'https://www.instagram.com/mk/', publicUrl: 'https://previas.pages.dev/mk' } } });
  }, [await page.evaluate(() => leads[0].id), hoje]);
  // mudarStatus('enviar') consulta a lista em memória (leads): sem recarregar, ela não tem o link e o app abre o diálogo de link.
  await page.evaluate(async () => { await recarregar(); await abrirFicha(leads[0].id); });
  await page.locator('#ficha button', { hasText: 'Pronto para enviar' }).click();

  const mensagem = page.locator('#ficha textarea[aria-label="Mensagem pronta"]');
  await mensagem.waitFor({ timeout: 10000 });
  assert.match(await mensagem.inputValue(), /^Opa, Barbearia Um! Tudo bem\?$/);
  const instagram = page.locator('#ficha a[data-canal=instagram]');
  assert.equal(await instagram.getAttribute('href'), 'https://ig.me/m/mk');
  assert.match(await page.locator('#ficha a[data-canal=whatsapp]').getAttribute('href'), /^https:\/\/wa\.me\/55\d{10,11}\?text=Opa/);
  await instagram.click();
  await page.waitForFunction(async () => (await navigator.clipboard.readText()).startsWith('Opa, '));

  await page.locator('#ficha button', { hasText: 'Enviei pelo Instagram' }).click();
  await page.locator('#ficha .pill', { hasText: 'Abordado' }).waitFor();
  assert.match(await page.locator('#ficha textarea[aria-label="Mensagem pronta"]').inputValue(), /previas\.pages\.dev\/mk/);
  assert.deepEqual(erros, []);
});

// ---- Lista de prospecção e barra lateral ----
const quatro = () => [
  doMaps('Alfa A', 'a', { avaliacoes: 10, nota: 4.1, telefone: '(33) 98100-0001' }),
  doMaps('Bravo B', 'b', { avaliacoes: 300, nota: 4.8, telefone: '(33) 98100-0002' }),
  doMaps('Charlie C', 'c', { telefone: '(33) 3271-0003' }),
  doMaps('Delta D', 'd', { avaliacoes: 50, nota: 4.5, telefone: null, site: 'https://d.com' }),
];
const nomesDaLista = (page) => page.locator('#lista tr[data-id] td:first-child b').allTextContents();
const abrirLista = async (t, extras) => {
  const ui = await abrirUi(t, quatro(), extras);
  await irParaLeads(ui.page);
  await ui.page.locator('#lista table').waitFor();
  return ui;
};

test('Leads abre na lista, ordenada por avaliações, e sem avaliações mostra traço', async (t) => {
  const { page, erros } = await abrirLista(t);
  assert.equal(await page.locator('#modo button[data-m=lista]').getAttribute('aria-pressed'), 'true');
  assert.equal(await page.locator('#kanban').isHidden(), true);
  assert.deepEqual(await nomesDaLista(page), ['Bravo B', 'Delta D', 'Alfa A', 'Charlie C']);
  assert.equal((await page.locator('#lista tr[data-id]').nth(3).locator('td.aval').textContent()).trim(), '—');
  assert.match(await page.locator('#lista tr[data-id]').first().locator('td.aval').textContent(), /4,8.*300/);
  assert.deepEqual(erros, []);
});

test('ordenar pelo nome e inverter, buscar e filtrar por pílulas', async (t) => {
  const { page, erros } = await abrirLista(t);
  await page.click('th button[data-ordem=nome]');
  assert.deepEqual(await nomesDaLista(page), ['Alfa A', 'Bravo B', 'Charlie C', 'Delta D']);
  await page.click('th button[data-ordem=nome]');
  assert.deepEqual(await nomesDaLista(page), ['Delta D', 'Charlie C', 'Bravo B', 'Alfa A']);
  await page.click('th button[data-ordem=avaliacoes]');
  assert.deepEqual(await nomesDaLista(page), ['Bravo B', 'Delta D', 'Alfa A', 'Charlie C']);
  await page.click('th button[data-ordem=avaliacoes]'); // menos avaliações primeiro; sem avaliações continua por último
  assert.deepEqual(await nomesDaLista(page), ['Alfa A', 'Delta D', 'Bravo B', 'Charlie C']);

  await page.fill('#busca', 'bravo');
  assert.deepEqual(await nomesDaLista(page), ['Bravo B']);
  assert.equal((await page.locator('#fase button[data-f=""] .n').textContent()).trim(), '1');
  await page.fill('#busca', 'zzz');
  assert.match(await page.locator('#lista').textContent(), /Nenhum lead com esses filtros/);
  await page.fill('#busca', '');

  await page.click('button[data-filtro=site]');
  assert.deepEqual(await nomesDaLista(page), ['Delta D']);
  await page.click('button[data-filtro=site]');
  await page.click('button[data-filtro=whatsapp]');
  assert.deepEqual(await nomesDaLista(page), ['Alfa A', 'Bravo B']);
  assert.equal(await page.locator('button[data-filtro=whatsapp]').getAttribute('aria-pressed'), 'true');
  assert.deepEqual(erros, []);
});

test('clicar na linha abre a ficha e o Kanban continua disponível', async (t) => {
  const { page, erros } = await abrirLista(t);
  await page.locator('#lista tr[data-id]', { hasText: 'Bravo B' }).click();
  assert.equal(await page.locator('#f-nome').textContent(), 'Bravo B');
  await page.locator('#ficha button', { hasText: 'Fechar' }).click();
  await page.click('#modo button[data-m=kanban]');
  assert.equal(await page.locator('#kanban .col').first().isVisible(), true);
  assert.equal(await page.locator('#lista').isHidden(), true);
  assert.deepEqual(erros, []);
});

test('kanban: o cartão mostra os sinais e a busca filtra', async (t) => {
  const { page, erros } = await abrirUi(t, [doMaps('Alfa A', 'a', { telefone: '(33) 98100-0001' }), doMaps('Bravo B', 'b')]);
  await irParaKanban(page);
  assert.match(await cartoes(page, 'avaliar').filter({ hasText: 'Alfa A' }).textContent(), /WhatsApp/);
  await page.fill('#busca', 'bravo');
  assert.equal(await cartoes(page, 'avaliar').count(), 1);
  assert.deepEqual(erros, []);
});

test('WhatsApp só vira link para celular e o Instagram aparece como @usuário', async (t) => {
  const leads = [
    doMaps('Com Insta', 'i', { telefone: '(33) 98100-0009', instagram: 'https://www.instagram.com/barbearia.i/' }),
    doMaps('Com script', 'j', { telefone: '(33) 3271-0000', instagram: 'javascript:alert(1)' }),
  ];
  const { page, erros } = await abrirUi(t, leads);
  await irParaLeads(page);
  const insta = page.locator('#lista tr[data-id]', { hasText: 'Com Insta' });
  assert.equal(await insta.locator('a[href^="https://wa.me/55"]').count(), 1);
  assert.match(await insta.textContent(), /@barbearia\.i/);
  const script = page.locator('#lista tr[data-id]', { hasText: 'Com script' });
  assert.equal(await script.locator('a').count(), 0); // fixo sem link; javascript: sem link
  assert.match(await script.textContent(), /fixo/);
  assert.deepEqual(erros, []);
});

test('barra lateral recolhe, lembra o estado e mostra o @ do dono', async (t) => {
  const { page, erros, base } = await abrirUi(t, quatro());
  assert.equal((await page.locator('#menu-usuario').textContent()).trim(), 'Configure seu @');
  await page.click('#menu-recolher');
  assert.equal(await page.locator('aside.recolhido').count(), 1);
  const r = await page.request.put(`${base}/api/config`, { data: { instagram: '@barbeiro' }, headers: { origin: base } });
  assert.equal(r.status(), 200);
  await page.reload();
  await page.waitForSelector('aside.recolhido');
  await page.waitForFunction(() => document.querySelector('#menu-usuario').textContent.includes('@barbeiro'));
  await page.click('#menu-recolher');
  assert.equal(await page.locator('aside.recolhido').count(), 0);
  assert.match(await page.locator('#menu-status').textContent(), /\S/);
  assert.deepEqual(erros, []);
});

// ---- Início ----
const mesPassado = () => { const d = new Date(); return new Date(Date.UTC(d.getUTCFullYear(), d.getUTCMonth() - 1, 15, 15)).toISOString(); };
const tresLeads = () => [
  doMaps('Alfa', 'a', { capturado_em: new Date().toISOString(), telefone: '(33) 98100-0001' }),
  doMaps('Bravo', 'b', { capturado_em: new Date().toISOString(), telefone: '(33) 3271-0002' }),
  doMaps('Charlie', 'c', { capturado_em: mesPassado(), telefone: '(33) 98100-0003' }),
];

test('início mostra os quatro cartões, o gráfico por semana e a rosca do funil', async (t) => {
  const { page, erros, base } = await abrirUi(t, tresLeads());
  const { leads } = await (await page.request.get(`${base}/api/leads`)).json();
  const alfa = leads.find((lead) => lead.nome === 'Alfa');
  assert.equal((await page.request.patch(`${base}/api/leads/${alfa.id}`, { data: { status: 'aceitou' }, headers: { origin: base } })).status(), 200);
  await page.reload();
  await page.locator('#numeros .cartao').first().waitFor();

  const cartoes = page.locator('#numeros .cartao');
  assert.equal(await cartoes.count(), 4);
  assert.match(await cartoes.first().getAttribute('class'), /preto/);
  assert.match(await cartoes.nth(0).textContent(), /Leads captados/);
  assert.match(await cartoes.nth(0).textContent(), /3/);
  assert.match(await cartoes.nth(0).locator('.delta').textContent(), /\+100%/); // 2 neste mês contra 1 no anterior
  assert.match(await cartoes.nth(1).textContent(), /Com WhatsApp.*2|2.*Com WhatsApp/s);
  assert.match(await cartoes.nth(2).textContent(), /Em venda.*1|1.*Em venda/s);
  assert.match(await cartoes.nth(3).textContent(), /R\$\s*0,00/);

  assert.equal(await page.locator('#grafico-semanas svg').count(), 1);
  assert.equal(await page.locator('#rosca svg').count(), 1);
  assert.equal(await page.locator('#rosca li').count(), 5);
  assert.match(await page.locator('#rosca li', { hasText: 'A preparar' }).textContent(), /2/);
  assert.match(await page.locator('#rosca li', { hasText: 'Em conversa' }).textContent(), /1/);
  assert.equal(await page.locator('#hoje li').count() > 0, true);
  assert.deepEqual(erros, []);
});

test('início sem captura no mês anterior não mostra variação', async (t) => {
  const { page, erros } = await abrirUi(t, tresLeads().slice(0, 2));
  await page.locator('#numeros .cartao').first().waitFor();
  assert.equal(await page.locator('#numeros .delta').count(), 0);
  assert.deepEqual(erros, []);
});

// ---- Conferência ----
const conferenciaFalsa = (instagramUrl = 'https://www.instagram.com/barbearia_um/') => async (lead) => ({
  conferidoEm: '2026-12-16T12:00:00.000Z',
  site: { estado: 'respondeu', url: 'https://barbearia.example/' },
  instagram: { estado: 'achado_no_site', url: instagramUrl },
  whatsapp: { tipo: 'celular', link: 'https://wa.me/5533981000001' },
});

test('ficha sem conferência oferece "Conferir agora" e mostra o resultado', async (t) => {
  const { page, erros } = await abrirUi(t, [doMaps('Barbearia Um', 'a', { telefone: '(33) 98100-0001' })], { servidor: { conferencia: conferenciaFalsa() } });
  await irParaLeads(page);
  await page.click('#lista tbody tr');
  const bloco = page.locator('#ficha .conferencia');
  assert.match(await bloco.textContent(), /Ainda não conferido/);
  await bloco.getByRole('button', { name: 'Conferir agora' }).click();
  await page.locator('#ficha .conferencia [data-c=site]').filter({ hasText: 'Respondeu' }).waitFor();
  assert.match(await bloco.locator('[data-c=instagram]').textContent(), /Achado no site/);
  assert.equal(await bloco.locator('[data-c=instagram] a[href^="https://www.instagram.com/"]').count(), 1);
  assert.match(await bloco.locator('[data-c=whatsapp]').textContent(), /Celular/);
  assert.doesNotMatch(await bloco.textContent(), /Ainda não conferido/);
  assert.deepEqual(erros, []);
});

test('Instagram com javascript: vindo da conferência não vira link', async (t) => {
  const { page, erros } = await abrirUi(t, [doMaps('Barbearia Um', 'a')], { servidor: { conferencia: conferenciaFalsa('javascript:window.__xss=3') } });
  await irParaLeads(page);
  await page.click('#lista tbody tr');
  await page.getByRole('button', { name: 'Conferir agora' }).click();
  await page.locator('#ficha .conferencia [data-c=site]').filter({ hasText: 'Respondeu' }).waitFor();
  assert.equal(await page.locator('#ficha .conferencia a[href^="javascript"]').count(), 0);
  assert.equal(await page.evaluate(() => window.__xss), undefined);
  assert.deepEqual(erros, []);
});

test('"Conferir todos" mostra o andamento até concluir', async (t) => {
  const { page, erros } = await abrirUi(t, [doMaps('Alfa', 'a'), doMaps('Bravo', 'b')], { servidor: { conferencia: conferenciaFalsa() } });
  await irParaLeads(page);
  await page.click('#conferir-todos');
  await page.locator('#conferir-andamento').filter({ hasText: 'Conferência concluída' }).waitFor();
  await page.click('#lista tbody tr');
  assert.doesNotMatch(await page.locator('#ficha .conferencia').textContent(), /Ainda não conferido/);
  assert.deepEqual(erros, []);
});

test('Novo lead: o diálogo cria o lead, abre a ficha com os botões de link e recusa repetido', async (t) => {
  const { page, erros } = await abrirUi(t, [doMaps('Barbearia Um', 'a')]);
  await irParaLeads(page);
  await page.click('#novo-lead');
  await page.fill('#n-nome', 'Barbearia Manual');
  await page.fill('#n-telefone', '(33) 98100-0077');
  await page.fill('#n-instagram', '@manual.barber');
  await page.fill('#n-site', 'https://manual.example.com');
  await page.click('#n-ok');
  await page.locator('#ficha a.chip.instagram').waitFor();
  assert.equal(await page.locator('#f-nome').textContent(), 'Barbearia Manual');
  assert.equal(await page.locator('#ficha a.chip.site').getAttribute('href'), 'https://manual.example.com');
  assert.equal(await page.locator('#ficha a.chip.whatsapp').count(), 1);
  await page.locator('#ficha button', { hasText: 'Fechar' }).click();
  assert.equal(await page.locator('#lista tr[data-id]').count(), 2);
  await page.click('#novo-lead');
  await page.fill('#n-nome', 'Repetido');
  await page.fill('#n-telefone', '(33) 98100-0077');
  await page.click('#n-ok');
  await page.locator('#n-aviso:not([hidden])').waitFor();
  assert.match(await page.locator('#n-aviso').textContent(), /Já existe/);
  assert.equal(erros.filter((e) => !/409/.test(e)).length, 0);
});
