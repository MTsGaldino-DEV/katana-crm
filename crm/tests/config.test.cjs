const assert = require('node:assert/strict');
const test = require('node:test');
const { createConfig, MENSAGENS_PADRAO } = require('../lib/config.cjs');
const { criarBanco } = require('../lib/banco.cjs');
const { supabaseFalso } = require('./fixtures/supabase-falso.cjs');

function novaConfig() {
  const supabase = supabaseFalso();
  return { supabase, config: createConfig(criarBanco(supabase)) };
}

test('read sem dados devolve os padrões', async () => {
  const { supabase, config } = novaConfig();
  const lida = await config.read();
  assert.equal(lida.entradaCents, 19700);
  assert.equal(lida.mensalidadeCents, 2990);
  assert.equal(lida.instagram, '');
  assert.deepEqual(lida.mensagens, MENSAGENS_PADRAO);
  lida.mensagens.abertura = 'mexido';
  assert.equal((await config.read()).mensagens.abertura, MENSAGENS_PADRAO.abertura);
  assert.equal(supabase.tabelas.crm_config.length, 0); // ler não grava
});

test('write mescla mensagens e grava uma linha só', async () => {
  const { supabase, config } = novaConfig();
  await config.write({ mensagens: { abertura: 'Fala, {nome}!' } });
  const gravada = await config.write({ entradaCents: 25000, mensagens: { preco: 'R$ {entrada}' } });
  assert.equal(gravada.entradaCents, 25000);
  assert.equal(gravada.mensagens.abertura, 'Fala, {nome}!');
  assert.equal(gravada.mensagens.preco, 'R$ {entrada}');
  assert.equal(gravada.mensagens.follow2, MENSAGENS_PADRAO.follow2);
  assert.deepEqual(await config.read(), gravada);
  assert.equal(supabase.tabelas.crm_config.length, 1);
  assert.equal(supabase.tabelas.crm_config[0].id, 1);
});

test('write rejeita preço negativo com 400', async () => {
  const { supabase, config } = novaConfig();
  await assert.rejects(config.write({ entradaCents: -100 }), { status: 400, message: /preços/ });
  await assert.rejects(config.write({ outro: 1 }), { status: 400 });
  assert.equal(supabase.tabelas.crm_config.length, 0);
});

test('duas gravações simultâneas não se perdem', async () => {
  const { config } = novaConfig();
  await Promise.all([config.write({ instagram: '@a' }), config.write({ whatsapp: '33' })]);
  const lida = await config.read();
  assert.equal(lida.instagram, '@a');
  assert.equal(lida.whatsapp, '33');
});

test('configuração inválida no banco é preservada', async () => {
  const { supabase, config } = novaConfig();
  supabase.tabelas.crm_config.push({ id: 1, dados: ['quebrado'], atualizado_em: '2026-12-22T10:00:00.000Z' });
  await assert.rejects(config.read(), { status: 500, message: /configuração/ });
  await assert.rejects(config.write({ instagram: 'x' }), { status: 500 });
  assert.deepEqual(supabase.tabelas.crm_config[0].dados, ['quebrado']);
});

test('erro do banco chega como 502', async () => {
  const supabase = supabaseFalso({ falhar: () => new Error('fetch failed') });
  const config = createConfig(criarBanco(supabase));
  await assert.rejects(config.read(), { status: 502 });
  await assert.rejects(config.write({ instagram: 'x' }), { status: 502 });
});
