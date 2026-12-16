const assert = require('node:assert/strict');
const fs = require('node:fs/promises');
const os = require('node:os');
const path = require('node:path');
const test = require('node:test');
const { createConfig, MENSAGENS_PADRAO } = require('../lib/config.cjs');
const { preencher, reais, linkWhatsapp, tarefasDeHoje } = require('../lib/hoje.cjs');

const dias = (n) => new Date(Date.parse('2026-12-10T15:00:00Z') + n * 86400000).toISOString();
const apresentado = (extra = {}) => ({ id: 'a', nome: 'Zé', status: 'apresentado', apresentadoEm: dias(0), followups: [], ...extra });
const hoje = (n) => dias(n).slice(0, 10);

test('follow-up aparece no dia 2 e some depois de feito', () => {
  assert.deepEqual(tarefasDeHoje([apresentado()], hoje(2)), [{ leadId: 'a', nome: 'Zé', acao: 'Follow-up do dia 2' }]);
  assert.deepEqual(tarefasDeHoje([apresentado()], hoje(1)), []);
  assert.deepEqual(tarefasDeHoje([apresentado({ followups: [2] })], hoje(2)), []);
  assert.equal(tarefasDeHoje([apresentado({ followups: [2] })], hoje(6))[0].acao, 'Follow-up do dia 5');
});

test('depois do dia 7 sugere perdido', () => {
  assert.equal(tarefasDeHoje([apresentado({ followups: [2, 5, 7] })], hoje(8))[0].acao, 'Marcar como perdido (sem resposta)');
  assert.deepEqual(tarefasDeHoje([apresentado({ followups: [2, 5, 7] })], hoje(7)), []);
});

test('quem respondeu passa na frente e não recebe follow-up', () => {
  const respondeu = apresentado({ respondeuEm: dias(1) });
  assert.deepEqual(tarefasDeHoje([respondeu], hoje(2)), [{ leadId: 'a', nome: 'Zé', acao: 'Responder no WhatsApp' }]);
  assert.deepEqual(tarefasDeHoje([respondeu], hoje(9)), [{ leadId: 'a', nome: 'Zé', acao: 'Responder no WhatsApp' }]); // nem "perdido por falta de resposta"
  const abordado = { id: 'b', nome: 'Bia', status: 'abordado', respondeuEm: dias(0) };
  assert.deepEqual(tarefasDeHoje([{ id: 'e', nome: 'E', status: 'enviar' }, abordado], hoje(0)).map((t) => t.acao), ['Responder no WhatsApp', 'Enviar a abertura']);
  assert.deepEqual(tarefasDeHoje([{ ...abordado, respondeuEm: null }], hoje(0)), []);
});

test('o dia vem do fuso de São Paulo', () => {
  const tarde = apresentado({ apresentadoEm: '2026-12-10T02:00:00Z' }); // 9/12 23h em São Paulo
  assert.equal(tarefasDeHoje([tarde], '2026-12-11')[0].acao, 'Follow-up do dia 2');
});

test('avaliar vira um item só, depois dos demais, na ordem do funil', () => {
  const leads = [1, 2, 3].map((n) => ({ id: `v${n}`, nome: `V${n}`, status: 'avaliar' }));
  leads.push({ id: 'p', nome: 'P', status: 'preco' }, { id: 'e', nome: 'E', status: 'enviar' }, { id: 'x', nome: 'X', status: 'abordado' });
  assert.deepEqual(tarefasDeHoje(leads, hoje(0)), [
    { leadId: 'p', nome: 'P', acao: 'Enviar o preço' },
    { leadId: 'e', nome: 'E', acao: 'Enviar a abertura' },
    { leadId: null, nome: '3 barbearias', acao: 'Avaliar se compensa' },
  ]);
  assert.equal(tarefasDeHoje([leads[0]], hoje(0))[0].nome, '1 barbearia');
});

test('preenche preço e mantém variável sem valor', () => {
  const texto = preencher('Fica R$ {entrada} + R$ {mensalidade}. {link_previa}', { entrada: reais(19700), mensalidade: reais(2990), link_previa: '' });
  assert.equal(texto, 'Fica R$ 197 + R$ 29,90. {link_previa}');
  assert.equal(preencher('Opa, {nome}!', { nome: 'Zé' }), 'Opa, Zé!');
  assert.equal(reais(19700), '197');
  assert.equal(reais(2990), '29,90');
  assert.equal(linkWhatsapp('33 99811-1880'), 'https://wa.me/5533998111880?text=Fechou%2C%20quero%20minha%20p%C3%A1gina');
});

test('configuração: padrão, gravação parcial e recusas', async (t) => {
  const dir = await fs.mkdtemp(path.join(os.tmpdir(), 'crm-config-'));
  t.after(() => fs.rm(dir, { recursive: true, force: true }));
  const config = createConfig(dir);
  const padrao = await config.read();
  assert.equal(padrao.entradaCents, 19700);
  assert.equal(padrao.mensalidadeCents, 2990);
  assert.equal(padrao.mensagens.abertura, 'Opa, {nome}! Tudo bem?');
  assert.deepEqual(Object.keys(padrao.mensagens), Object.keys(MENSAGENS_PADRAO));
  await config.write({ entradaCents: 25000, mensagens: { abertura: 'Fala, {nome}!' } });
  const lida = await config.read();
  assert.equal(lida.entradaCents, 25000);
  assert.equal(lida.mensagens.abertura, 'Fala, {nome}!');
  assert.equal(lida.mensagens.preco, padrao.mensagens.preco);
  await assert.rejects(config.write({ outro: 1 }), { status: 400 });
  await assert.rejects(config.write({ entradaCents: 0 }), { status: 400 });
  await assert.rejects(config.write({ mensalidadeCents: 29.9 }), { status: 400 });
  await assert.rejects(config.write({ mensagens: { inventada: 'x' } }), { status: 400 });
  await assert.rejects(config.write({ instagram: 5 }), { status: 400 });
  assert.equal((await config.read()).entradaCents, 25000);
});

test('configuração corrompida é preservada', async (t) => {
  const dir = await fs.mkdtemp(path.join(os.tmpdir(), 'crm-config-'));
  t.after(() => fs.rm(dir, { recursive: true, force: true }));
  await fs.writeFile(path.join(dir, 'config.json'), '{ quebrado');
  const config = createConfig(dir);
  await assert.rejects(config.read(), /config\.json/);
  await assert.rejects(config.write({ instagram: 'x' }), /config\.json/);
  assert.equal(await fs.readFile(path.join(dir, 'config.json'), 'utf8'), '{ quebrado');
});
