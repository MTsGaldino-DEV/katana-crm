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
// shot.cjs, hero_video.py) herdaria a chave. Ele volta só no objeto devolvido. As variáveis ficam
// DEFINIDAS e vazias (não apagadas): o loader de .env do Next só preenche as que não existem.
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
  assert.equal(process.env.SUPABASE_SECRET_KEY, '');
  assert.equal(process.env.NEXT_PUBLIC_SUPABASE_URL, '');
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
  assert.equal(process.env.SUPABASE_SERVICE_ROLE_KEY, '', 'segredo que já estava no ambiente também é esvaziado');
});

test('o segredo não chega ao ambiente dos processos filhos', async (t) => {
  const pastas = await pastasComEnv(t, `NEXT_PUBLIC_SUPABASE_URL=https://x.supabase.co\nSUPABASE_SECRET_KEY=${SEGREDO}\n`);
  process.env.SUPABASE_SERVICE_ROLE_KEY = SEGREDO; // até o que veio do ambiente
  carregarEnv(pastas);
  const mostrar = 'process.stdout.write(JSON.stringify(Object.entries(process.env).filter(([n]) => /SUPABASE/i.test(n))))';
  const { stdout } = await require('../lib/site.cjs').rodar(process.execPath, ['-e', mostrar], { cwd: pastas[0] });
  const vistas = JSON.parse(stdout);
  assert.ok(vistas.length > 0, 'o filho vê as variáveis definidas (e vazias), que é o que barra o loader do Next');
  assert.ok(vistas.every(([, valor]) => valor === ''), 'todas vazias no filho');
  const { executarClaude } = require('../lib/creator.cjs');
  const anterior = process.env.CLAUDE_BIN;
  process.env.CLAUDE_BIN = process.execPath; // o CLAUDE_BIN do ambiente continua valendo
  t.after(() => { if (anterior === undefined) delete process.env.CLAUDE_BIN; else process.env.CLAUDE_BIN = anterior; });
  const final = await executarClaude(['-e', `console.log(JSON.stringify({ type: 'result', chaves: Object.entries(process.env).filter(([n, v]) => /SUPABASE/i.test(n) && v !== '').map(([n]) => n), segredo: Object.values(process.env).includes(${JSON.stringify(SEGREDO)}) }))`], pastas[0]);
  assert.deepEqual(final.chaves, []);
  assert.equal(final.segredo, false);
});

// A prova real: o `next build` roda com cwd na raiz do repo e carrega o .env de lá sozinho (@next/env).
// O loader só preenche variável que NÃO existe no ambiente; por isso carregarEnv esvazia (não apaga).
// Cada chamada roda num processo novo, como o build de verdade (o @next/env guarda estado no módulo).
test('o loader de .env do Next não recoloca o segredo depois de carregarEnv', async (t) => {
  const raizRepo = path.join(__dirname, '..', '..');
  const nextEnv = require.resolve('@next/env', { paths: [raizRepo] });
  const pastas = await pastasComEnv(t, 'NEXT_PUBLIC_SUPABASE_URL=https://x.supabase.co\nSUPABASE_SECRET_KEY=segredo-x\n');
  const { execFileSync } = require('node:child_process');
  const script = 'const { loadEnvConfig } = require(process.argv[1]); loadEnvConfig(process.argv[2], false, { info() {}, error() {} }, true); process.stdout.write(JSON.stringify([process.env.SUPABASE_SECRET_KEY ?? null, process.env.NEXT_PUBLIC_SUPABASE_URL ?? null]))';
  const carregarNoNext = (env) => JSON.parse(execFileSync(process.execPath, ['-e', script, nextEnv, pastas[0]], { env, encoding: 'utf8' }));

  // controle: se a chave tivesse sido APAGADA do ambiente, o Next a recolocaria a partir do .env
  const semAsChaves = { ...process.env };
  for (const nome of NOMES_SUPABASE) delete semAsChaves[nome];
  assert.deepEqual(carregarNoNext(semAsChaves), ['segredo-x', 'https://x.supabase.co'], 'o teste discrimina: sem a variável definida o Next lê o segredo');

  // o que carregarEnv deixa: variáveis definidas e vazias
  const env = carregarEnv(pastas);
  assert.equal(env.SUPABASE_SECRET_KEY, 'segredo-x');
  const [chave, url] = carregarNoNext({ ...process.env });
  assert.notEqual(chave, 'segredo-x');
  assert.notEqual(url, 'https://x.supabase.co');
  assert.ok(!chave && !url, 'vazias (ou removidas pelo próprio Next), nunca o valor do arquivo');
});

test('carregarEnv chamado duas vezes não perde o segredo (o vazio do ambiente não vence o arquivo)', async (t) => {
  const pastas = await pastasComEnv(t, 'NEXT_PUBLIC_SUPABASE_URL=https://x.supabase.co\nSUPABASE_SECRET_KEY=segredo-x\n');
  carregarEnv(pastas);
  const deNovo = carregarEnv(pastas);
  assert.deepEqual(credenciais(deNovo), { url: 'https://x.supabase.co', chave: 'segredo-x' });
  assert.equal(process.env.SUPABASE_SECRET_KEY, '');
});
