// Pastas das prévias (app/<slug>, public/<slug>), conferência do que a IA escreveu, compilação e publicação.
// Slug, nome e cor vêm de leads capturados da internet: tudo é validado antes de virar caminho ou código.
const { execFile } = require('node:child_process');
const fs = require('node:fs/promises');
const path = require('node:path');

const fail = (status, message) => Object.assign(new Error(message), { status });
const SLUG = /^[a-z0-9]+(-[a-z0-9]+)*$/;
// Nomes que já são rotas ou arquivos do projeto de prévias.
const RESERVADOS = new Set(['exemplo', 'icon', 'api', 'static']);
const slugOk = (slug) => typeof slug === 'string' && SLUG.test(slug) && slug.length <= 60;
const exigirSlug = (slug) => { if (!slugOk(slug)) throw fail(400, `slug inválido: "${slug}"`); };
const dataOk = (data) => typeof data === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(data) && !Number.isNaN(Date.parse(data));
const existe = (arquivo) => fs.access(arquivo).then(() => true, () => false);

const limpar = (texto) => String(texto ?? '').normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase()
  .replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '').slice(0, 60).replace(/-+$/, '');

// Usuário de uma arroba, de um endereço do Instagram (com ?igsh=) ou de um texto solto.
function handleDoInstagram(texto) {
  if (typeof texto !== 'string' || !texto.trim()) return '';
  const bruto = texto.trim();
  if (/^https?:\/\//i.test(bruto)) {
    try {
      const url = new URL(bruto);
      return /^(www\.)?instagram\.com$/i.test(url.hostname) ? url.pathname.split('/').filter(Boolean)[0] ?? '' : '';
    } catch { return ''; }
  }
  return bruto.replace(/^@/, '').split(/[/?#]/)[0];
}

function slugDe(instagram, nome) {
  const slug = limpar(handleDoInstagram(instagram)) || limpar(nome);
  if (!slug) throw fail(400, 'Não foi possível montar o slug: informe o Instagram ou o nome.');
  return RESERVADOS.has(slug) ? `${slug}-barbearia` : slug;
}

const ROTA_CARD = (nome, cor) => `import { cartaoPrevia } from "@/lib/previa-meta";

export const dynamic = "force-static";

export async function GET() {
  return cartaoPrevia(${JSON.stringify(nome)}, ${JSON.stringify(cor)});
}
`;

// Sem BOM: o Next não lê o previa.json com ele.
const gravarJson = (arquivo, dados) => fs.writeFile(arquivo, JSON.stringify(dados) + '\n', 'utf8');

async function criarPasta(raiz, slug, { nome, criada, cor }) {
  exigirSlug(slug);
  if (typeof nome !== 'string' || !nome.trim() || nome.length > 120 || /[\u0000-\u001f]/.test(nome)) throw fail(400, 'Nome inválido.');
  if (!dataOk(criada)) throw fail(400, 'Data inválida: use AAAA-MM-DD.');
  if (typeof cor !== 'string' || !/^#[0-9a-f]{6}$/i.test(cor)) throw fail(400, 'Cor inválida: use #rrggbb.');
  const pasta = path.join(raiz, 'app', slug);
  await fs.mkdir(path.join(pasta, 'card.png'), { recursive: true });
  await gravarJson(path.join(pasta, 'previa.json'), { nome: nome.trim(), criada });
  await fs.writeFile(path.join(pasta, 'card.png', 'route.tsx'), ROTA_CARD(nome.trim(), cor), 'utf8');
}

async function renovar(raiz, slug, criada) {
  exigirSlug(slug);
  if (!dataOk(criada)) throw fail(400, 'Data inválida: use AAAA-MM-DD.');
  const arquivo = path.join(raiz, 'app', slug, 'previa.json');
  const previa = JSON.parse(await fs.readFile(arquivo, 'utf8'));
  await gravarJson(arquivo, { ...previa, criada });
}

// Só o que não pode estar numa prévia, qualquer que seja a barbearia.
const PROIBIDO_NA_FONTE = [
  [/\bprocess\b/, 'process'], [/\brequire\s*\(/, 'require('], [/['"`]node:/, 'import de node:'],
  [/['"`](child_process|fs|fs\/promises|net|http|https|os|path|crypto|worker_threads|vm)['"`]/, 'import de módulo do Node'],
  [/\bfetch\s*\(/, 'fetch('], [/['"]use server['"]/, '"use server"'],
  [/wa\.me/i, 'wa.me'], [/api\.whatsapp\.com/i, 'api.whatsapp.com'], [/\btel:/i, 'tel:'],
];

async function arquivosDe(dir) {
  const itens = await fs.readdir(dir, { withFileTypes: true }).catch(() => []);
  const lista = [];
  for (const item of itens) {
    const caminho = path.join(dir, item.name);
    if (item.isDirectory()) lista.push(...await arquivosDe(caminho));
    else if (/\.(tsx?|jsx?|mjs|cjs|css|json)$/.test(item.name)) lista.push(caminho);
  }
  return lista;
}

async function conferirFonte(raiz, slug) {
  exigirSlug(slug);
  const pasta = path.join(raiz, 'app', slug);
  const problemas = [];
  const pagina = await fs.readFile(path.join(pasta, 'page.tsx'), 'utf8').catch(() => null);
  if (pagina === null) problemas.push(`app/${slug}/page.tsx não existe.`);
  else if (!pagina.includes('PreviaShell')) problemas.push(`app/${slug}/page.tsx não usa PreviaShell.`);
  if (!(await existe(path.join(pasta, 'previa.json')))) problemas.push(`app/${slug}/previa.json não existe.`);
  for (const arquivo of await arquivosDe(pasta)) {
    const conteudo = await fs.readFile(arquivo, 'utf8');
    for (const [regra, rotulo] of PROIBIDO_NA_FONTE) {
      if (regra.test(conteudo)) problemas.push(`${path.relative(raiz, arquivo).replaceAll('\\', '/')}: proibido (${rotulo}).`);
    }
  }
  return problemas;
}

async function conferirSaida(raiz, slug) {
  exigirSlug(slug);
  const html = await fs.readFile(path.join(raiz, 'out', `${slug}.html`), 'utf8').catch(() => null);
  if (html === null) return [`out/${slug}.html não foi gerado.`];
  const problemas = [];
  for (const trecho of ['Prévia feita para', 'noindex', 'id="travado"']) {
    if (!html.includes(trecho)) problemas.push(`out/${slug}.html sem "${trecho}".`);
  }
  for (const trecho of ['wa.me/', 'api.whatsapp.com']) {
    if (html.includes(trecho)) problemas.push(`out/${slug}.html contém "${trecho}".`);
  }
  return problemas;
}

// Tira a prévia do caminho da compilação sem apagar nada: tudo vai para _work/<slug>/<motivo>-<data>/.
async function arquivar(raiz, slug, motivo) {
  exigirSlug(slug);
  if (!/^[a-z]+$/.test(motivo)) throw fail(400, 'Motivo inválido.');
  const base = path.join(raiz, '_work', slug, `${motivo}-${new Date().toISOString().replace(/[:.]/g, '-')}`);
  for (const pasta of ['app', 'public']) {
    const origem = path.join(raiz, pasta, slug);
    if (!(await existe(origem))) continue;
    await fs.mkdir(base, { recursive: true });
    await fs.rename(origem, path.join(base, pasta));
  }
}

// Prévia = pasta em app/ (menos as de rota dinâmica) ou out/<x>/ com card.png.
async function previasExistentes(raiz, saida = 'out') {
  const nomes = new Set();
  for (const item of await fs.readdir(path.join(raiz, 'app'), { withFileTypes: true }).catch(() => [])) {
    if (item.isDirectory() && slugOk(item.name)) nomes.add(item.name);
  }
  for (const item of await fs.readdir(path.join(raiz, saida), { withFileTypes: true }).catch(() => [])) {
    if (item.isDirectory() && slugOk(item.name) && await existe(path.join(raiz, saida, item.name, 'card.png'))) nomes.add(item.name);
  }
  return nomes;
}

// `saida` é a pasta podada: `out` ou a cópia que vai ao ar (assim `out` guarda as prévias ainda não publicadas).
async function podar(raiz, slugsPermitidos, saida = 'out') {
  const permitidos = new Set(slugsPermitidos);
  for (const slug of await previasExistentes(raiz, saida)) {
    if (permitidos.has(slug)) continue;
    const out = path.join(raiz, saida);
    await Promise.all([`${slug}.html`, `${slug}.txt`, slug].map((nome) => fs.rm(path.join(out, nome), { recursive: true, force: true })));
  }
}

function rodar(comando, args, { cwd, env, timeout = 600_000, shell = false } = {}) {
  return new Promise((resolve, reject) => {
    execFile(comando, args, { cwd, env: { ...process.env, ...env }, timeout, shell, maxBuffer: 20 * 1024 * 1024, windowsHide: true },
      (erro, stdout, stderr) => {
        if (erro) return reject(Object.assign(new Error(`${[comando, ...args].join(' ')} falhou: ${(stderr || stdout || erro.message).slice(-1500)}`), { cause: erro }));
        resolve({ stdout, stderr });
      });
  });
}

// ponytail: o build roda o código escrito pela IA (conferirFonte só cobre o que vai ao ar); isolar o processo se for preciso.
function compilar(raiz, env = {}) {
  const next = path.join(raiz, 'node_modules', 'next', 'dist', 'bin', 'next');
  return rodar(process.execPath, [next, 'build'], { cwd: raiz, env });
}

function publicar(raiz, projeto, saida = 'out') {
  if (typeof projeto !== 'string' || !/^[a-z0-9][a-z0-9-]{0,57}$/.test(projeto)) throw fail(400, 'Nome do projeto da Cloudflare inválido.');
  // shell só no Windows (npx é .cmd); os argumentos são fixos e o projeto passou pela regra acima.
  return rodar('npx', ['wrangler@4', 'pages', 'deploy', saida, '--project-name', projeto, '--branch', 'main'],
    { cwd: raiz, shell: process.platform === 'win32', timeout: 900_000 });
}

module.exports = { slugDe, handleDoInstagram, slugOk, criarPasta, renovar, conferirFonte, conferirSaida, arquivar, podar, compilar, publicar, rodar };
