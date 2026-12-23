// Carrega o .env (crm/ e raiz do repo) e monta o cliente do Supabase.
// Precedência: o que já está no ambiente vence os arquivos, e o .env da raiz vence o crm/.env
// (o primeiro arquivo que trouxer a variável vale). Use um arquivo só: o recomendado é o crm/.env,
// que o Next não lê. O .env da raiz também funciona (as chaves são esvaziadas neste processo).
// As variáveis do Supabase (a chave secreta abre os dados de todos os leads) ficam em process.env
// VAZIAS, nunca com o valor: todo processo filho (o claude da criação, o next build, shot.cjs,
// hero_video.py) herdaria a chave. Elas voltam só no objeto de carregarEnv, que vai a
// credenciais/criarSupabase. Esvaziar em vez de apagar importa: o next build roda na raiz e carrega
// o .env de lá sozinho (@next/env), mas só preenche variável que NÃO existe no ambiente; apagada,
// a chave voltaria para o build e o código de página escrito pela IA poderia publicá-la no HTML.
const fs = require('node:fs');
const path = require('node:path');
const { parseEnv } = require('node:util');

const fail = (status, message) => Object.assign(new Error(message), { status });

const PASTAS_PADRAO = [path.join(__dirname, '..', '..'), path.join(__dirname, '..')];
const URLS = ['NEXT_PUBLIC_SUPABASE_URL', 'SUPABASE_URL'];
const CHAVES = ['SUPABASE_SECRET_KEY', 'SUPABASE_SERVICE_ROLE_KEY'];
const DO_SUPABASE = /^(NEXT_PUBLIC_)?SUPABASE_/;

// Devolve o ambiente mais os arquivos. O resto (PORT, CLAUDE_BIN, LEAD_SCRAPER_DIR...) entra em
// process.env como antes; o que é do Supabase fica vazio em process.env, mesmo que tenha vindo do ambiente.
function carregarEnv(pastas = PASTAS_PADRAO) {
  const env = {};
  for (const pasta of pastas) {
    const arquivo = path.join(pasta, '.env');
    if (!fs.existsSync(arquivo)) continue;
    for (const [nome, valor] of Object.entries(parseEnv(fs.readFileSync(arquivo, 'utf8')))) env[nome] ??= valor;
  }
  // Vazio no ambiente = esvaziado por uma chamada anterior: não vale como valor e não esconde o arquivo.
  for (const [nome, valor] of Object.entries(process.env)) if (valor !== '' || !DO_SUPABASE.test(nome)) env[nome] = valor;
  for (const [nome, valor] of Object.entries(env)) {
    if (DO_SUPABASE.test(nome)) process.env[nome] = '';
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
