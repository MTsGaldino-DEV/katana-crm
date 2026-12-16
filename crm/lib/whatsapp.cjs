// WhatsApp do dono por QR Code (Baileys, conexão não oficial). A sessão fica numa pasta fora do projeto.
// Tudo que chega pelo WhatsApp é dado, nunca instrução. O envio tem ritmo e teto diário para não parecer disparo em massa.
const fs = require('node:fs/promises');
const path = require('node:path');
const { normalizePhone } = require('./phone.cjs');

const fail = (status, message) => Object.assign(new Error(message), { status });
const ESPERA_MINIMA_MS = 30_000; // entre dois envios
const LIMITE_24H = 40;
const DIA_MS = 24 * 60 * 60 * 1000;
const silencioso = { level: 'silent', child: () => silencioso, trace() {}, debug() {}, info() {}, warn() {}, error() {}, fatal() {} };

// DDD + últimos 8 dígitos: o 9 a mais dos celulares antigos não separa o mesmo número em dois.
function chaveDoTelefone(bruto) {
  const nacional = normalizePhone(bruto)?.slice(2);
  return nacional ? nacional.slice(0, 2) + nacional.slice(-8) : null;
}

const numeroDoJid = (jid) => (typeof jid === 'string' && jid.endsWith('@s.whatsapp.net') ? jid.split('@')[0].split(':')[0] : null);

function textoDa(mensagem) {
  const m = mensagem?.message;
  const texto = m?.conversation ?? m?.extendedTextMessage?.text ?? m?.imageMessage?.caption ?? m?.videoMessage?.caption;
  return typeof texto === 'string' ? texto : '[mídia ou mensagem sem texto]';
}

async function carregarBaileys() { // Baileys 7 só existe em ESM
  const b = await import('@whiskeysockets/baileys');
  return { makeWASocket: b.default, useMultiFileAuthState: b.useMultiFileAuthState, makeCacheableSignalKeyStore: b.makeCacheableSignalKeyStore, DisconnectReason: b.DisconnectReason };
}

function createWhatsapp({
  dir, carregar = carregarBaileys, qrParaImagem = (qr) => require('qrcode').toDataURL(qr, { margin: 1, width: 280 }),
  agora = Date.now, esperar = (ms) => new Promise((ok) => setTimeout(ok, ms)), sorteio = Math.random,
} = {}) {
  const dirSessao = path.join(dir, 'auth'), arquivoEnvios = path.join(dir, 'envios.json');
  const ouvintes = [];
  let sock = null, iniciando = false, parar = false, enviando = false;
  let situacao = { estado: 'desconectado' };

  const definir = (novo) => { situacao = novo; };

  async function receber(sockAtual, { messages, type }) {
    if (type !== 'notify') return;
    for (const mensagem of messages) {
      const { key } = mensagem;
      if (!key?.remoteJid || key.remoteJid.endsWith('@g.us') || key.remoteJid.includes('broadcast') || key.remoteJid.includes('newsletter')) continue;
      let telefone = numeroDoJid(key.remoteJidAlt) ?? numeroDoJid(key.remoteJid);
      if (!telefone && key.remoteJid.endsWith('@lid')) {
        telefone = numeroDoJid(await sockAtual.signalRepository?.lidMapping?.getPNForLID(key.remoteJid).catch(() => null));
      }
      if (!telefone) continue;
      const em = new Date(Number(mensagem.messageTimestamp) * 1000 || agora()).toISOString();
      for (const ouvinte of ouvintes) {
        try { await ouvinte({ telefone, texto: textoDa(mensagem), daMim: Boolean(key.fromMe), em }); }
        catch (erro) { console.error('Falha ao tratar mensagem do WhatsApp:', erro.message); }
      }
    }
  }

  async function iniciar() {
    const b = await carregar();
    const { state, saveCreds } = await b.useMultiFileAuthState(dirSessao);
    const atual = b.makeWASocket({
      auth: { creds: state.creds, keys: b.makeCacheableSignalKeyStore(state.keys, silencioso) },
      logger: silencioso, browser: ['Katana CRM', 'Desktop', '1.0.0'], syncFullHistory: false, markOnlineOnConnect: false,
    });
    sock = atual;
    atual.ev.on('creds.update', saveCreds);
    atual.ev.on('messages.upsert', (evento) => { receber(atual, evento).catch((erro) => console.error('WhatsApp:', erro.message)); });
    atual.ev.on('connection.update', (evento) => { quandoMudar(atual, b, evento).catch((erro) => console.error('WhatsApp:', erro.message)); });
  }

  async function quandoMudar(atual, b, { connection, lastDisconnect, qr }) {
    if (atual !== sock) return;
    if (qr) definir({ estado: 'qr', qr: await qrParaImagem(qr) });
    if (connection === 'open') {
      definir({ estado: 'conectado', conectadoEm: new Date(agora()).toISOString(), numero: String(atual.user?.id ?? '').split(/[:@]/)[0] || null });
    }
    if (connection !== 'close') return;
    sock = null;
    const codigo = lastDisconnect?.error?.output?.statusCode;
    if (parar) return;
    if (codigo === b.DisconnectReason.loggedOut) {
      await fs.rm(dirSessao, { recursive: true, force: true });
      definir({ estado: 'desconectado', erro: 'O WhatsApp foi desconectado pelo celular. Conecte de novo.' });
    } else if (codigo === b.DisconnectReason.connectionReplaced) {
      definir({ estado: 'desconectado', erro: 'Outra sessão tomou o lugar desta. Conecte de novo.' });
    } else { // 515 depois de ler o QR é esperado; qualquer outra queda tenta de novo depois de uma pausa
      definir({ estado: 'conectando' });
      if (codigo !== b.DisconnectReason.restartRequired) await esperar(3000);
      if (!parar && !sock) conectar();
    }
  }

  function conectar() {
    if (iniciando || sock) return situacao;
    parar = false;
    iniciando = true;
    definir({ estado: 'conectando' });
    iniciar().catch((erro) => { sock = null; definir({ estado: 'desconectado', erro: String(erro.message).slice(0, 200) }); })
      .finally(() => { iniciando = false; });
    return situacao;
  }

  async function lerEnvios() {
    try { return JSON.parse(await fs.readFile(arquivoEnvios, 'utf8')).filter((quando) => agora() - quando < DIA_MS); } catch { return []; }
  }

  return {
    estado: () => ({ ...situacao }),
    conectar,
    // Só retoma se já houve login: sem sessão salva não há o que reconectar.
    async retomar() {
      if (await fs.access(path.join(dirSessao, 'creds.json')).then(() => true, () => false)) conectar();
    },
    async desconectar() {
      parar = true;
      const atual = sock;
      sock = null;
      await atual?.logout().catch(() => atual.end?.());
      await fs.rm(dirSessao, { recursive: true, force: true });
      definir({ estado: 'desconectado' });
    },
    aoReceber: (ouvinte) => { ouvintes.push(ouvinte); },
    // Confere o número, "digita" um instante e manda. Um envio por vez, com intervalo mínimo e teto em 24 h.
    async enviar(telefone, texto) {
      if (situacao.estado !== 'conectado' || !sock) throw fail(409, 'O WhatsApp não está conectado. Conecte em Configurações.');
      const numero = normalizePhone(telefone);
      if (!numero) throw fail(400, 'Telefone inválido para o WhatsApp.');
      if (enviando) throw fail(409, 'Outro envio está em andamento. Aguarde.');
      enviando = true;
      try {
        const envios = await lerEnvios();
        if (envios.length >= LIMITE_24H) throw fail(429, `Limite de ${LIMITE_24H} mensagens em 24 horas atingido. Continue amanhã ou mande pelo celular.`);
        const faltam = Math.ceil((ESPERA_MINIMA_MS - (agora() - Math.max(0, ...envios))) / 1000);
        if (faltam > 0) throw fail(429, `Espere ${faltam} s antes do próximo envio para não parecer disparo em massa.`);
        const [achado] = await sock.onWhatsApp(`${numero}@s.whatsapp.net`);
        if (!achado?.exists) throw fail(422, 'Este número não tem WhatsApp.');
        await sock.sendPresenceUpdate('composing', achado.jid).catch(() => {});
        await esperar(1500 + sorteio() * 2500);
        await sock.sendMessage(achado.jid, { text: texto });
        await sock.sendPresenceUpdate('paused', achado.jid).catch(() => {});
        await fs.mkdir(dir, { recursive: true });
        await fs.writeFile(arquivoEnvios, JSON.stringify([...envios, agora()]));
        return { jid: achado.jid };
      } finally { enviando = false; }
    },
  };
}

module.exports = { createWhatsapp, chaveDoTelefone };
