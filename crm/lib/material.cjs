// Junta, sem IA, o que o Claude vai receber em _work/<slug>/: briefing, perfil e mídia do Instagram,
// texto e captura de cada link e uma folha de contato por vídeo. Tudo vindo da internet é dado.
const fs = require('node:fs/promises');
const path = require('node:path');
const { handleDe, urlPublica: urlPublicaPadrao, hostPublico, MSG_ANEXAR } = require('./instagram.cjs');
const { rodar } = require('./site.cjs');

const IMAGEM = /\.(jpe?g|png|webp)$/i;
const VIDEO = /\.(mp4|mov)$/i;
const TEXTO_MAX = 20000;

// Navegador limpo, sem sessão: só enxerga o que qualquer visitante enxerga, e nunca a rede do dono.
async function capturarLink(url, destino, nome) {
  const { chromium } = require('playwright');
  const navegador = await chromium.launch();
  try {
    const context = await navegador.newContext({ viewport: { width: 390, height: 844 }, acceptDownloads: false, serviceWorkers: 'block' });
    const cache = new Map();
    await context.route('**/*', async (route) => {
      const { protocol, hostname } = new URL(route.request().url());
      if (!/^https?:$/.test(protocol)) return route.abort();
      if (!cache.has(hostname)) cache.set(hostname, hostPublico(hostname));
      return (await cache.get(hostname)) ? route.continue() : route.abort();
    });
    const page = await context.newPage();
    await page.goto(url, { waitUntil: 'domcontentloaded', timeout: 30000 });
    await page.waitForTimeout(3000);
    const texto = await page.evaluate(() => document.body?.innerText ?? '');
    await fs.writeFile(path.join(destino, `link-${nome}.txt`), `${url}\n\n${texto.slice(0, TEXTO_MAX)}\n`, 'utf8');
    await page.screenshot({ path: path.join(destino, `link-${nome}.png`) });
  } finally { await navegador.close(); }
}

const folhaDeContato = (video, saida) =>
  rodar('ffmpeg', ['-y', '-i', video, '-vf', 'fps=1,scale=180:-1,tile=7x4', '-frames:v', '1', saida], { timeout: 120_000 });

const mensagem = (erro) => String(erro?.message ?? erro).split('\n')[0].slice(0, 200);

async function juntar({ lead, respostas, destino, instagram, capturar = capturarLink, folha = folhaDeContato, urlPublica = urlPublicaPadrao }) {
  const avisos = [];
  const handle = handleDe(respostas.instagram);
  const links = (Array.isArray(respostas.links) ? respostas.links : []).map((l) => String(l).trim()).filter(Boolean);
  await fs.mkdir(destino, { recursive: true });
  const briefing = {
    nome: respostas.nome ?? lead.nome ?? '', endereco: respostas.endereco ?? '', telefone: respostas.telefone ?? '',
    instagram: handle ?? '', linkMaps: respostas.linkMaps ?? '', links,
  };
  await fs.writeFile(path.join(destino, 'briefing.json'), JSON.stringify(briefing, null, 2) + '\n', 'utf8');

  // Instagram: falhar não basta para parar se o dono já anexou imagens.
  if (handle) {
    try { await instagram.baixar(handle, destino); } catch (erro) { avisos.push(`Instagram: ${mensagem(erro)}`); }
  } else if (String(respostas.instagram ?? '').trim()) avisos.push('Instagram: o endereço informado não é válido.');
  const arquivos = await fs.readdir(destino);
  if (!arquivos.some((nome) => IMAGEM.test(nome))) {
    throw Object.assign(new Error(`Sem foto da barbearia. ${avisos.join(' ')} ${MSG_ANEXAR}`.trim()), { status: 422 });
  }

  const alvos = [...(briefing.linkMaps ? [['maps', briefing.linkMaps]] : []), ...links.map((url, i) => [String(i + 1), url])];
  for (const [nome, url] of alvos) {
    if (!(await urlPublica(url))) { avisos.push(`Link ${url}: não é um endereço público alcançável; foi ignorado.`); continue; }
    try { await capturar(url, destino, nome); } catch (erro) { avisos.push(`Link ${url}: ${mensagem(erro)}`); }
  }

  for (const video of (await fs.readdir(destino)).filter((nome) => VIDEO.test(nome))) {
    try { await folha(path.join(destino, video), path.join(destino, `folha-${path.parse(video).name}.jpg`)); }
    catch { avisos.push(`Vídeo ${video}: não foi possível gerar a folha de contato (ffmpeg).`); }
  }
  return { avisos };
}

module.exports = { juntar, capturarLink };
