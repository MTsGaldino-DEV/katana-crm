const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const { STATUSES } = require('../lib/status.cjs');

const SQL_PATH = path.join(__dirname, '..', '..', 'supabase', 'migrations', '0001_crm.sql');
const sql = () => fs.readFileSync(SQL_PATH, 'utf8');

test('o CHECK de status tem exatamente as etapas de status.cjs', () => {
  const m = sql().match(/check\s*\(\s*status\s+in\s*\(([^)]*)\)\s*\)/i);
  assert.ok(m, 'CHECK (status in (...)) não encontrado');
  const ids = [...m[1].matchAll(/'([^']+)'/g)].map((x) => x[1]);
  assert.deepEqual([...ids].sort(), STATUSES.map((s) => s.id).sort());
});

test('as três tabelas têm RLS ligada e nenhuma política', () => {
  const texto = sql();
  assert.equal((texto.match(/enable row level security/gi) || []).length, 3);
  assert.equal((texto.match(/create policy/gi) || []).length, 0);
});
