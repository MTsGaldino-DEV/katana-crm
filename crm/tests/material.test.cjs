const assert = require('node:assert/strict');
const fs = require('node:fs/promises');
const os = require('node:os');
const path = require('node:path');
const test = require('node:test');
const { handleDe, lerPerfil, urlPublica, hostDaMidiaOk } = require('../lib/instagram.cjs');
const { juntar } = require('../lib/material.cjs');
const fixture = require('./fixtures/perfil.json');

async function pasta(t) {
  const dir = await fs.mkdtemp(path.join(os.tmpdir(), 'crm-material-'));
  t.after(() => fs.rm(dir, { recursive: true, force: true }));
  return dir;
}
const nomes = async (dir) => (await fs.readdir(dir)).sort();
const lead = { id: 'a'.repeat(64), nome: 'Barbearia Exemplo' };
const respostas = { nome: 'Barbearia Exemplo', endereco: 'Rua A, 1', telefone: '(33) 99999-0000', linkMaps: '', instagram: '@barbearia.exemplo', links: [] };
const semFerramentas = { capturar: async () => { throw new Error('não deveria abrir link'); }, folha: async () => {} };

test('handle a partir de arroba, endereço ou texto solto', () => {
  assert.equal(handleDe('@barbearia.exemplo'), 'barbearia.exemplo');
  assert.equal(handleDe('https://www.instagram.com/_mk.barbearia82/?igsh=abc'), '_mk.barbearia82');
  assert.equal(handleDe('mkbarbearia82'), 'mkbarbearia82');
  for (const ruim of ['', null, 'a b', 'https://exemplo.com/x', '../x', 'x'.repeat(31)]) assert.equal(handleDe(ruim), null, String(ruim));
});

test('lê nome, bio, foto e publicações', () => {
  const perfil = lerPerfil(fixture);
  assert.equal(perfil.nome, 'Barbearia Exemplo');
  assert.match(perfil.bio, /Fé, foco/);
  assert.equal(perfil.foto, 'https://scontent.cdninstagram.com/v/perfil-hd.jpg');
  assert.deepEqual(perfil.publicacoes, [
    { imagem: 'https://scontent.cdninstagram.com/v/a.jpg', video: null, legenda: 'Degradê na régua' },
    { imagem: 'https://scontent.cdninstagram.com/v/b1.jpg', video: null, legenda: '' },
    { imagem: 'https://scontent.cdninstagram.com/v/b2.jpg', video: 'https://video.fbcdn.net/v/b2.mp4', legenda: '' },
  ]);
});

test('perfil privado, inexistente ou tela de login param a criação', () => {
  for (const json of [null, {}, { user: null, itens: [] }, { user: { ...fixture.user, is_private: true }, itens: [] }]) {
    assert.throws(() => lerPerfil(json), /anexe os arquivos/i);
  }
});

test('só baixa mídia dos domínios do Instagram', () => {
  assert.ok(hostDaMidiaOk('https://scontent.cdninstagram.com/a.jpg'));
  assert.ok(hostDaMidiaOk('https://video-gig2-1.xx.fbcdn.net/a.mp4'));
  assert.ok(hostDaMidiaOk('https://www.instagram.com/a.jpg'));
  for (const ruim of ['http://scontent.cdninstagram.com/a.jpg', 'https://cdninstagram.com.evil.com/a.jpg', 'https://evil.com/a.jpg',
    'https://127.0.0.1/a.jpg', 'ftp://x.fbcdn.net/a', 'não é url']) assert.ok(!hostDaMidiaOk(ruim), ruim);
});

test('link local ou interno é recusado', async () => {
  for (const url of ['http://127.0.0.1/', 'http://localhost:3200/', 'http://192.168.0.1/', 'http://10.0.0.5/', 'http://169.254.169.254/latest',
    'http://[::1]/', 'http://0.0.0.0/', 'http://[::ffff:7f00:1]/', 'http://[::ffff:c0a8:101]/', 'http://[::ffff:127.0.0.1]/', 'http://[64:ff9b::7f00:1]/', 'http://[fe80::1]/', 'file:///C:/Windows/win.ini', 'ftp://exemplo.com/', 'javascript:alert(1)', 'lixo']) {
    assert.equal(await urlPublica(url, { buscar: async () => ({ status: 200, headers: { get: () => null } }) }), false, url); // se passasse pela regra, a busca falsa diria 200
  }
  const resolver = async (host) => [host === 'interno.test' ? { address: '10.1.2.3' } : { address: '93.184.216.34' }];
  const resposta = (status, location) => ({ status, headers: { get: () => location } });
  assert.equal(await urlPublica('https://exemplo.test/', { resolver, buscar: async () => resposta(200) }), true);
  assert.equal(await urlPublica('https://interno.test/', { resolver, buscar: async () => resposta(200) }), false);
  // o destino do redirecionamento também conta
  const buscar = async (url) => (url === 'https://exemplo.test/' ? resposta(302, 'http://interno.test/x') : resposta(200));
  assert.equal(await urlPublica('https://exemplo.test/', { resolver, buscar }), false);
  const ciclo = async () => resposta(302, 'https://exemplo.test/');
  assert.equal(await urlPublica('https://exemplo.test/', { resolver, buscar: ciclo }), false);
});

test('junta briefing, perfil e mídia na pasta', async (t) => {
  const destino = await pasta(t);
  const baixou = [];
  const instagram = {
    async baixar(handle, dir) {
      baixou.push(handle);
      await fs.writeFile(path.join(dir, 'perfil.jpg'), 'x');
      await fs.writeFile(path.join(dir, 'post01-1.mp4'), 'v');
      await fs.writeFile(path.join(dir, 'perfil.json'), '{"nome":"Barbearia Exemplo"}');
    },
  };
  const folhas = [];
  const { avisos } = await juntar({ lead, respostas, destino, instagram, capturar: semFerramentas.capturar, folha: async (v, saida) => folhas.push(path.basename(v)) });
  assert.deepEqual(baixou, ['barbearia.exemplo']);
  assert.deepEqual(avisos, []);
  assert.deepEqual(folhas, ['post01-1.mp4']);
  const briefing = JSON.parse(await fs.readFile(path.join(destino, 'briefing.json'), 'utf8'));
  assert.deepEqual(briefing, { nome: 'Barbearia Exemplo', endereco: 'Rua A, 1', telefone: '(33) 99999-0000', instagram: 'barbearia.exemplo', linkMaps: '', links: [] });
  assert.ok((await nomes(destino)).includes('perfil.jpg'));
});

test('perfil que falha sem anexo para a criação e pede os arquivos', async (t) => {
  const destino = await pasta(t);
  const instagram = { baixar: async () => { throw new Error('O perfil é privado. Anexe os arquivos da barbearia.'); } };
  await assert.rejects(juntar({ lead, respostas, destino, instagram, ...semFerramentas }), /anexe os arquivos/i);
  const semHandle = { baixar: async () => { throw new Error('não deveria chamar'); } };
  await assert.rejects(juntar({ lead, respostas: { ...respostas, instagram: '' }, destino, instagram: semHandle, ...semFerramentas }), /anexe os arquivos/i);
});

test('sem perfil mas com anexos, segue com aviso', async (t) => {
  const destino = await pasta(t);
  await fs.writeFile(path.join(destino, 'minha-foto.jpg'), 'x');
  const instagram = { baixar: async () => { throw new Error('Sessão vencida.'); } };
  const { avisos } = await juntar({ lead, respostas, destino, instagram, ...semFerramentas });
  assert.equal(avisos.length, 1);
  assert.match(avisos[0], /Instagram.*Sessão vencida/);
  assert.ok((await nomes(destino)).includes('briefing.json'));
});

test('link recusado ou que falha vira aviso e os outros seguem', async (t) => {
  const destino = await pasta(t);
  await fs.writeFile(path.join(destino, 'minha-foto.jpg'), 'x');
  const feitos = [];
  const capturar = async (url, dir, n) => {
    if (url.includes('quebrado')) throw new Error('timeout');
    feitos.push([url, n]);
  };
  const resolver = async (host) => [{ address: host === 'interno.test' ? '10.0.0.9' : '93.184.216.34' }];
  const { avisos } = await juntar({
    lead, destino, instagram: { baixar: async () => {} }, capturar, folha: async () => {}, urlPublica: (u) => urlPublica(u, { resolver, buscar: async () => ({ status: 200, headers: { get: () => null } }) }),
    respostas: { ...respostas, instagram: '', linkMaps: 'https://maps.test/x', links: ['http://interno.test/admin', 'https://quebrado.test/', 'https://ok.test/'] },
  });
  assert.deepEqual(feitos.map(([u]) => u), ['https://maps.test/x', 'https://ok.test/']);
  assert.equal(avisos.length, 2);
  assert.match(avisos.join(' '), /interno\.test/);
  assert.match(avisos.join(' '), /quebrado\.test/);
});
