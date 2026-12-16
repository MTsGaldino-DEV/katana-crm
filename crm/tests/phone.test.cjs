const assert = require('node:assert/strict');
const test = require('node:test');
const { tipoDeTelefone, linkDoWhatsapp } = require('../lib/phone.cjs');

test('tipoDeTelefone separa celular de fixo e recusa o resto', () => {
  assert.equal(tipoDeTelefone('(33) 98839-8451'), 'celular');
  assert.equal(tipoDeTelefone('(33) 3271-0000'), 'fixo');
  for (const bruto of ['(33) 88839-8451', '0800 123 4567', '', null, '+1 305 555 0100']) assert.equal(tipoDeTelefone(bruto), null);
});

test('linkDoWhatsapp só existe para celular', () => {
  assert.equal(linkDoWhatsapp('(33) 98839-8451'), 'https://wa.me/5533988398451');
  assert.equal(linkDoWhatsapp('(33) 3271-0000'), null);
  assert.equal(linkDoWhatsapp(null), null);
});
