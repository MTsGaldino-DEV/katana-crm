const assert = require('node:assert/strict');
const fs = require('node:fs/promises');
const os = require('node:os');
const path = require('node:path');
const test = require('node:test');
const site = require('../lib/site.cjs');

async function raizFalsa(t) {
  const raiz = await fs.mkdtemp(path.join(os.tmpdir(), 'crm-site-'));
  t.after(() => fs.rm(raiz, { recursive: true, force: true }));
  return raiz;
}
const gravar = async (arquivo, conteudo = '') => {
  await fs.mkdir(path.dirname(arquivo), { recursive: true });
  await fs.writeFile(arquivo, conteudo);
};
const existe = (arquivo) => fs.access(arquivo).then(() => true, () => false);

test('slug a partir de arroba, endereço e nome', () => {
  assert.equal(site.slugDe('https://www.instagram.com/_MK.Barbearia82/?igsh=x', 'Outro'), 'mk-barbearia82');
  assert.equal(site.slugDe('@mkbarbearia82', 'Outro'), 'mkbarbearia82');
  assert.equal(site.slugDe('', 'Barbearia São João'), 'barbearia-sao-joao');
  assert.equal(site.slugDe(null, 'Barbearia São João'), 'barbearia-sao-joao');
  assert.equal(site.slugDe('exemplo', 'x'), 'exemplo-barbearia');
  assert.equal(site.slugDe('@icon', 'x'), 'icon-barbearia');
  assert.throws(() => site.slugDe('', '???'), /slug/i);
  for (const s of [site.slugDe('@A..B__c', ''), site.slugDe('', 'Ñandú & Cia.')]) assert.match(s, /^[a-z0-9]+(-[a-z0-9]+)*$/);
});

test('criarPasta e renovar gravam previa.json sem BOM', async (t) => {
  const raiz = await raizFalsa(t);
  await site.criarPasta(raiz, 'mk', { nome: 'MK Barbearia', criada: '2026-12-15', cor: '#c9a24d' });
  const bruto = await fs.readFile(path.join(raiz, 'app/mk/previa.json'));
  assert.notEqual(bruto[0], 0xef);
  assert.deepEqual(JSON.parse(bruto.toString()), { nome: 'MK Barbearia', criada: '2026-12-15' });
  const rota = await fs.readFile(path.join(raiz, 'app/mk/card.png/route.tsx'), 'utf8');
  assert.match(rota, /cartaoPrevia\("MK Barbearia", "#c9a24d"\)/);
  await site.renovar(raiz, 'mk', '2026-12-20');
  assert.equal(JSON.parse(await fs.readFile(path.join(raiz, 'app/mk/previa.json'), 'utf8')).criada, '2026-12-20');
  await assert.rejects(site.renovar(raiz, 'mk', '20/12/2026'), /data/i);
  await assert.rejects(site.criarPasta(raiz, '../fora', { nome: 'x', criada: '2026-12-15', cor: '#000000' }), /slug/i);
  await assert.rejects(site.criarPasta(raiz, 'ok', { nome: 'x', criada: '2026-12-15', cor: 'red;}' }), /cor/i);
});

test('publicar uma não leva as outras', async (t) => {
  const raiz = await raizFalsa(t);
  for (const slug of ['a', 'b', 'exemplo']) await gravar(path.join(raiz, 'app', slug, 'page.tsx'));
  await gravar(path.join(raiz, 'app/[slug]/page.tsx'));
  for (const slug of ['a', 'exemplo']) await gravar(path.join(raiz, 'out', slug, 'card.png'));
  await gravar(path.join(raiz, 'out/b/perfil.jpg')); // b sem card.png
  for (const slug of ['a', 'b', 'exemplo']) {
    await gravar(path.join(raiz, 'out', `${slug}.html`));
    await gravar(path.join(raiz, 'out', `${slug}.txt`));
  }
  await gravar(path.join(raiz, 'out/_next/x.js'));
  await gravar(path.join(raiz, 'out/404.html'));

  await site.podar(raiz, ['a']);
  for (const ok of ['a.html', 'a.txt', 'a/card.png', '_next/x.js', '404.html']) assert.ok(await existe(path.join(raiz, 'out', ok)), ok);
  for (const fora of ['b.html', 'b.txt', 'b', 'exemplo.html', 'exemplo.txt', 'exemplo']) assert.ok(!(await existe(path.join(raiz, 'out', fora))), fora);
});

const FONTE_BOA = 'import { PreviaShell } from "@/components/previa-shell";\nexport default function P(){ return <PreviaShell nome="x" criada="2026-12-15">oi</PreviaShell>; }\n';

test('fonte com link de WhatsApp ou import do Node é reprovada', async (t) => {
  const raiz = await raizFalsa(t);
  const pagina = path.join(raiz, 'app/mk/page.tsx');
  await gravar(path.join(raiz, 'app/mk/previa.json'), '{}');

  await gravar(pagina, FONTE_BOA);
  assert.deepEqual(await site.conferirFonte(raiz, 'mk'), []);

  const ruins = ['wa.me/5533', 'https://api.whatsapp.com/send', 'href="tel:+5533"', 'process.env.X', 'require("fs")',
    'import fs from "node:fs"', 'import cp from "child_process"', 'fetch("https://x")', '"use server"'];
  for (const ruim of ruins) {
    await gravar(pagina, FONTE_BOA + `\n// ${ruim}\n`);
    assert.ok((await site.conferirFonte(raiz, 'mk')).length > 0, ruim);
  }

  await gravar(pagina, 'export default function P(){ return <div/>; }');
  assert.match((await site.conferirFonte(raiz, 'mk')).join(' '), /PreviaShell/);
  await fs.rm(path.join(raiz, 'app/mk/previa.json'));
  await gravar(pagina, FONTE_BOA);
  assert.match((await site.conferirFonte(raiz, 'mk')).join(' '), /previa\.json/);
  assert.match((await site.conferirFonte(raiz, 'nao-existe')).join(' '), /page\.tsx/);
});

test('saída sem aviso de prévia é reprovada', async (t) => {
  const raiz = await raizFalsa(t);
  const boa = '<html><meta name="robots" content="noindex"><p>Prévia feita para X</p><div id="travado"></div></html>';
  await gravar(path.join(raiz, 'out/mk.html'), boa);
  assert.deepEqual(await site.conferirSaida(raiz, 'mk'), []);
  for (const [nome, html] of [['aviso', boa.replace('Prévia feita para', 'Site de')], ['noindex', boa.replace('noindex', 'index')],
    ['travado', boa.replace('id="travado"', '')], ['wa.me', boa + '<a href="https://wa.me/55">x</a>'],
    ['api.whatsapp', boa + 'api.whatsapp.com']]) {
    await gravar(path.join(raiz, 'out/mk.html'), html);
    assert.ok((await site.conferirSaida(raiz, 'mk')).length > 0, nome);
  }
  assert.ok((await site.conferirSaida(raiz, 'sumiu')).length > 0);
});

test('arquivar tira a prévia do caminho da compilação', async (t) => {
  const raiz = await raizFalsa(t);
  await gravar(path.join(raiz, 'app/mk/page.tsx'), 'x');
  await gravar(path.join(raiz, 'public/mk/perfil.jpg'), 'x');
  await site.arquivar(raiz, 'mk', 'falhou');
  assert.ok(!(await existe(path.join(raiz, 'app/mk'))));
  assert.ok(!(await existe(path.join(raiz, 'public/mk'))));
  const [pasta] = await fs.readdir(path.join(raiz, '_work/mk'));
  assert.match(pasta, /^falhou-\d{4}-\d{2}-\d{2}/);
  assert.ok(await existe(path.join(raiz, '_work/mk', pasta, 'app/page.tsx')));
  assert.ok(await existe(path.join(raiz, '_work/mk', pasta, 'public/perfil.jpg')));
  await site.arquivar(raiz, 'mk', 'falhou'); // nada a mover: não quebra
});

test('podar e publicar trabalham numa pasta de saída à parte', async (t) => {
  const raiz = await raizFalsa(t);
  await gravar(path.join(raiz, 'app/a/page.tsx'));
  for (const slug of ['a', 'b']) {
    await gravar(path.join(raiz, 'copia', slug, 'card.png'));
    await gravar(path.join(raiz, 'copia', `${slug}.html`));
    await gravar(path.join(raiz, 'out', `${slug}.html`));
  }
  await site.podar(raiz, ['a'], 'copia');
  assert.ok(!(await existe(path.join(raiz, 'copia/b.html'))));
  assert.ok(await existe(path.join(raiz, 'copia/a.html')));
  assert.ok(await existe(path.join(raiz, 'out/b.html'))); // a saída original fica como estava
});
