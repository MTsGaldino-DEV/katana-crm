// Carrega o .env (raiz do repo e crm/) e monta o cliente do Supabase.
const fs = require('node:fs');
const path = require('node:path');

const fail = (status, message) => Object.assign(new Error(message), { status });

const PASTAS_PADRAO = [path.join(__dirname, '..', '..'), path.join(__dirname, '..')];
const URLS = ['NEXT_PUBLIC_SUPABASE_URL', 'SUPABASE_URL'];
const CHAVES = ['SUPABASE_SECRET_KEY', 'SUPABASE_SERVICE_ROLE_KEY'];

// Valor já presente no ambiente vence o do arquivo (loadEnvFile não sobrescreve).
function carregarEnv(pastas = PASTAS_PADRAO) {
  for (const pasta of pastas) {
    const arquivo = path.join(pasta, '.env');
    if (fs.existsSync(arquivo)) process.loadEnvFile(arquivo);
  }
  return process.env;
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
