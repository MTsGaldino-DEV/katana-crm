const assert = require('node:assert/strict');
const { EventEmitter } = require('node:events');
const fs = require('node:fs/promises');
const os = require('node:os');
const path = require('node:path');
const test = require('node:test');
const { createWhatsapp, chaveDoTelefone } = require('../lib/whatsapp.cjs');

// Baileys de mentira: um soquete com os eventos e as chamadas que o sistema usa.
function montar(t, { existe = true } = {}) {
  const enviados = [], presencas = [];
  let relogio = 1_700_000_000_000;
  const soquete = Object.assign(new EventEmitter(), {
    user: { id: '5533988398451:12@s.whatsapp.net' }, loggedOut: false,
    onWhatsApp: async (jid) => [{ jid, exists: existe }],
    sendPresenceUpdate: async (estado) => { presencas.push(estado); },
    sendMessage: async (jid, conteudo) => { enviados.push([jid, conteudo.text]); },
    logout: async () => { soquete.loggedOut = true; },
  });
  soquete.ev = soquete;
  const baileys = {
    makeWASocket: () => soquete, useMultiFileAuthState: async () => ({ state: { creds: {}, keys: {} }, saveCreds: () => {} }),
    makeCacheableSignalKeyStore: (chaves) => chaves, DisconnectReason: { loggedOut: 401, connectionReplaced: 440, restartRequired: 515 },
  };
  return fs.mkdtemp(path.join(os.tmpdir(), 'crm-wa-')).then((dir) => {
    t.after(() => fs.rm(dir, { recursive: true, force: true }));
    const zap = createWhatsapp({
      dir, carregar: async () => baileys, qrParaImagem: async (qr) => `data:image/png;base64,${qr}`,
      agora: () => relogio, esperar: async () => {}, sorteio: () => 0,
    });
    return { zap, soquete, enviados, presencas, dir, passar: (ms) => { relogio += ms; } };
  });
}
const aguardar = async (condicao) => { for (let i = 0; i < 100 && !condicao(); i++) await new Promise((ok) => setTimeout(ok, 5)); };

async function conectado(t, opcoes) {
  const app = await montar(t, opcoes);
  app.zap.conectar();
  await aguardar(() => app.soquete.listenerCount('connection.update'));
  app.soquete.emit('connection.update', { qr: 'CODIGO' });
  await aguardar(() => app.zap.estado().estado === 'qr');
  app.soquete.emit('connection.update', { connection: 'open' });
  assert.equal(app.zap.estado().estado, 'conectado');
  return app;
}

test('o QR vira imagem e a conexão guarda o número', async (t) => {
  const { zap, soquete } = await montar(t);
  assert.equal(zap.estado().estado, 'desconectado');
  zap.conectar();
  await aguardar(() => soquete.listenerCount('connection.update'));
  soquete.emit('connection.update', { qr: 'CODIGO' });
  await aguardar(() => zap.estado().estado === 'qr');
  assert.deepEqual(zap.estado(), { estado: 'qr', qr: 'data:image/png;base64,CODIGO' });
  soquete.emit('connection.update', { connection: 'open' });
  assert.equal(zap.estado().estado, 'conectado');
  assert.equal(zap.estado().numero, '5533988398451');
  assert.equal(zap.estado().qr, undefined);
});

test('sair pelo celular apaga a sessão e pede nova leitura', async (t) => {
  const { zap, soquete, dir } = await conectado(t);
  await fs.mkdir(path.join(dir, 'auth'), { recursive: true });
  soquete.emit('connection.update', { connection: 'close', lastDisconnect: { error: { output: { statusCode: 401 } } } });
  await aguardar(() => zap.estado().estado === 'desconectado');
  assert.match(zap.estado().erro, /desconectado pelo celular/);
  assert.equal(await fs.access(path.join(dir, 'auth')).then(() => true, () => false), false);
});

test('desconectar faz logout e apaga a sessão', async (t) => {
  const { zap, soquete, dir } = await conectado(t);
  await fs.mkdir(path.join(dir, 'auth'), { recursive: true });
  await zap.desconectar();
  assert.equal(soquete.loggedOut, true);
  assert.deepEqual(zap.estado(), { estado: 'desconectado' });
  await assert.rejects(zap.enviar('(33) 98839-8451', 'oi'), { status: 409 });
});

test('envio confere o número, respeita o intervalo e o teto de 24 horas', async (t) => {
  const { zap, enviados, presencas, passar } = await conectado(t);
  await assert.rejects(zap.enviar('123', 'oi'), { status: 400 });
  assert.deepEqual(await zap.enviar('(33) 98839-8451', 'Opa!'), { jid: '5533988398451@s.whatsapp.net' });
  assert.deepEqual(enviados, [['5533988398451@s.whatsapp.net', 'Opa!']]);
  assert.deepEqual(presencas, ['composing', 'paused']);

  await assert.rejects(zap.enviar('(33) 98839-8451', 'de novo'), { status: 429, message: /Espere 30 s/ });
  passar(31_000);
  await zap.enviar('(33) 98839-8451', 'agora vai');
  assert.equal(enviados.length, 2);

  for (let i = 0; i < 38; i++) { passar(31_000); await zap.enviar('(33) 98839-8451', `m${i}`); }
  passar(31_000);
  await assert.rejects(zap.enviar('(33) 98839-8451', 'quadragésima primeira'), { status: 429, message: /Limite de 40/ });
  passar(24 * 3600_000);
  await zap.enviar('(33) 98839-8451', 'no dia seguinte');
});

test('número sem WhatsApp não é enviado nem conta no limite', async (t) => {
  const { zap, enviados } = await conectado(t, { existe: false });
  await assert.rejects(zap.enviar('(33) 98839-8451', 'oi'), { status: 422, message: /não tem WhatsApp/ });
  await assert.rejects(zap.enviar('(33) 98839-8451', 'oi'), { status: 422 }); // sem registro de envio, não cai em 429
  assert.deepEqual(enviados, []);
});

test('mensagens recebidas: acha o telefone pelo LID, ignora grupos e histórico', async (t) => {
  const { zap, soquete } = await conectado(t);
  const recebidas = [];
  zap.aoReceber((m) => { recebidas.push(m); });
  const entra = (key, message, type = 'notify') => soquete.emit('messages.upsert', { type, messages: [{ key, message, messageTimestamp: 1_765_000_000 }] });

  entra({ remoteJid: '123@lid', remoteJidAlt: '553388398451@s.whatsapp.net', fromMe: false }, { conversation: 'Opa' });
  entra({ remoteJid: '5533988398451@s.whatsapp.net', fromMe: true }, { extendedTextMessage: { text: 'pelo celular' } });
  entra({ remoteJid: '555@g.us' }, { conversation: 'grupo' });
  entra({ remoteJid: '5533988398451@s.whatsapp.net' }, { conversation: 'histórico' }, 'append');
  entra({ remoteJid: '5533988398451@s.whatsapp.net' }, { imageMessage: {} });
  await aguardar(() => recebidas.length >= 3);

  assert.deepEqual(recebidas.map((m) => [m.telefone, m.texto, m.daMim]), [
    ['553388398451', 'Opa', false], ['5533988398451', 'pelo celular', true], ['5533988398451', '[mídia ou mensagem sem texto]', false],
  ]);
  assert.match(recebidas[0].em, /^2025-12-\d\dT/);
});

test('o mesmo celular com e sem o 9 tem a mesma chave', () => {
  assert.equal(chaveDoTelefone('(33) 98839-8451'), chaveDoTelefone('553388398451'));
  assert.notEqual(chaveDoTelefone('(33) 98839-8451'), chaveDoTelefone('(33) 98839-8452'));
  assert.equal(chaveDoTelefone('abc'), null);
});
