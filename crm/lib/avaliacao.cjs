// Nota e avaliações do Google a partir do rótulo do Maps, p. ex. "4,8 estrelas 1.234 avaliações".
function lerAvaliacao(rotulo) {
  const achou = /(\d+[.,]\d+)\s+estrelas?\s+([\d.]+)\s+(?:avalia|coment)/i.exec(typeof rotulo === 'string' ? rotulo : '');
  if (!achou) return null;
  return { nota: Number(achou[1].replace(',', '.')), avaliacoes: Number(achou[2].replace(/\./g, '')) };
}

const tem = (valor) => Number.isFinite(valor);

// Mais avaliações primeiro, nota desempata, sem avaliações por último. Novo array; o empate mantém a ordem.
function ordenarPorAvaliacoes(itens) {
  return itens.map((item, indice) => ({ item, indice })).sort((a, b) => {
    const [x, y] = [a.item, b.item];
    if (tem(x.avaliacoes) !== tem(y.avaliacoes)) return tem(x.avaliacoes) ? -1 : 1;
    return (y.avaliacoes ?? 0) - (x.avaliacoes ?? 0) || (y.nota ?? 0) - (x.nota ?? 0) || a.indice - b.indice;
  }).map(({ item }) => item);
}

module.exports = { lerAvaliacao, ordenarPorAvaliacoes };
