// Carrega o .env (raiz do repo e crm/) e monta o cliente do Supabase.
// Precedência: o que já está no ambiente vence os arquivos, e o .env da raiz vence o crm/.env
// (o primeiro arquivo que trouxer a variável vale). Use um arquivo só, de preferência o da raiz.
// As variáveis do Supabase (a chave secreta abre os dados de todos os leads) NÃO ficam em
// process.env: todo processo filho (o claude da criação, o next build, shot.cjs, hero_video.py)
// herdaria a chave. Elas voltam só no objeto de carregarEnv, que vai a credenciais/criarSupabase.
const fs = require('node:fs');
const path = require('node:path');
const { parseEnv } = require('node:util');

const fail = (status, message) => Object.assign(new Error(message), { status });

const PASTAS_PADRAO = [path.join(__dirname, '..', '..'), path.join(__dirname, '..')];
const URLS = ['NEXT_PUBLIC_SUPABASE_URL', 'SUPABASE_URL'];
const CHAVES = ['SUPABASE_SECRET_KEY', 'SUPABASE_SERVICE_ROLE_KEY'];
const DO_SUPABASE = /^(NEXT_PUBLIC_)?SUPABASE_/;

// Devolve o ambiente mais os arquivos. O resto (PORT, CLAUDE_BIN, LEAD_SCRAPER_DIR...) entra em
// process.env como antes; o que é do Supabase sai de process.env, mesmo que tenha vindo do ambiente.
function carregarEnv(pastas = PASTAS_PADRAO) {
  const env = {};
  for (const pasta of pastas) {
    const arquivo = path.join(pasta, '.env');
    if (!fs.existsSync(arquivo)) continue;
    for (const [nome, valor] of Object.entries(parseEnv(fs.readFileSync(arquivo, 'utf8')))) env[nome] ??= valor;
  }
  Object.assign(env, process.env);
  for (const [nome, valor] of Object.entries(env)) {
    if (DO_SUPABASE.test(nome)) delete process.env[nome];
    else process.env[nome] ??= valor;
  }
  return env;
}

function credenciais(env = process.env) {
  const url = URLS.map((nome) => env[nome]).find(Boolean);
  const chave = CHAVES.map((nome) => env[nome]).find(Boolean);
  const faltam = [];
  if (!url) faltam.push(URLS[0]);
  if (!chave) faltam.push(CHAVES[0]);
  if (faltam.length) throw fail(500, `Faltam no .env: ${faltam.join(', ')}.`);
  return { url, chave };
}

function criarSupabase(env = process.env) {
  const { createClient } = require('@supabase/supabase-js');
  const { url, chave } = credenciais(env);
  return createClient(url, chave, { auth: { persistSession: false } });
}

module.exports = { carregarEnv, credenciais, criarSupabase };
