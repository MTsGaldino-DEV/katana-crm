// Telas do CRM no Chromium sem janela, contra o servidor real em porta 0 e pasta temporária.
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
async function abrirUi(t, leads, { largura = 1280 } = {}) {
  const dataDir = await fs.mkdtemp(path.join(os.tmpdir(), 'crm-ui-'));
  await fs.mkdir(path.join(dataDir, 'capturas'));
  await fs.writeFile(path.join(dataDir, 'capturas', 'maps-teste.json'), JSON.stringify({ consulta: 'barbearias em gv', leads }));
  const server = createServer({ dataDir });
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
