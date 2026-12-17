// Captura de uma prévia já compilada (out/), sem internet.
// node crm/scripts/shot.cjs <slug> [--inject <arquivo.js>] [--eval <expressão>] [--largura <px>] [--altura <px>] [--out <nome.png>]
const fs = require('node:fs');
const path = require('node:path');
const { parseArgs } = require('node:util');
const { createStaticServer } = require('../lib/static.cjs');

const RAIZ = path.resolve(__dirname, '../..');
// Um nome só, sem barra, "..", ":" nem ponto no começo: nada sai de _work/<slug>/.
const nomeSimples = (nome) => /^\w[\w.-]*$/.test(nome) && !nome.includes('..');

async function main() {
  const { values, positionals } = parseArgs({
    allowPositionals: true,
    options: {
      inject: { type: 'string' }, eval: { type: 'string' }, out: { type: 'string', default: 'shot.png' },
      largura: { type: 'string', default: '390' }, altura: { type: 'string', default: '844' },
    },
  });
  const [slug = ''] = positionals;
  if (positionals.length !== 1 || !nomeSimples(slug)) throw new Error(`Slug inválido: "${slug}"`);
  if (!nomeSimples(values.out) || !values.out.endsWith('.png')) {
    throw new Error(`--out inválido: "${values.out}" (só o nome, terminado em .png)`);
  }
  // Só .js: não deixa o conteúdo de um .env ou .json entrar na página.
  const [largura, altura] = [values.largura, values.altura].map(Number);
  if (![largura, altura].every((n) => Number.isInteger(n) && n >= 200 && n <= 3000)) {
    throw new Error('--largura e --altura: inteiros de 200 a 3000');
  }
  if (values.inject && !/\.[cm]?js$/.test(values.inject)) throw new Error(`--inject inválido: "${values.inject}" (só .js)`);
  const script = values.inject && fs.readFileSync(values.inject, 'utf8');

  const { chromium } = require('playwright');
  const servidor = createStaticServer(path.join(RAIZ, 'out'));
  await new Promise((ok) => servidor.listen(0, '127.0.0.1', ok));
  const local = `127.0.0.1:${servidor.address().port}`;
  let browser;
  try {
    // Três travas contra saída de rede: proxy morto (só o servidor local passa direto), sem DNS e sem WebRTC por UDP.
    browser = await chromium.launch({
      // `<-loopback>` antes da exceção: as outras portas do computador também vão para o proxy morto.
      proxy: { server: 'http://127.0.0.1:9', bypass: `<-loopback>,${local}` },
      args: ['--host-resolver-rules=MAP * ~NOTFOUND, EXCLUDE 127.0.0.1', '--force-webrtc-ip-handling-policy=disable_non_proxied_udp'],
    });
    const context = await browser.newContext({
      viewport: { width: largura, height: altura },
      acceptDownloads: false,
      serviceWorkers: 'block',
    });
    await context.route('**/*', (route) => {
      const url = route.request().url();
      if (new URL(url).host === local) return route.continue();
      console.error(`bloqueado: ${url}`);
      return route.abort();
    });
    await context.routeWebSocket(/.*/, (ws) => ws.close());

    const page = await context.newPage();
    page.on('pageerror', (erro) => console.error(`erro na página: ${erro.message}`));
    const resposta = await page.goto(`http://${local}/${slug}`);
    if (!resposta.ok()) throw new Error(`out/${slug}.html não encontrado (rode npm run build)`);
    await page.waitForTimeout(4000);
    await page.evaluate(() => window.scrollTo({ top: 0, behavior: 'instant' }));
    if (script) await page.addScriptTag({ content: script });
    if (values.eval) {
      const resultado = await page.evaluate(values.eval);
      if (resultado !== undefined) console.log(JSON.stringify(resultado));
    }

    const destino = path.join(RAIZ, '_work', slug, values.out);
    await page.screenshot({ path: destino });
    console.log(destino);
  } finally {
    await browser?.close();
    servidor.close();
  }
}

main().catch((erro) => {
  console.error(erro.message);
  process.exitCode = 1;
});
