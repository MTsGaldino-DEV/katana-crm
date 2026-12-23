const assert = require('node:assert/strict');
const fs = require('node:fs/promises');
const os = require('node:os');
const path = require('node:path');
const test = require('node:test');
const { carregarEnv, credenciais } = require('../lib/env.cjs');

test('credenciais lê os nomes do painel novo', () => {
  const env = { NEXT_PUBLIC_SUPABASE_URL: 'https://x.supabase.co', SUPABASE_SECRET_KEY: 'k' };
  assert.deepEqual(credenciais(env), { url: 'https://x.supabase.co', chave: 'k' });
});

test('credenciais aceita os nomes alternativos', () => {
  const env = { SUPABASE_URL: 'https://y.supabase.co', SUPABASE_SERVICE_ROLE_KEY: 'k2' };
  assert.deepEqual(credenciais(env), { url: 'https://y.supabase.co', chave: 'k2' });
});

test('credenciais sem chave diz quais variáveis faltam, sem valores', () => {
  assert.throws(
    () => credenciais({ NEXT_PUBLIC_SUPABASE_URL: 'https://segredo.example' }),
    (erro) => erro.status === 500 && /SUPABASE_SECRET_KEY/.test(erro.message) && !erro.message.includes('segredo'),
  );
});

test('carregarEnv lê o .env da pasta e não sobrescreve o que já existe', async (t) => {
  const dir = await fs.mkdtemp(path.join(os.tmpdir(), 'crm-env-'));
  t.after(async () => {
    delete process.env.ENV_TESTE_A;
    delete process.env.ENV_TESTE_B;
    await fs.rm(dir, { recursive: true, force: true });
  });
  await fs.writeFile(path.join(dir, '.env'), 'ENV_TESTE_A=1\nENV_TESTE_B=2\n');
  process.env.ENV_TESTE_B = 'ja';
  carregarEnv([dir, path.join(dir, 'inexistente')]);
  assert.equal(process.env.ENV_TESTE_A, '1');
  assert.equal(process.env.ENV_TESTE_B, 'ja');
});

// O segredo do Supabase não pode ficar em process.env: todo processo filho (claude, next build,
// shot.cjs, hero_video.py) herdaria a chave. Ele volta só no objeto devolvido.
const SEGREDO = 'segredo-de-teste-nao-real';
const NOMES_SUPABASE = ['NEXT_PUBLIC_SUPABASE_URL', 'SUPABASE_URL', 'SUPABASE_SECRET_KEY', 'SUPABASE_SERVICE_ROLE_KEY'];

async function pastasComEnv(t, raiz, crm) {
  const dir = await fs.mkdtemp(path.join(os.tmpdir(), 'crm-env-'));
  const salvas = Object.fromEntries(NOMES_SUPABASE.map((nome) => [nome, process.env[nome]]));
  t.after(async () => {
    for (const [nome, valor] of Object.entries(salvas)) {
      if (valor === undefined) delete process.env[nome]; else process.env[nome] = valor;
    }
    for (const nome of ['ENV_TESTE_C', 'ENV_TESTE_D']) delete process.env[nome];
    await fs.rm(dir, { recursive: true, force: true });
  });
  for (const nome of NOMES_SUPABASE) delete process.env[nome];
  await fs.mkdir(path.join(dir, 'crm'));
  if (raiz !== undefined) await fs.writeFile(path.join(dir, '.env'), raiz);
  if (crm !== undefined) await fs.writeFile(path.join(dir, 'crm', '.env'), crm);
  return [dir, path.join(dir, 'crm')];
}

test('carregarEnv devolve o Supabase sem gravá-lo em process.env', async (t) => {
  const pastas = await pastasComEnv(t, `NEXT_PUBLIC_SUPABASE_URL=https://x.supabase.co\nSUPABASE_SECRET_KEY=${SEGREDO}\nENV_TESTE_C=sim\n`);
  const env = carregarEnv(pastas);
  assert.deepEqual(credenciais(env), { url: 'https://x.supabase.co', chave: SEGREDO });
  assert.equal(process.env.SUPABASE_SECRET_KEY, undefined);
  assert.equal(process.env.NEXT_PUBLIC_SUPABASE_URL, undefined);
  assert.equal(process.env.ENV_TESTE_C, 'sim'); // o resto (PORT, CLAUDE_BIN, LEAD_SCRAPER_DIR) segue no ambiente
  assert.equal(env.ENV_TESTE_C, 'sim');
});

test('carregarEnv: a raiz vence crm/.env e o ambiente vence os dois', async (t) => {
  const pastas = await pastasComEnv(t, 'SUPABASE_SECRET_KEY=da-raiz\nENV_TESTE_D=raiz\n', 'SUPABASE_SECRET_KEY=do-crm\nSUPABASE_URL=https://crm.supabase.co\nENV_TESTE_D=crm\n');
  const env = carregarEnv(pastas);
  assert.equal(env.SUPABASE_SECRET_KEY, 'da-raiz');
  assert.equal(env.SUPABASE_URL, 'https://crm.supabase.co');
  assert.equal(process.env.ENV_TESTE_D, 'raiz');
  process.env.SUPABASE_SERVICE_ROLE_KEY = 'do-ambiente';
  const deNovo = carregarEnv(pastas);
  assert.equal(deNovo.SUPABASE_SERVICE_ROLE_KEY, 'do-ambiente');
  assert.equal(process.env.SUPABASE_SERVICE_ROLE_KEY, undefined, 'segredo que já estava no ambiente também sai dele');
});

test('o segredo não chega ao ambiente dos processos filhos', async (t) => {
  const pastas = await pastasComEnv(t, `NEXT_PUBLIC_SUPABASE_URL=https://x.supabase.co\nSUPABASE_SECRET_KEY=${SEGREDO}\n`);
  process.env.SUPABASE_SERVICE_ROLE_KEY = SEGREDO; // até o que veio do ambiente
  carregarEnv(pastas);
  const mostrar = 'process.stdout.write(JSON.stringify(Object.keys(process.env).filter((n) => /SUPABASE/i.test(n))))';
  const { stdout } = await require('../lib/site.cjs').rodar(process.execPath, ['-e', mostrar], { cwd: pastas[0] });
  assert.deepEqual(JSON.parse(stdout), []);
  const { executarClaude } = require('../lib/creator.cjs');
  const anterior = process.env.CLAUDE_BIN;
  process.env.CLAUDE_BIN = process.execPath; // o CLAUDE_BIN do ambiente continua valendo
  t.after(() => { if (anterior === undefined) delete process.env.CLAUDE_BIN; else process.env.CLAUDE_BIN = anterior; });
  const final = await executarClaude(['-e', `console.log(JSON.stringify({ type: 'result', chaves: Object.keys(process.env).filter((n) => /SUPABASE/i.test(n)), segredo: Object.values(process.env).includes(${JSON.stringify(SEGREDO)}) }))`], pastas[0]);
  assert.deepEqual(final.chaves, []);
  assert.equal(final.segredo, false);
});
