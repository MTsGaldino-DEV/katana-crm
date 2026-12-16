// Telas do Órion no Chromium sem janela, contra o servidor real em porta 0 e pasta temporária.
const assert = require('node:assert/strict');
const fs = require('node:fs/promises');
const os = require('node:os');
const path = require('node:path');
const test = require('node:test');
const { chromium } = require('playwright');
const { createServer } = require('../server.cjs');

const doMaps = (nome, lugar, extra = {}) => ({
  nome, telefone: `(33) 9${lugar.charCodeAt(0)}00-0000`, endereco: `Rua ${lugar}, 1`, site: null,
  google_maps_url: `https://www.google.com/maps/place/${lugar}/data=!4m7!3m6!1s0x${lugar}:0x1!8m2`,
  origem: 'Google Maps', capturado_em: '2026-12-01T10:00:00.000Z', ...extra,
});

// Sobe o servidor com as barbearias dadas, abre uma página e fecha tudo no fim do teste.
// Falha de script ou de CSP no console derruba o teste.
async function abrirUi(t, leads, { largura = 1280, servidor = {} } = {}) {
  const dataDir = await fs.mkdtemp(path.join(os.tmpdir(), 'crm-ui-'));
  await fs.mkdir(path.join(dataDir, 'capturas'));
  await fs.writeFile(path.join(dataDir, 'capturas', 'maps-teste.json'), JSON.stringify({ consulta: 'barbearias em gv', leads }));
  const server = createServer({ dataDir, ...servidor });
  await new Promise((resolve) => server.listen(0, '127.0.0.1', resolve));
  const browser = await chromium.launch();
  t.after(async () => {
    await browser.close();
    server.closeAllConnections();
    await new Promise((resolve) => server.close(resolve));
    await fs.rm(dataDir, { recursive: true, force: true });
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

test('aprovar pela ficha move o cartão para Criar biolink', async (t) => {
  const { page, erros } = await abrirUi(t, [doMaps('Barbearia Um', 'a')]);
  await irParaLeads(page);
  assert.equal(await cartoes(page, 'avaliar').count(), 1);
  await cartoes(page, 'avaliar').first().click();
  await page.locator('#ficha button', { hasText: 'Aprovar' }).click();
  await page.locator('#ficha .pill', { hasText: 'Criar biolink' }).waitFor();
  await page.locator('#ficha button', { hasText: 'Fechar' }).click();
  assert.equal(await cartoes(page, 'avaliar').count(), 0);
  assert.equal(await cartoes(page, 'criar').count(), 1);
  assert.match(await cartoes(page, 'criar').first().textContent(), /Barbearia Um/);
  assert.deepEqual(erros, []);
});

test('nome com HTML aparece como texto e não executa', async (t) => {
  const nome = '<img src=x onerror="window.__xss=1"><b>negrito</b>';
  const { page, erros } = await abrirUi(t, [doMaps(nome, 'b', { site: 'javascript:window.__xss=2' })]);
  await irParaLeads(page);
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
  await irParaLeads(page);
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
  await irParaLeads(page);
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
  await irParaLeads(page);
  await cabe('kanban');
  await page.click('#modo button[data-m=lista]');
  await cabe('lista');
  await page.locator('#lista button', { hasText: 'Abrir' }).first().click();
  await cabe('ficha');
  assert.deepEqual(erros, []);
});

test('descartar e voltar para avaliar pela ficha', async (t) => {
  const { page, erros } = await abrirUi(t, [doMaps('Barbearia Um', 'a')]);
  await irParaLeads(page);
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
  await irParaLeads(page);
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
  assert.equal(await page.locator('[data-aba=integra]').getByText('Em breve').count(), 1);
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

test('questionário envia os links acrescentados', async (t) => {
  const recebidos = [];
  const criador = { criar: async (id, dados) => { recebidos.push(dados); }, ajustar: async () => {} };
  const { page, erros } = await abrirUi(t, [doMaps('Barbearia Um', 'a')], { servidor: { criador, instagram: instagramFalso } });
  await irParaLeads(page);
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

test('link inválido no questionário mostra o erro e mantém o que foi digitado', async (t) => {
  const { page, erros } = await abrirUi(t, [doMaps('Barbearia Um', 'a')], { servidor: { criador: { criar: async () => {}, ajustar: async () => {} }, instagram: instagramFalso } });
  await irParaLeads(page);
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

test('revisão mostra a prévia, o que não foi achado e aceita pedido de ajuste', async (t) => {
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
  await irParaLeads(page);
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
  const criador = ({ store }) => ({
    criar: async (id) => {
      await store.update(id, (r) => { Object.assign(r, { slug: 'mk', publicUrl: 'https://previas.pages.dev/mk', previaCriada: hoje }); });
      await store.setStatus(id, 'enviar', { sistema: true });
    },
    ajustar: async () => {},
  });
  const { page, erros, base } = await abrirUi(t, [doMaps('Barbearia Um', 'a')], { servidor: { criador, instagram: instagramFalso } });
  await page.context().grantPermissions(['clipboard-read', 'clipboard-write'], { origin: base });
  await page.context().route(/^https:\/\/ig\.me\//, (rota) => rota.abort()); // a aba do Instagram não precisa abrir de verdade
  await irParaLeads(page);
  await cartoes(page, 'avaliar').first().click();
  await page.locator('#ficha button', { hasText: 'Aprovar' }).click();
  await page.fill('#q-instagram', '@mk');
  await page.locator('#ficha button', { hasText: 'Criar biolink' }).click();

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
