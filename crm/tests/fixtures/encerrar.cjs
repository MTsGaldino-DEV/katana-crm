// Fim de teste com servidor: espera a fila terminar de gravar o fila.json, fecha o servidor e apaga a pasta.
// A fila marca o item como pronto antes da última gravação; apagar a pasta nesse intervalo falha (ENOTEMPTY/EPERM)
// ou recria a pasta. Sem tentativas e sem pausas: só espera a fila ficar ociosa.
const fs = require('node:fs/promises');

async function encerrar(server, dataDir) {
  await server.filaOciosa();
  server.closeAllConnections();
  await new Promise((resolve) => server.close(resolve));
  await fs.rm(dataDir, { recursive: true, force: true });
}

module.exports = { encerrar };
