// Semente dos testes: grava capturas no banco pelo mesmo caminho do servidor (saveCapture).
const { createStore } = require('../../lib/store.cjs');

const precosPadrao = async () => ({ entradaCents: 19700, mensalidadeCents: 2990 });

// capturas: [{ id?, fonte?, consulta?, leads }], em ordem. Devolve os ids gravados.
async function semear(banco, capturas, { precos = precosPadrao } = {}) {
  const store = createStore(banco, { precos });
  const ids = [];
  for (const { id, ...captura } of capturas) ids.push(await store.saveCapture(captura, id === undefined ? {} : { id }));
  return ids;
}

module.exports = { semear };
