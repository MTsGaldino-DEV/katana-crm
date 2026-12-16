const assert = require('node:assert/strict');
const test = require('node:test');
const { conferirLead } = require('../lib/conferencia.cjs');

const publico = async () => [{ address: '93.184.216.34' }];
const html = (corpo, tipo = 'text/html; charset=utf-8') => new Response(corpo, { status: 200, headers: { 'content-type': tipo } });
const agora = () => new Date('2026-12-15T12:00:00.000Z');

// `paginas`: função url -> Response; devolve também as urls pedidas.
function falso(paginas) {
  const pedidas = [];
  return { pedidas, buscar: async (url) => { pedidas.push(url); return paginas(url); } };
}
const conferir = (lead, { buscar, resolver = publico } = {}) => conferirLead(lead, { buscar, resolver, agora });

test('lead sem site: sem_site e nenhuma requisição', async () => {
  const { buscar, pedidas } = falso(() => { throw new Error('não devia buscar'); });
  const c = await conferir({ site: null, telefone: null }, { buscar });
  assert.equal(c.site.estado, 'sem_site');
  assert.equal(c.site.url, null);
  assert.equal(c.instagram.estado, 'nao_achado');
  assert.deepEqual(pedidas, []);
});

test('site que é só rede social ou linktree não é buscado', async () => {
  for (const site of ['https://instagram.com/x', 'https://www.facebook.com/x', 'https://linktr.ee/x', 'https://wa.me/5533988398451']) {
    const { buscar, pedidas } = falso(() => { throw new Error('não devia buscar'); });
    const c = await conferir({ site }, { buscar });
    assert.equal(c.site.estado, 'so_rede_social', site);
    assert.equal(c.site.url, site);
    assert.deepEqual(pedidas, []);
  }
});

test('site que responde com link do Instagram: achado_no_site', async () => {
  const { buscar } = falso(() => html('<html><a href="https://www.instagram.com/barbearia.do.ze/">ig</a></html>'));
  const c = await conferir({ site: 'https://barbeariadoze.com.br' }, { buscar });
  assert.equal(c.site.estado, 'respondeu');
  assert.equal(c.instagram.estado, 'achado_no_site');
  assert.equal(c.instagram.url, 'https://www.instagram.com/barbearia.do.ze/');
});

test('link do Instagram que não é perfil não vale', async () => {
  const { buscar } = falso(() => html(`<a href="https://instagram.com/p/AbC">a</a><a href='https://www.instagram.com/reel/x'>b</a>
    <a href="https://instagram.com/accounts/login">c</a><a href="https://instagram.com/explore/">d</a><a href="https://instagram.com/share">e</a>
    <a href="https://instagram.com/${'a'.repeat(31)}">f</a>`));
  const c = await conferir({ site: 'https://barbeariadoze.com.br' }, { buscar });
  assert.equal(c.site.estado, 'respondeu');
  assert.equal(c.instagram.estado, 'nao_achado');
  assert.equal(c.instagram.url, null);
});

test('Instagram já informado no lead é mantido e o site continua conferido', async () => {
  const { buscar } = falso(() => html('<a href="https://instagram.com/outro">x</a>'));
  const c = await conferir({ site: 'https://barbeariadoze.com.br', instagram: 'https://www.instagram.com/meu.ig/' }, { buscar });
  assert.equal(c.instagram.estado, 'informado');
  assert.equal(c.instagram.url, 'https://www.instagram.com/meu.ig/');
});

test('host que resolve para endereço privado é bloqueado e nunca buscado', async () => {
  const { buscar, pedidas } = falso(() => html(''));
  const c = await conferir({ site: 'https://interno.exemplo' }, { buscar, resolver: async () => [{ address: '127.0.0.1' }] });
  assert.equal(c.site.estado, 'bloqueado');
  assert.deepEqual(pedidas, []);
});

test('redirecionamento para a rede local é bloqueado antes de buscar', async () => {
  const { buscar, pedidas } = falso(() => new Response(null, { status: 302, headers: { location: 'http://127.0.0.1/admin' } }));
  const c = await conferir({ site: 'https://barbeariadoze.com.br' }, { buscar });
  assert.equal(c.site.estado, 'bloqueado');
  assert.deepEqual(pedidas, ['https://barbeariadoze.com.br']);
});

test('erro, status 500, tipo que não é HTML e redirecionamentos demais: nao_respondeu', async () => {
  const casos = [
    () => { throw new Error('rede'); },
    () => new Response('erro', { status: 500, headers: { 'content-type': 'text/html' } }),
    () => html('%PDF-1.4 instagram.com/perfil', 'application/pdf'),
    () => new Response(null, { status: 302, headers: { location: 'https://barbeariadoze.com.br/' } }),
  ];
  for (const caso of casos) {
    const c = await conferir({ site: 'https://barbeariadoze.com.br' }, { buscar: falso(caso).buscar });
    assert.equal(c.site.estado, 'nao_respondeu');
    assert.equal(c.instagram.estado, 'nao_achado');
  }
});

test('lê só os primeiros 512 KB da página', async () => {
  const grande = `<p>${'x'.repeat(600 * 1024)}</p><a href="https://instagram.com/depois.do.limite">ig</a>`;
  const c = await conferir({ site: 'https://barbeariadoze.com.br' }, { buscar: falso(() => html(grande)).buscar });
  assert.equal(c.site.estado, 'respondeu');
  assert.equal(c.instagram.estado, 'nao_achado');
});

test('whatsapp segue o telefone do lead e conferidoEm vem do relógio injetado', async () => {
  const { buscar } = falso(() => html(''));
  const celular = await conferir({ telefone: '(33) 98839-8451' }, { buscar });
  assert.deepEqual(celular.whatsapp, { tipo: 'celular', link: 'https://wa.me/5533988398451' });
  assert.equal(celular.conferidoEm, '2026-12-15T12:00:00.000Z');
  assert.deepEqual((await conferir({ telefone: '(33) 3271-0000' }, { buscar })).whatsapp, { tipo: 'fixo', link: null });
  assert.deepEqual((await conferir({ telefone: null }, { buscar })).whatsapp, { tipo: null, link: null });
});

test('instagramNosResultadosDoMaps pega só perfil citado com @, não post nem reel', () => {
  const { instagramNosResultadosDoMaps } = require('../lib/conferencia.cjs');
  const gentil = ' https://www.instagram.com › gentilsbarbershop\nBarbearia Gentil\'s Barber Shop (@gentilsbarbershop)\nMomento especial\n https://www.instagram.com › reel\nReel by Gentil\'s (@gentilsbarbershop)\n https://www.instagram.com › ClZREawggv8\nSe liga nessa novidade';
  assert.equal(instagramNosResultadosDoMaps(gentil), 'https://www.instagram.com/gentilsbarbershop/');
  assert.equal(instagramNosResultadosDoMaps(' https://www.instagram.com › reel\nReel by X (@x)\n https://www.instagram.com › ClZREawggv8\nPhoto by X'), null);
  const cortado = ' https://www.instagram.com › hernandes.visagis...\nHernandes - Instagram\n3.5K+ followers · @hernandes.visagismo: “O corte certo muda ...';
  assert.equal(instagramNosResultadosDoMaps(cortado), 'https://www.instagram.com/hernandes.visagismo/');
  assert.equal(instagramNosResultadosDoMaps(''), null);
});
