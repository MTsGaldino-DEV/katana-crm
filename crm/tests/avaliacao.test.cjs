const assert = require('node:assert/strict');
const test = require('node:test');
const { lerAvaliacao, ordenarPorAvaliacoes } = require('../lib/avaliacao.cjs');

test('lerAvaliacao lê nota e quantidade do rótulo do Maps', () => {
  assert.deepEqual(lerAvaliacao('4,8 estrelas 312 avaliações'), { nota: 4.8, avaliacoes: 312 });
  assert.deepEqual(lerAvaliacao('4,5 estrelas 1.234 Avaliações'), { nota: 4.5, avaliacoes: 1234 });
  assert.deepEqual(lerAvaliacao('5,0 estrelas 1 avaliação'), { nota: 5, avaliacoes: 1 });
  assert.deepEqual(lerAvaliacao('5,0 estrelas 14 comentários'), { nota: 5, avaliacoes: 14 });
  assert.deepEqual(lerAvaliacao('5,0 estrelas  14 avaliações'), { nota: 5, avaliacoes: 14 });
});

test('lerAvaliacao devolve null quando o rótulo não tem nota e quantidade', () => {
  for (const rotulo of ['Sem avaliações', '4,8 estrelas', '', null, undefined]) assert.equal(lerAvaliacao(rotulo), null);
});

test('ordenarPorAvaliacoes: mais avaliações primeiro, nota desempata, sem avaliações por último', () => {
  const itens = [{ n: 'a', avaliacoes: null }, { n: 'b', avaliacoes: 10, nota: 4 }, { n: 'c', avaliacoes: 300, nota: 4.1 },
    { n: 'd', avaliacoes: 10, nota: 4.9 }, { n: 'e' }];
  const copia = structuredClone(itens);
  assert.deepEqual(ordenarPorAvaliacoes(itens).map((item) => item.n), ['c', 'd', 'b', 'a', 'e']);
  assert.deepEqual(itens, copia);
});
