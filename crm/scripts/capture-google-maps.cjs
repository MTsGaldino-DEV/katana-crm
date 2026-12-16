const assert = require('node:assert/strict');
const fs = require('node:fs/promises');
const fsSync = require('node:fs');
const path = require('node:path');
const { chromium } = require('playwright');
const { lerAvaliacao, ordenarPorAvaliacoes } = require('../lib/avaliacao.cjs');
const { instagramNosResultadosDoMaps } = require('../lib/conferencia.cjs');
const { abrirPerfilGoogle } = require('../lib/google.cjs');

// Com a conta Google conectada o Maps mostra "Resultados da web" no fim da ficha: um iframe do Google, carregado com atraso.
async function instagramDaFicha(page) {
  const painel = await page.getByRole('main').first().boundingBox().catch(() => null);
  if (painel) await page.mouse.move(painel.x + painel.width / 2, painel.y + painel.height / 2);
  for (let i = 0; i < 14; i++) {
    const quadro = page.frames().find(f => f.url().includes('google.com/search') && f.url().includes('ibp=gwp'));
    const texto = quadro ? await quadro.locator('body').innerText().catch(() => '') : '';
    const perfil = instagramNosResultadosDoMaps(texto);
    if (perfil) return perfil;
    if (/https?:\/\//.test(texto) || (!quadro && i >= 5)) return null; // já carregou sem Instagram, ou a ficha não tem a seção
    await page.mouse.wheel(0, 1000);
    await page.waitForTimeout(1000);
  }
  return null;
}

async function collectResults(page, onProgress = () => {}) {
  const feed = page.getByRole('feed');
  await feed.waitFor();
  await feed.locator('a[href*="/maps/place/"]').first().waitFor();
  const found = new Map();
  let previousState = '';
  let unchanged = 0;
  let stopReason = 'limite_de_rolagens';
  // shortcut: 120 rolagens por execucao, ampliar quando as buscas exigirem listas maiores.
  for (let scroll = 0; scroll <= 120; scroll++) {
    // O Maps acrescenta "·Link acessado" ao nome de quem você já abriu.
    const entries = await feed.locator('a[href*="/maps/place/"]').evaluateAll(anchors =>
      anchors.map(a => ({ name: a.getAttribute('aria-label')?.replace(/·Link acessado$/, ''), url: a.href,
        rotulo: a.closest('[role="article"]')?.querySelector('[role="img"][aria-label*="estrelas"]')?.getAttribute('aria-label') ?? null })).filter(a => a.name));
    for (const entry of entries) {
      const key = entry.url.match(/!1s([^!]+)/)?.[1] || entry.url.split('?')[0];
      found.set(key, entry);
    }
    console.log(`Rolagem ${scroll}: ${found.size} empresas encontradas.`);
    onProgress({ stage: 'searching', found: found.size, collected: 0, total: 0 });
    if (/Voc[eê] chegou ao final da lista|You've reached the end of the list/i.test(await feed.innerText())) {
      stopReason = 'fim_da_lista';
      break;
    }
    const position = await feed.evaluate(el => [el.scrollTop, el.scrollHeight]);
    const state = JSON.stringify([found.size, ...position]);
    unchanged = state === previousState ? unchanged + 1 : 0;
    if (unchanged >= 5) {
      stopReason = 'sem_novos_resultados';
      break;
    }
    previousState = state;
    if (scroll === 120) break;
    const box = await feed.boundingBox();
    assert(box, 'A lista de resultados nao esta visivel.');
    await page.mouse.move(box.x + box.width / 2, box.y + box.height / 2, { steps: 12 });
    await page.mouse.wheel(0, 450);
    await page.waitForTimeout(900);
  }
  const entries = [...found.values()].map(entry => ({ ...entry, ...(lerAvaliacao(entry.rotulo) ?? { nota: null, avaliacoes: null }) }));
  return { entries, stopReason };
}

function csvCell(value) {
  let text = String(value ?? '');
  if (/^[\s\u0000-\u001f]*[=+@-]/.test(text)) text = "'" + text;
  return '"' + text.replace(/"/g, '""') + '"';
}

// limit: corta a lista de resultados antes de abrir o detalhe de cada um.
async function captureLeads(query, { onProgress = () => {}, keepBrowserOpen = true, outputDir = path.resolve(__dirname, '../captures'), limit, perfilDir } = {}) {
  const searchUrl = 'https://www.google.com/maps/search/' + encodeURIComponent(query) + '/?hl=pt-BR';
  onProgress({ stage: 'opening', found: 0, collected: 0, total: 0 });
  // Com o perfil da conta Google (entrar-google.cmd) a ficha vem completa; sem ele, a captura segue sem Instagram.
  const logado = Boolean(perfilDir) && fsSync.existsSync(perfilDir);
  const browser = logado ? null : await chromium.launch({ headless: false, slowMo: 60 });
  const context = logado ? await abrirPerfilGoogle(chromium, perfilDir, { slowMo: 60 }) : await browser.newContext({ locale: 'pt-BR', viewport: { width: 1280, height: 900 } });
  let fechado = false;
  const closed = new Promise(resolve => context.once('close', () => { fechado = true; resolve(); }));
  try {
    context.setDefaultTimeout(15000);
    const page = logado ? context.pages()[0] ?? await context.newPage() : await context.newPage();
    await page.goto(searchUrl, { waitUntil: 'domcontentloaded', timeout: 45000 });
    const { entries: todas, stopReason } = await collectResults(page, onProgress);
    const entries = Number.isInteger(limit) && limit > 0 ? ordenarPorAvaliacoes(todas).slice(0, limit) : ordenarPorAvaliacoes(todas);
    const limitedView = (await page.locator('body').innerText()).includes('visualização limitada');
    assert(entries.length, 'Nenhuma empresa encontrada.');
    const directory = outputDir;
    await fs.mkdir(directory, { recursive: true });
    const basename = path.join(directory, 'google-maps-' + new Date().toISOString().replace(/[:.]/g, '-'));
    await page.screenshot({ path: basename + '.png' });
    const detail = await context.newPage();
    await detail.bringToFront();
    const leads = [];
    const failures = [];
    let interrupted = false;
    onProgress({ stage: 'details', found: entries.length, collected: 0, total: entries.length });
    for (const entry of entries) {
      try {
        await detail.goto(entry.url, { waitUntil: 'domcontentloaded', timeout: 45000 });
        await detail.getByRole('heading', { name: entry.name, exact: true }).waitFor();
        const data = await detail.evaluate(() => {
          const label = selector => document.querySelector(selector)?.getAttribute('aria-label')?.replace(/^[^:]+:\s*/, '').trim() || null;
          return {
            nome: [...document.querySelectorAll('h1')].map(h => h.innerText.trim()).filter(Boolean).pop(),
            telefone: label('[data-item-id^="phone:tel:"]'),
            endereco: label('[data-item-id="address"]'),
            site: document.querySelector('a[data-item-id="authority"]')?.href || null,
            // No detalhe a nota e a quantidade vêm em rótulos separados ("5,0 estrelas " e "14 avaliações").
            rotulo: [...document.querySelectorAll('[role="img"][aria-label]')].map(e => e.getAttribute('aria-label')).join(' ')
          };
        });
        assert.equal(data.nome, entry.name, 'Perfil diferente do resultado selecionado.');
        const { rotulo, ...perfil } = data;
        if (logado) perfil.instagram = await instagramDaFicha(detail);
        const { nota, avaliacoes } = entry.avaliacoes === null ? lerAvaliacao(rotulo) ?? entry : entry;
        const url = new URL(entry.url);
        for (const key of ['authuser', 'g_ep', 'rclk']) url.searchParams.delete(key);
        leads.push({ ...perfil, nota, avaliacoes, google_maps_url: url.href, origem: 'Google Maps', capturado_em: new Date().toISOString() });
        console.log(`Capturado ${leads.length}/${entries.length}: ${data.nome}`);
      } catch (error) {
        failures.push({ nome: entry.name, google_maps_url: entry.url, erro: error.message });
        console.error(`Falha em ${entry.name}: ${error.message}`);
        if (fechado || detail.isClosed()) { interrupted = true; break; }
      }
      onProgress({ stage: 'details', found: entries.length, collected: leads.length, total: entries.length, processed: leads.length + failures.length, failures: failures.length });
    }
    const output = { consulta: query, pesquisa_url: searchUrl, visualizacao_limitada: limitedView, motivo_parada: interrupted ? 'navegador_fechado' : stopReason, interrompida: interrupted, total_resultados_exibidos: entries.length, total_capturado: leads.length, falhas: failures, leads };
    onProgress({ stage: 'exporting', collected: leads.length, total: entries.length });
    await fs.writeFile(basename + '.json', JSON.stringify(output, null, 2) + '\n', { encoding: 'utf8', flag: 'wx' });
    const columns = ['nome', 'telefone', 'endereco', 'site', 'instagram', 'nota', 'avaliacoes', 'google_maps_url', 'origem', 'capturado_em'];
    const csv = '\ufeff' + [columns.join(';'), ...leads.map(lead => columns.map(key => csvCell(lead[key])).join(';'))].join('\r\n') + '\r\n';
    await fs.writeFile(basename + '.csv', csv, { encoding: 'utf8', flag: 'wx' });
    console.log(JSON.stringify({ status: 'CAPTURA_CONCLUIDA', total: leads.length, falhas: failures.length, visualizacao_limitada: limitedView, motivo_parada: output.motivo_parada, json: basename + '.json', csv: basename + '.csv' }));
    if (keepBrowserOpen && !fechado) {
      await page.bringToFront().catch(() => {});
      console.log('Navegador mantido aberto. Feche a janela para encerrar.');
      await closed;
    }
    return { id: path.basename(basename), ...output };
  } finally {
    await context.close().catch(() => {});
    await browser?.close();
  }
}

module.exports = { collectResults, csvCell, captureLeads, instagramDaFicha };
if (require.main === module) {
  const query = process.argv.slice(2).join(' ').trim() || 'barbearias em governador valadares';
  captureLeads(query).catch(error => { console.error(error); process.exitCode = 1; });
}
