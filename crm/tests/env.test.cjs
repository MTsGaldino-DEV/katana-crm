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
