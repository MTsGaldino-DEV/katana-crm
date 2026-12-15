// Lê a pasta out/: rodar `npm run build` na raiz antes.
const assert = require('node:assert/strict');
const { execFile } = require('node:child_process');
const fs = require('node:fs');
const http = require('node:http');
const path = require('node:path');
const test = require('node:test');

const RAIZ = path.resolve(__dirname, '../..');
const SHOT = path.join(RAIZ, 'crm/scripts/shot.cjs');

const ouvir = (servidor) => new Promise((ok) => servidor.listen(0, '127.0.0.1', () => ok(servidor.address().port)));
const pedir = (port, caminho, headers) =>
  new Promise((ok, erro) => {
    http.get({ host: '127.0.0.1', port, path: caminho, headers, agent: false }, (res) => {
      res.resume();
      ok(res.statusCode);
    }).on('error', erro);
  });
const shot = (...args) =>
  new Promise((ok) => {
    execFile(process.execPath, [SHOT, ...args], { cwd: RAIZ, timeout: 60_000 }, (erro, stdout, stderr) =>
      ok({ codigo: erro ? erro.code : 0, stdout, stderr }),
    );
  });

test('a prévia de exemplo mantém a parte comum', () => {
  const html = fs.readFileSync(path.join(RAIZ, 'out/exemplo.html'), 'utf8');
  for (const trecho of ['Prévia feita para', 'noindex', 'id="travado"']) assert.ok(html.includes(trecho), trecho);
  for (const trecho of ['wa.me/', 'api.whatsapp.com']) assert.ok(!html.includes(trecho), trecho);
});

test('servidor estático não sai da pasta', async (t) => {
  const { createStaticServer } = require('../lib/static.cjs');
  const servidor = createStaticServer(path.join(RAIZ, 'out'));
  const port = await ouvir(servidor);
  t.after(() => servidor.close());

  assert.equal(await pedir(port, '/exemplo'), 200);
  assert.equal(await pedir(port, '/%2e%2e%2fpackage.json'), 404);
  assert.equal(await pedir(port, '/..%5cpackage.json'), 404);
  assert.equal(await pedir(port, '/exemplo', { host: 'exemplo.com' }), 403);
  assert.equal(await pedir(port, '/exemplo', { host: `localhost:${port}` }), 200);
});

test('a captura recusa nome que sai de _work/<slug>/', async () => {
  for (const args of [['../fora'], ['a/b'], ['..'], ['exemplo', '--out', '../a.png'], ['exemplo', '--out', 'x\\a.png'],
    ['exemplo', '--out', 'a.txt'], ['exemplo', '--inject', 'package.json']]) {
    const r = await shot(...args);
    assert.notEqual(r.codigo, 0, args.join(' '));
    assert.match(r.stderr, /inválido/, args.join(' '));
  }
});

test('a captura não deixa a página falar com nada além do servidor dela', async (t) => {
  let conexoes = 0;
  const fora = http.createServer((_, res) => res.end('ok'));
  fora.on('connection', () => conexoes++);
  const port = await ouvir(fora);
  const png = path.join(RAIZ, '_work/exemplo/teste-rede.png');
  t.after(() => {
    fora.closeAllConnections();
    fora.close();
    fs.rmSync(png, { force: true });
  });

  const tentativas = `(async () => {
    const url = 'http://127.0.0.1:${port}/';
    await fetch(url, { mode: 'no-cors' }).catch(() => {});
    await fetch('http://localhost:${port}/', { mode: 'no-cors' }).catch(() => {});
    new Image().src = url + 'img';
    new WebSocket('ws://127.0.0.1:${port}/');
    navigator.sendBeacon(url, 'x');
    window.open(url);
    const link = Object.assign(document.createElement('link'), { rel: 'preconnect', href: url });
    document.head.appendChild(link);
    await new Promise((ok) => setTimeout(ok, 1000));
    return 'tentou';
  })()`;
  const r = await shot('exemplo', '--eval', tentativas, '--out', 'teste-rede.png');

  assert.equal(r.codigo, 0, r.stderr);
  assert.match(r.stdout, /tentou/);
  assert.ok(fs.existsSync(png));
  assert.equal(conexoes, 0);
});
