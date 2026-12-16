// Conferência de um lead: o site responde? tem Instagram? o telefone serve para WhatsApp?
// Tudo que vem da internet é lido com limite de saltos, tempo e tamanho, e só de endereço público.
const { hostPublico } = require('./instagram.cjs');
const { tipoDeTelefone, linkDoWhatsapp } = require('./phone.cjs');

const MAX_SALTOS = 5, TEMPO_MS = 15000, MAX_BYTES = 512 * 1024;
const REDES = ['instagram.com', 'facebook.com', 'fb.com', 'linktr.ee', 'beacons.ai', 'bio.site', 'tiktok.com', 'wa.me', 'api.whatsapp.com'];
const NAO_PERFIL = new Set(['p', 'reel', 'reels', 'tv', 'stories', 'explore', 'accounts', 'share', 'direct']);

function ehRedeSocial(url) {
  try {
    const host = new URL(url).hostname.toLowerCase();
    return REDES.some((rede) => host === rede || host.endsWith(`.${rede}`));
  } catch { return false; }
}

async function lerCorpo(resposta) {
  const leitor = resposta.body?.getReader();
  if (!leitor) return '';
  const pedacos = [];
  let bytes = 0;
  while (bytes < MAX_BYTES) {
    const { done, value } = await leitor.read();
    if (done) break;
    pedacos.push(value);
    bytes += value.length;
  }
  leitor.cancel().catch(() => {});
  return Buffer.concat(pedacos).subarray(0, MAX_BYTES).toString('utf8');
}

async function lerPagina(url, { buscar, resolver }) {
  let atual = url;
  for (let salto = 0; salto <= MAX_SALTOS; salto++) {
    let u;
    try { u = new URL(atual); } catch { return { estado: 'nao_respondeu' }; }
    if (!/^https?:$/.test(u.protocol) || !(await hostPublico(u.hostname, resolver))) return { estado: 'bloqueado' };
    let resposta;
    try { resposta = await buscar(atual, { redirect: 'manual', signal: AbortSignal.timeout(TEMPO_MS) }); } catch { return { estado: 'nao_respondeu' }; }
    const destino = resposta.status >= 300 && resposta.status < 400 ? resposta.headers.get('location') : null;
    if (destino) {
      resposta.body?.cancel?.().catch(() => {});
      try { atual = new URL(destino, atual).href; } catch { return { estado: 'nao_respondeu' }; }
      continue;
    }
    const tipo = resposta.headers.get('content-type');
    if (resposta.status >= 400 || (tipo && !/^text\/html/i.test(tipo))) {
      resposta.body?.cancel?.().catch(() => {});
      return { estado: 'nao_respondeu' };
    }
    try { return { estado: 'respondeu', html: await lerCorpo(resposta) }; } catch { return { estado: 'nao_respondeu' }; }
  }
  return { estado: 'nao_respondeu' }; // redirecionamentos demais
}

// Perfil do Instagram a partir de um link (null para post, reel e páginas do sistema).
function perfilDoInstagram(href) {
  const usuario = /instagram\.com\/([A-Za-z0-9._]+)/i.exec(href)?.[1];
  return usuario && usuario.length <= 30 && !NAO_PERFIL.has(usuario.toLowerCase()) ? `https://www.instagram.com/${usuario}/` : null;
}

// "Resultados da web" da ficha do Maps (texto do iframe): cada resultado começa em "https://www.instagram.com › usuario",
// que o Google corta com "..." quando é longo. Só vale perfil: o resultado precisa citar "@usuario" (o texto inteiro, se cortado),
// o que descarta posts (o código do post vem no lugar do usuário) e reels.
function instagramNosResultadosDoMaps(texto) {
  const achados = [...texto.matchAll(/instagram\.com\s*›\s*([A-Za-z0-9._]+)(…)?/gi)];
  for (const [i, achado] of achados.entries()) {
    const inicio = achado[1].replace(/\.+$/, '');
    const cortado = inicio !== achado[1] || Boolean(achado[2]);
    const bloco = texto.slice(achado.index, achados[i + 1]?.index);
    const citado = new RegExp('@(' + inicio.replace(/\./g, '\\.') + (cortado ? '[A-Za-z0-9._]*' : '') + ')(?![A-Za-z0-9_])', 'i').exec(bloco)?.[1];
    const perfil = citado && perfilDoInstagram(`instagram.com/${citado.replace(/\.+$/, '')}`);
    if (perfil) return perfil;
  }
  return null;
}

// Primeiro link de perfil do Instagram no HTML: usuário de 1 a 30 caracteres que não seja página do sistema.
function instagramNoHtml(html) {
  for (const [, usuario] of html.matchAll(/["'][^"'\s]*instagram\.com\/([A-Za-z0-9._]+)/gi)) {
    if (usuario.length <= 30 && !NAO_PERFIL.has(usuario.toLowerCase())) return `https://www.instagram.com/${usuario}/`;
  }
  return null;
}

async function conferirLead(lead, { buscar = fetch, resolver, agora = () => new Date() } = {}) {
  let site = { estado: 'sem_site', url: null }, achado = null;
  if (lead.site) {
    if (ehRedeSocial(lead.site)) site = { estado: 'so_rede_social', url: lead.site };
    else {
      const { estado, html } = await lerPagina(lead.site, { buscar, resolver });
      site = { estado, url: lead.site };
      if (html) achado = instagramNoHtml(html);
    }
  }
  const instagram = lead.instagram ? { estado: 'informado', url: lead.instagram }
    : achado ? { estado: 'achado_no_site', url: achado } : { estado: 'nao_achado', url: null };
  return {
    conferidoEm: agora().toISOString(), site, instagram,
    whatsapp: { tipo: tipoDeTelefone(lead.telefone), link: linkDoWhatsapp(lead.telefone) },
  };
}

module.exports = { conferirLead, perfilDoInstagram, instagramNosResultadosDoMaps };
