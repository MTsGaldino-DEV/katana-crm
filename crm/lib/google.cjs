// Perfil do Chrome com a conta Google do dono: logado, o Maps mostra a ficha completa (com "Resultados da web").
// Fica fora do repositório e da pasta data, como a sessão do Instagram.
const fs = require('node:fs/promises');
const os = require('node:os');
const path = require('node:path');

const perfilGoogleDir = () => path.join(process.env.LOCALAPPDATA ?? os.homedir(), 'prospec-crm', 'google');

// O Chrome de verdade, sem a marca de automação: o Google recusa o login no Chromium do Playwright.
const abrirPerfilGoogle = (chromium, dir, opcoes = {}) => chromium.launchPersistentContext(dir, {
  channel: 'chrome', headless: false, locale: 'pt-BR', viewport: { width: 1280, height: 900 },
  ignoreDefaultArgs: ['--enable-automation'], args: ['--disable-blink-features=AutomationControlled', '--disable-backgrounding-occluded-windows', '--disable-renderer-backgrounding', '--disable-features=CalculateNativeWinOcclusion'], ...opcoes,
});

const fail = (status, message) => Object.assign(new Error(message), { status });
const lerJson = async (arquivo) => { try { return JSON.parse(await fs.readFile(arquivo, 'utf8')); } catch { return null; } };

// Contas do perfil: as que o Chrome gravou em Preferences + as achadas na última leitura da web (crm-contas.json).
async function contasGoogle(dir = perfilGoogleDir()) {
  const prefs = await lerJson(path.join(dir, 'Default', 'Preferences'));
  const lido = await lerJson(path.join(dir, 'crm-contas.json'));
  const porEmail = new Map();
  for (const c of [...(lido?.contas ?? []), ...(prefs?.account_info ?? []).map((a) => ({ email: a.email, nome: a.full_name }))]) {
    if (c.email && !porEmail.has(c.email)) porEmail.set(c.email, { email: c.email, nome: c.nome || null });
  }
  return { contas: [...porEmail.values()], atualizadoEm: lido?.atualizadoEm ?? null };
}

// Pergunta ao Google quem está logado neste perfil (todas as contas da sessão). Precisa do perfil livre: sem janela do Chrome aberta nele.
// ponytail: o telefone não vem daqui; só a página "Informações pessoais" mostra, e ela pede a senha de novo.
async function atualizarContasGoogle(chromium, dir = perfilGoogleDir()) {
  await fs.mkdir(dir, { recursive: true });
  let context;
  try { context = await abrirPerfilGoogle(chromium, dir, { headless: true }); } catch {
    throw fail(409, 'O perfil do Google está em uso. Feche a janela do Chrome aberta pelo CRM e tente de novo.');
  }
  try {
    const r = await context.request.post('https://accounts.google.com/ListAccounts?gpsia=1&source=ChromiumBrowser&json=standard', { headers: { Origin: 'https://www.google.com' }, data: '' });
    const texto = await r.text();
    const contas = [...texto.matchAll(/\["gaia\.l\.a",\d+,"([^"]*)","([^"\s]+@[^"\s]+)"/g)]
      .map(([, nome, email]) => ({ email: email.replace(/\\u0040/g, '@'), nome: nome || null }));
    await fs.writeFile(path.join(dir, 'crm-contas.json'), JSON.stringify({ contas, atualizadoEm: new Date().toISOString() }));
  } finally { await context.close().catch(() => {}); }
  return contasGoogle(dir);
}

module.exports = { perfilGoogleDir, abrirPerfilGoogle, contasGoogle, atualizarContasGoogle };
