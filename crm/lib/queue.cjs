// Fila única de criação, ajuste e publicação: um item por vez, guardada em dataDir/fila.json.
const fs = require('node:fs/promises');
const path = require('node:path');
const { randomUUID } = require('node:crypto');

const fail = (status, message) => Object.assign(new Error(message), { status });
const TIPOS = ['criar', 'ajustar', 'publicar'];
const ESTADOS = ['fila', 'rodando', 'falhou', 'pronto'];

function createQueue(dataDir, executores) {
  const arquivo = path.join(dataDir, 'fila.json');
  let itens = [];
  let carregada = null;
  let rodando = null;
  let gravacao = Promise.resolve();

  async function carregar() {
    let bruto;
    try { bruto = await fs.readFile(arquivo, 'utf8'); } catch (erro) { if (erro.code === 'ENOENT') return; throw erro; }
    let lista;
    try { lista = JSON.parse(bruto); } catch { /* tratado abaixo */ }
    if (!Array.isArray(lista) || !lista.every((i) => i && TIPOS.includes(i.tipo) && ESTADOS.includes(i.estado) && typeof i.leadId === 'string')) {
      throw fail(500, 'O arquivo fila.json está inválido e foi preservado. Corrija ou apague o arquivo.');
    }
    itens = lista;
  }
  // Se carregar falhar, a promessa guardada falha de novo em toda chamada: nada é gravado por cima do arquivo.
  const garantir = () => (carregada ??= carregar());

  // Grava o estado de quando a gravação roda, em ordem, sem duas escritas ao mesmo tempo.
  function salvar() {
    const grava = gravacao.then(async () => {
      await fs.mkdir(dataDir, { recursive: true });
      const temporario = `${arquivo}.${randomUUID()}.tmp`;
      try {
        await fs.writeFile(temporario, JSON.stringify(itens, null, 2) + '\n', { flag: 'wx' });
        await fs.rename(temporario, arquivo);
      } finally { await fs.rm(temporario, { force: true }); }
    });
    gravacao = grava.catch(() => {});
    return grava;
  }

  async function rodarFila() {
    for (let item; (item = itens.find((i) => i.estado === 'fila')); ) {
      Object.assign(item, { estado: 'rodando', progresso: 'Iniciando', erro: null, iniciadoEm: new Date().toISOString() });
      await salvar();
      try {
        await executores[item.tipo](item.leadId, item.dados, (texto) => { item.progresso = String(texto).slice(0, 300); salvar().catch(() => {}); });
        item.estado = 'pronto';
      } catch (erro) {
        item.estado = 'falhou';
        item.erro = String(erro?.message ?? erro).slice(0, 2000);
      }
      await salvar();
    }
  }

  function acordar() {
    rodando ??= rodarFila().catch((erro) => console.error('Falha na fila:', erro)).finally(() => { rodando = null; if (itens.some((i) => i.estado === 'fila')) acordar(); });
    return rodando;
  }

  const achar = (leadId) => itens.find((i) => i.leadId === leadId);

  return {
    async enfileirar(tipo, leadId, dados = {}) {
      if (!TIPOS.includes(tipo)) throw fail(400, 'Tipo de tarefa inválido.');
      await garantir();
      const atual = achar(leadId);
      if (atual && ['fila', 'rodando'].includes(atual.estado)) throw fail(409, 'Este lead já está na fila.');
      // Um lead tem um item só: o novo substitui o que já terminou ou falhou.
      itens = itens.filter((i) => i !== atual);
      itens.push({ tipo, leadId, dados, estado: 'fila', progresso: 'Na fila', erro: null, iniciadoEm: null });
      await salvar();
      acordar();
    },

    situacao(leadId) {
      const item = achar(leadId);
      return item ? { ...item } : null;
    },

    async tentarDeNovo(leadId) {
      await garantir();
      const item = achar(leadId);
      if (!item) throw fail(404, 'Não há tarefa para este lead.');
      if (item.estado !== 'falhou') throw fail(409, 'Só dá para tentar de novo o que falhou.');
      Object.assign(item, { estado: 'fila', progresso: 'Na fila', erro: null });
      await salvar();
      acordar();
    },

    // Ao iniciar o CRM: o que estava rodando foi interrompido; o que esperava na fila segue.
    async retomar() {
      await garantir();
      const interrompidos = itens.filter((i) => i.estado === 'rodando');
      for (const item of interrompidos) Object.assign(item, { estado: 'falhou', erro: 'Interrompida: o Órion foi fechado.' });
      await salvar();
      acordar();
      return interrompidos.map(({ tipo, leadId, dados }) => ({ tipo, leadId, dados }));
    },

    // Para os testes e para o encerramento: resolve quando não há mais nada rodando.
    async ocioso() {
      for (let ultima; ; ) {
        while (rodando) await rodando;
        ultima = gravacao;
        await ultima;
        if (!rodando && ultima === gravacao) return;
      }
    },
  };
}

module.exports = { createQueue };
