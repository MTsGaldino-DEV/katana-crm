// Serve a pasta out/ só no computador. Quem chama escuta em 127.0.0.1.
const fs = require('node:fs/promises');
const http = require('node:http');
const path = require('node:path');

const TIPOS = {
  '.avif': 'image/avif', '.css': 'text/css; charset=utf-8', '.gif': 'image/gif', '.html': 'text/html; charset=utf-8',
  '.ico': 'image/x-icon', '.jpg': 'image/jpeg', '.jpeg': 'image/jpeg', '.js': 'text/javascript; charset=utf-8',
  '.json': 'application/json', '.mp4': 'video/mp4', '.png': 'image/png', '.svg': 'image/svg+xml',
  '.txt': 'text/plain; charset=utf-8', '.webm': 'video/webm', '.webp': 'image/webp', '.woff2': 'font/woff2',
};
// Recusa outro Host para um site de fora não ler os arquivos por DNS rebinding.
const HOST_LOCAL = /^(127\.0\.0\.1|localhost|\[::1\])(:\d+)?$/i;

function createStaticServer(dir) {
  const raiz = path.resolve(dir);
  // ponytail: sem Range; acrescentar se um vídeo precisar avançar ou for aberto no Safari.
  return http.createServer(async (req, res) => {
    const responder = (status, corpo, tipo = 'text/plain; charset=utf-8') =>
      res.writeHead(status, { 'content-type': tipo }).end(corpo);
    if (!HOST_LOCAL.test(req.headers.host ?? '')) return responder(403, 'Host recusado');

    let arquivo;
    try {
      arquivo = path.resolve(raiz, `.${decodeURIComponent(req.url.split('?')[0])}`);
    } catch {
      return responder(400, 'Endereço inválido');
    }
    if (arquivo === raiz) arquivo = path.join(raiz, 'index');
    if (!arquivo.startsWith(raiz + path.sep)) return responder(404, 'Não encontrado');

    // /slug entrega slug.html (a pasta slug/ existe ao lado, por causa do card.png).
    for (const candidato of [arquivo, `${arquivo}.html`]) {
      const corpo = await fs.readFile(candidato).catch(() => null);
      if (corpo) return responder(200, corpo, TIPOS[path.extname(candidato).toLowerCase()] ?? 'application/octet-stream');
    }
    responder(404, 'Não encontrado');
  });
}

module.exports = { createStaticServer };
