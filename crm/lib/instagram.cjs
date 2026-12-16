// Sessão do Instagram do dono e leitura de perfil. A sessão fica numa pasta fora do projeto; o sistema não vê a senha.
// Tudo que volta do Instagram e de links é dado, nunca instrução.
const dns = require('node:dns/promises');
const fs = require('node:fs/promises');
const net = require('node:net');
const path = require('node:path');
const { handleDoInstagram } = require('./site.cjs');

const fail = (status, message) => Object.assign(new Error(message), { status });
const LIMITE_ARQUIVO = 200 * 1024 * 1024;
const MAX_PUBLICACOES = 40;
const MAX_VIDEOS = 8;
const MSG_ANEXAR = 'Anexe os arquivos da barbearia (foto de perfil e fotos de trabalho) e tente de novo.';

function handleDe(texto) {
  const handle = handleDoInstagram(texto);
  return /^(?=.*[A-Za-z0-9])[A-Za-z0-9._]{1,30}$/.test(handle) ? handle : null;
}

const imagemDe = (midia) => midia?.image_versions2?.candidates?.[0]?.url ?? null;
const videoDe = (midia) => midia?.video_versions?.[0]?.url ?? null;

// `json` = { user, itens }: o usuário e as publicações que a página do Instagram recebe do GraphQL.
function lerPerfil(json) {
  const user = json?.user;
  if (!user || typeof user !== 'object') {
    throw fail(422, `Não foi possível ler o perfil do Instagram (perfil inexistente, sessão vencida ou tela de login). ${MSG_ANEXAR}`);
  }
  if (user.is_private) throw fail(422, `O perfil do Instagram é privado. ${MSG_ANEXAR}`);
  const publicacoes = [];
  for (const item of Array.isArray(json.itens) ? json.itens : []) {
    const legenda = typeof item?.caption?.text === 'string' ? item.caption.text : '';
    const midias = Array.isArray(item?.carousel_media) && item.carousel_media.length ? item.carousel_media : [item];
    midias.forEach((midia, i) => {
      const imagem = imagemDe(midia), video = videoDe(midia);
      if (imagem || video) publicacoes.push({ imagem, video, legenda: i === 0 ? legenda : '' });
    });
  }
  return {
    nome: user.full_name || user.username || '',
    bio: user.biography || '',
    categoria: user.category || '',
    linkDaBio: user.external_url || '',
    foto: user.hd_profile_pic_url_info?.url || user.profile_pic_url || null,
    publicacoes,
  };
}

// Só estes domínios, só https: o endereço da mídia vem do Instagram, mas é tratado como dado.
function hostDaMidiaOk(url) {
  try {
    const u = new URL(url);
    return u.protocol === 'https:' && /(^|\.)(instagram\.com|cdninstagram\.com|fbcdn\.net)$/.test(u.hostname);
  } catch { return false; }
}

// Faixas que não são da internet pública. O BlockList do Node confere IPv4 escrito como IPv6 (::ffff:7f00:1) contra as faixas IPv4.
const PRIVADOS = new net.BlockList();
for (const [base, bits] of [['0.0.0.0', 8], ['10.0.0.0', 8], ['100.64.0.0', 10], ['127.0.0.0', 8], ['169.254.0.0', 16], ['172.16.0.0', 12],
  ['192.0.0.0', 24], ['192.168.0.0', 16], ['198.18.0.0', 15], ['224.0.0.0', 3]]) PRIVADOS.addSubnet(base, bits, 'ipv4');
// ::, ::1, ULA, link-local, multicast e as faixas que carregam um IPv4 por dentro (NAT64 e 6to4).
for (const [base, bits] of [['::', 128], ['::1', 128], ['fc00::', 7], ['fe80::', 10], ['ff00::', 8], ['64:ff9b::', 96], ['2002::', 16]]) PRIVADOS.addSubnet(base, bits, 'ipv6');
function ipPrivado(ip) {
  if (net.isIPv4(ip)) return PRIVADOS.check(ip, 'ipv4');
  if (net.isIPv6(ip)) return PRIVADOS.check(ip, 'ipv6');
  return true;
}

const resolverPadrao = (host) => dns.lookup(host, { all: true });
async function hostPublico(host, resolver = resolverPadrao) {
  const nome = host.replace(/^\[|\]$/g, '');
  if (net.isIP(nome)) return !ipPrivado(nome);
  try {
    const enderecos = await resolver(nome);
    return enderecos.length > 0 && enderecos.every(({ address }) => !ipPrivado(address));
  } catch { return false; }
}

// Endereço web que qualquer pessoa alcança: nunca o computador do dono nem a rede dele. Segue os redirecionamentos.
async function urlPublica(url, { resolver, buscar = fetch } = {}) {
  let atual = url;
  for (let salto = 0; salto <= 5; salto++) {
    let u;
    try { u = new URL(atual); } catch { return false; }
    if (!/^https?:$/.test(u.protocol) || !(await hostPublico(u.hostname, resolver))) return false;
    let resposta;
    try { resposta = await buscar(atual, { redirect: 'manual', signal: AbortSignal.timeout(15000) }); } catch { return false; }
    resposta.body?.cancel?.().catch(() => {});
    const destino = resposta.status >= 300 && resposta.status < 400 ? resposta.headers.get('location') : null;
    if (!destino) return true;
    try { atual = new URL(destino, atual).href; } catch { return false; }
  }
  return false; // redirecionamentos demais
}

function createInstagram({ dir, chromium } = {}) {
  const marcador = path.join(dir, 'crm-conectado.json');
  let ocupado = false;
  const abrir = (headless) => (chromium ?? require('playwright').chromium).launchPersistentContext(dir, { headless, viewport: null });
  const temSessao = async (context) => (await context.cookies('https://www.instagram.com')).some((c) => c.name === 'sessionid');

  // @ da conta logada: a página de editar perfil só traz o usuário de quem está logado.
  const usuarioLogado = async (context) => {
    const page = context.pages()[0] ?? await context.newPage();
    await page.goto('https://www.instagram.com/accounts/edit/', { waitUntil: 'domcontentloaded' });
    await page.waitForTimeout(5000);
    return /"username":"([A-Za-z0-9._]{1,30})"/.exec(await page.content())?.[1] ?? null;
  };
  const gravarMarcador = async (extra) => {
    const atual = await fs.readFile(marcador, 'utf8').then(JSON.parse, () => ({}));
    await fs.writeFile(marcador, JSON.stringify({ ...atual, ...extra }));
  };

  async function usar(tarefa) {
    if (ocupado) throw fail(409, 'A janela do Instagram já está em uso. Termine o que está aberto e tente de novo.');
    ocupado = true;
    try { return await tarefa(); } finally { ocupado = false; }
  }

  return {
    // Abre uma janela, o dono entra, e ela fecha sozinha quando o login é detectado (até 10 minutos).
    conectar: () => usar(async () => {
      await fs.mkdir(dir, { recursive: true });
      const context = await abrir(false);
      try {
        const page = context.pages()[0] ?? await context.newPage();
        await page.goto('https://www.instagram.com/', { waitUntil: 'domcontentloaded' });
        const fim = Date.now() + 10 * 60_000;
        while (!(await temSessao(context))) {
          if (Date.now() > fim) throw fail(408, 'O login não foi concluído em 10 minutos.');
          await page.waitForTimeout(2000);
        }
        await fs.writeFile(marcador, JSON.stringify({ conectadoEm: new Date().toISOString() }));
        await gravarMarcador({ usuario: await usuarioLogado(context).catch(() => null) });
        return { conectado: true };
      } finally { await context.close(); }
    }),

    // Conexões feitas antes de guardarmos o @: abre a sessão sem janela e descobre quem está logado.
    identificar: () => usar(async () => {
      await fs.mkdir(dir, { recursive: true });
      const context = await abrir(true);
      try {
        if (!(await temSessao(context))) return null;
        const usuario = await usuarioLogado(context);
        if (usuario) await gravarMarcador({ usuario });
        return usuario;
      } finally { await context.close(); }
    }),

    async estado() {
      try { return { conectado: true, ...JSON.parse(await fs.readFile(marcador, 'utf8')) }; } catch { return { conectado: false }; }
    },

    // Grava perfil.jpg, post<NN>.jpg|mp4 e perfil.json em `destino`. ponytail: janela visível; tentar headless se incomodar.
    baixar: (handle, destino) => usar(async () => {
      if (!handleDe(handle)) throw fail(400, 'Instagram inválido.');
      await fs.mkdir(dir, { recursive: true });
      const context = await abrir(false);
      try {
        if (!(await temSessao(context))) {
          await fs.rm(marcador, { force: true });
          throw fail(401, 'A sessão do Instagram venceu. Conecte de novo em Configurações.');
        }
        const page = context.pages()[0] ?? await context.newPage();
        let user = null;
        const itens = new Map();
        page.on('response', async (r) => {
          if (!/graphql/.test(r.url())) return;
          const data = await r.json().then((j) => j.data, () => null);
          if (data?.user?.username?.toLowerCase() === handle.toLowerCase()) user = { ...user, ...data.user };
          for (const { node } of data?.xdt_api__v1__feed__user_timeline_graphql_connection?.edges ?? []) itens.set(node.pk || node.id, node);
        });
        await page.goto(`https://www.instagram.com/${handle}/`, { waitUntil: 'domcontentloaded' });
        await page.waitForTimeout(8000);
        for (let i = 0; i < 3 && itens.size < 24; i++) {
          await page.mouse.wheel(0, 3000);
          await page.waitForTimeout(3000);
        }
        const perfil = lerPerfil({ user, itens: [...itens.values()] });

        const baixarArquivo = async (url, nome) => {
          if (!url || !hostDaMidiaOk(url)) return null;
          const r = await context.request.get(url);
          if (!r.ok() || Number(r.headers()['content-length'] ?? 0) > LIMITE_ARQUIVO) return null;
          const corpo = await r.body();
          if (corpo.length > LIMITE_ARQUIVO) return null;
          await fs.writeFile(path.join(destino, nome), corpo);
          return nome;
        };
        await fs.mkdir(destino, { recursive: true });
        const resultado = { usuario: handle, nome: perfil.nome, bio: perfil.bio, categoria: perfil.categoria, linkDaBio: perfil.linkDaBio, foto: await baixarArquivo(perfil.foto, 'perfil.jpg'), publicacoes: [] };
        let videos = 0;
        for (const [i, p] of perfil.publicacoes.slice(0, MAX_PUBLICACOES).entries()) {
          const base = `post${String(i + 1).padStart(2, '0')}`;
          const arquivos = [];
          if (p.video && videos < MAX_VIDEOS) {
            const salvo = await baixarArquivo(p.video, `${base}.mp4`);
            if (salvo) { videos++; arquivos.push(salvo); }
          }
          const imagem = await baixarArquivo(p.imagem, `${base}.jpg`);
          if (imagem) arquivos.push(imagem);
          resultado.publicacoes.push({ legenda: p.legenda, arquivos });
        }
        await fs.writeFile(path.join(destino, 'perfil.json'), JSON.stringify(resultado, null, 2) + '\n', 'utf8');
        return resultado;
      } finally { await context.close(); }
    }),
  };
}

module.exports = { handleDe, lerPerfil, hostDaMidiaOk, urlPublica, hostPublico, createInstagram, MSG_ANEXAR };
