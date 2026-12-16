// Uma vez só: abre o Chrome para entrar na conta Google. Fecha sozinho quando o login é detectado (até 10 minutos).
const fs = require('node:fs/promises');
const { chromium } = require('playwright');
const { perfilGoogleDir, abrirPerfilGoogle } = require('../lib/google.cjs');

(async () => {
  const dir = perfilGoogleDir();
  await fs.mkdir(dir, { recursive: true });
  const context = await abrirPerfilGoogle(chromium, dir, { viewport: null });
  try {
    const page = context.pages()[0] ?? await context.newPage();
    await page.goto('https://accounts.google.com/', { waitUntil: 'domcontentloaded' });
    const fim = Date.now() + 10 * 60_000;
    const logado = async () => (await context.cookies('https://www.google.com')).some((c) => c.name === 'SAPISID' || c.name === '__Secure-1PSID');
    while (!(await logado())) {
      if (Date.now() > fim) throw new Error('O login não foi concluído em 10 minutos.');
      await page.waitForTimeout(2000);
    }
    await page.waitForTimeout(3000); // deixa o Chrome gravar a sessão
    console.log('Conta Google conectada.');
  } finally { await context.close().catch(() => {}); }
})().catch((e) => { console.error(e.message); process.exitCode = 1; });
