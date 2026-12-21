// Funil e motivos de perda. A ordem é a do funil.
const STATUSES = [
  ['avaliar', 'Avaliar', 'preparo'],
  ['criar', 'Preparar', 'preparo'],
  ['criando', 'Criando', 'preparo'],
  ['revisar', 'Revisar', 'preparo'],
  ['subir', 'Subir na vercel', 'preparo'],
  ['enviar', 'Enviar prospecção', 'venda'],
  ['abordado', 'Abordado', 'venda'],
  ['apresentado', 'Apresentado', 'venda'],
  ['preco', 'Pediu preço', 'venda'],
  ['aceitou', 'Aceitou', 'venda'],
  ['cliente', 'Cliente', 'fim'],
  ['perdido', 'Perdido', 'fim'],
  ['cancelado', 'Cancelado', 'fim'],
  ['descartada', 'Descartada', 'fim'],
].map(([id, label, fase]) => ({ id, label, fase }));

const MOTIVOS = ['preco', 'mensalidade', 'ja_tem', 'sem_resposta', 'outro'];

module.exports = { STATUSES, MOTIVOS };
