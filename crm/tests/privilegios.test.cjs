const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const test = require('node:test');

const migracoes = path.join(__dirname, '..', '..', 'supabase', 'migrations');
const sql = (arquivo) => fs.readFileSync(path.join(migracoes, arquivo), 'utf8').replace(/\r/g, '').replace(/--.*$/gm, '');

test('a migration 0002 dá ao service_role leitura e escrita nas três tabelas', () => {
  const texto = sql('0002_privilegios.sql');
  const grant = texto.match(/grant\s+([\w\s,]+?)\s+on\s+table\s+([\w.\s,]+?)\s+to\s+(\w+)\s*;/i);
  assert.ok(grant, 'esperava um grant ... on table ... to ...');
  assert.deepEqual(grant[1].split(',').map((p) => p.trim()).sort(), ['delete', 'insert', 'select', 'update']);
  assert.deepEqual(grant[2].split(',').map((t) => t.trim()).sort(), ['public.crm_capturas', 'public.crm_config', 'public.crm_leads']);
  assert.equal(grant[3], 'service_role');
});

test('nenhuma migration libera as tabelas para anon, authenticated ou public', () => {
  for (const arquivo of fs.readdirSync(migracoes).filter((nome) => nome.endsWith('.sql'))) {
    assert.doesNotMatch(sql(arquivo), /\bto\s+(anon|authenticated|public)\b/i, `${arquivo} libera acesso à chave publicável`);
  }
});
