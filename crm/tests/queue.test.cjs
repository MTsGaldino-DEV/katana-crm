const assert = require('node:assert/strict');
const fs = require('node:fs/promises');
const os = require('node:os');
const path = require('node:path');
const test = require('node:test');
const { createQueue } = require('../lib/queue.cjs');

async function pasta(t) {
  const dir = await fs.mkdtemp(path.join(os.tmpdir(), 'crm-fila-'));
  t.after(() => fs.rm(dir, { recursive: true, force: true }));
  return dir;
}
const porta = () => { let abrir; const aberta = new Promise((ok) => { abrir = ok; }); return { aberta, abrir }; };

test('roda um por vez, na ordem', async (t) => {
  const dir = await pasta(t);
  const eventos = [];
  const trava = porta();
  const fila = createQueue(dir, {
    async criar(id) { eventos.push(`início ${id}`); if (id === 'a') await trava.aberta; eventos.push(`fim ${id}`); },
    async ajustar(id) { eventos.push(`ajuste ${id}`); },
    publicar: async () => {},
  });
  await fila.enfileirar('criar', 'a', {});
  await fila.enfileirar('criar', 'b', {});
  await fila.enfileirar('ajustar', 'c', {});
  await new Promise((ok) => setTimeout(ok, 30));
  assert.deepEqual(eventos, ['início a']); // b e c esperam
  assert.equal(fila.situacao('b').estado, 'fila');
  trava.abrir();
  await fila.ocioso();
  assert.deepEqual(eventos, ['início a', 'fim a', 'início b', 'fim b', 'ajuste c']);
  assert.equal(fila.situacao('c').estado, 'pronto');
});

test('o mesmo lead não entra duas vezes', async (t) => {
  const dir = await pasta(t);
  const trava = porta();
  const fila = createQueue(dir, { criar: () => trava.aberta, ajustar: async () => {}, publicar: async () => {} });
  await fila.enfileirar('criar', 'a', {});
  await assert.rejects(fila.enfileirar('criar', 'a', {}), (erro) => erro.status === 409);
  await assert.rejects(fila.enfileirar('publicar', 'a', {}), (erro) => erro.status === 409);
  await assert.rejects(fila.enfileirar('tipo-estranho', 'z', {}), (erro) => erro.status === 400);
  trava.abrir();
  await fila.ocioso();
  await fila.enfileirar('ajustar', 'a', {}); // depois de pronto, pode de novo
  await fila.ocioso();
});

test('falha guarda a mensagem e permite tentar de novo', async (t) => {
  const dir = await pasta(t);
  let tentativas = 0;
  const fila = createQueue(dir, {
    async criar(id, dados, progresso) {
      progresso('Montando a página');
      if (++tentativas === 1) throw new Error('Build falhou: erro de sintaxe');
    },
    ajustar: async () => {}, publicar: async () => {},
  });
  await fila.enfileirar('criar', 'a', { x: 1 });
  await fila.ocioso();
  assert.equal(fila.situacao('a').estado, 'falhou');
  assert.match(fila.situacao('a').erro, /Build falhou/);
  assert.equal(fila.situacao('a').progresso, 'Montando a página');
  await assert.rejects(fila.tentarDeNovo('sem-item'), (erro) => erro.status === 404);
  await fila.tentarDeNovo('a');
  await fila.ocioso();
  assert.equal(fila.situacao('a').estado, 'pronto');
  assert.equal(fila.situacao('a').erro, null);
  await assert.rejects(fila.tentarDeNovo('a'), (erro) => erro.status === 409); // só o que falhou
  assert.equal(fila.situacao('inexistente'), null);
});

test('depois de reiniciar, o que rodava fica como interrompido', async (t) => {
  const dir = await pasta(t);
  const antes = createQueue(dir, { criar: () => new Promise(() => {}), ajustar: async () => {}, publicar: async () => {} });
  await antes.enfileirar('criar', 'a', { nome: 'MK' });
  await antes.enfileirar('criar', 'b', {});
  await new Promise((ok) => setTimeout(ok, 30));
  assert.equal(antes.situacao('a').estado, 'rodando');

  const feitos = [];
  const depois = createQueue(dir, { criar: async (id) => { feitos.push(id); }, ajustar: async () => {}, publicar: async () => {} });
  await depois.retomar();
  await depois.ocioso();
  assert.equal(depois.situacao('a').estado, 'falhou');
  assert.equal(depois.situacao('a').erro, 'Interrompida: o Órion foi fechado.');
  assert.deepEqual(depois.situacao('a').dados ?? {}, { nome: 'MK' });
  assert.deepEqual(feitos, ['b']); // o que estava na fila segue
  assert.equal(depois.situacao('b').estado, 'pronto');
});

test('ocioso só resolve com o fila.json final gravado e sem temporários', async (t) => {
  const dir = await pasta(t);
  const fila = createQueue(dir, {
    criar: async (id, dados, progresso) => { progresso('quase'); }, // gravação de progresso sem await
    ajustar: async () => {}, publicar: async () => {},
  });
  await fila.enfileirar('criar', 'a', {});
  await fila.ocioso();
  assert.deepEqual(await fs.readdir(dir), ['fila.json']);
  const [item] = JSON.parse(await fs.readFile(path.join(dir, 'fila.json'), 'utf8'));
  assert.equal(item.estado, 'pronto');
  assert.equal(item.progresso, 'quase');
});

test('arquivo da fila ilegível não derruba o CRM', async (t) => {
  const dir = await pasta(t);
  await fs.writeFile(path.join(dir, 'fila.json'), '{lixo');
  const fila = createQueue(dir, { criar: async () => {}, ajustar: async () => {}, publicar: async () => {} });
  await assert.rejects(fila.retomar(), /fila\.json/);
});
