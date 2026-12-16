// Base das telas: chamadas à API, criação de elementos, navegação e a tela Início.
// Nomes, endereços e links vêm da internet: tudo entra na página por textContent, nunca por innerHTML.
const $ = (seletor) => document.querySelector(seletor);
const $$ = (seletor) => [...document.querySelectorAll(seletor)];

function el(tag, classe, texto) {
  const e = document.createElement(tag);
  if (classe) e.className = classe;
  if (texto !== undefined && texto !== null) e.textContent = texto;
  return e;
}

// Devolve o JSON ou lança Error com a mensagem em português que o servidor mandou.
async function api(url, opcoes = {}) {
  const { body, ...resto } = opcoes;
  let resposta;
  try {
    resposta = await fetch(url, body === undefined ? resto : {
      ...resto, headers: { 'Content-Type': 'application/json', ...resto.headers }, body: JSON.stringify(body),
    });
  } catch {
    throw new Error('Não foi possível falar com o Órion. Confira se ele está aberto.');
  }
  const dados = await resposta.json().catch(() => null);
  if (!resposta.ok) throw Object.assign(new Error(dados?.error || 'Não foi possível concluir a operação.'), { status: resposta.status });
  return dados;
}

// Mensagem na tela; dentro da ficha aberta ela aparece na própria ficha. Texto vazio apaga.
// Telas com mensagem própria (captura, configurações) passam o elemento em `onde`.
function aviso(texto, ok = false, onde) {
  const alvo = onde ?? ($('#ficha').open ? $('#f-aviso') : $('#aviso'));
  if (!alvo) return;
  alvo.textContent = texto;
  alvo.className = ok ? 'aviso ok' : 'aviso';
  alvo.hidden = !texto;
}

const MOTIVOS = {
  preco: 'Achou o preço alto', mensalidade: 'Não quis a mensalidade', ja_tem: 'Já tem uma página',
  sem_resposta: 'Sem resposta', outro: 'Outro motivo',
};
const reais = (cents) => 'R$ ' + (cents / 100).toLocaleString('pt-BR', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
const rotuloStatus = (id) => estado.statuses.find((s) => s.id === id)?.label ?? id;

let estado = { statuses: [], motivos: [] };
let leads = [];
let resumo = null;
let instagramDoDono = '';

// Pergunta o motivo da perda; devolve o motivo ou null se a pessoa cancelar.
function pedirMotivo() {
  const caixa = $('#motivo'), lista = $('#m-motivo');
  lista.replaceChildren(...estado.motivos.map((m) => Object.assign(el('option', '', MOTIVOS[m] ?? m), { value: m })));
  caixa.returnValue = '';
  return new Promise((resolve) => {
    $('#m-ok').onclick = () => caixa.close(lista.value);
    $('#m-cancelar').onclick = () => caixa.close();
    caixa.onclose = () => resolve(caixa.returnValue || null);
    caixa.showModal();
  });
}

// Troca o status pelo servidor e atualiza as telas. Devolve false se o servidor recusou (a mensagem já está na tela).
async function mudarStatus(id, status, motivo) {
  aviso('');
  try { await api(`/api/leads/${id}`, { method: 'PATCH', body: { status, motivo } }); }
  catch (erro) { aviso(erro.message); return false; }
  await recarregar();
  return true;
}

function irPara(tela) {
  $$('main > section').forEach((s) => s.classList.toggle('on', s.id === tela));
  $$('aside button[data-t]').forEach((b) => (b.dataset.t === tela ? b.setAttribute('aria-current', 'page') : b.removeAttribute('aria-current')));
}

async function recarregar() {
  try {
    if (!estado.statuses.length) estado = await api('/api/estado');
    const [novoResumo, lista, configuracao] = await Promise.all([api('/api/inicio'), api('/api/leads'), api('/api/config')]);
    resumo = novoResumo;
    instagramDoDono = configuracao.config.instagram ?? '';
    leads = lista.leads;
    if (lista.warnings?.length) aviso(lista.warnings.join(' '));
  } catch (erro) {
    aviso(erro.message);
    return;
  }
  pintarMenu();
  pintarInicio();
  pintarLeads();
}

// Cartões do pé da barra lateral: quantas tarefas hoje e o @ do dono (ou o convite para configurar).
function pintarMenu() {
  const tarefas = resumo?.hoje.length ?? 0, usuario = instagramDoDono.replace(/^@/, '').trim();
  $('#menu-status').textContent = tarefas ? `${tarefas} para fazer hoje` : 'Tudo em dia';
  $('#menu-usuario').textContent = usuario ? `@${usuario}` : 'Configure seu @';
  $('#menu-avatar').textContent = (usuario || '?').charAt(0).toUpperCase();
}

const CAMADAS = [
  ['A preparar', ['avaliar', 'criar', 'criando', 'revisar'], '#5e1116', '#ffffff'],
  ['Prontos para enviar', ['enviar'], '#861a21', '#ffffff'],
  ['Em conversa', ['abordado', 'apresentado', 'preco', 'aceitou'], '#df2531', '#ffffff'],
  ['Clientes', ['cliente'], '#ffffff', '#000000'],
  ['Perdidos e descartados', ['perdido', 'cancelado', 'descartada'], '#161616', '#ffffff'],
];

function pintarInicio() {
  $('#data-hoje').textContent = 'Como está a operação hoje, ' +
    new Date().toLocaleDateString('pt-BR', { day: '2-digit', month: '2-digit', timeZone: 'America/Sao_Paulo' }) + '.';

  $('#numeros').replaceChildren(...[
    [resumo.leads, 'leads na base'], [resumo.previas, 'prévias publicadas'],
    [resumo.clientes, 'clientes'], [reais(resumo.receitaCents), 'receita mensal'],
  ].map(([numero, rotulo]) => {
    const caixa = el('div');
    caixa.append(el('b', '', String(numero)), el('span', '', rotulo));
    return caixa;
  }));

  const tarefas = resumo.hoje;
  const itens = tarefas.slice(0, 6).map((tarefa) => {
    const li = el('li'), texto = el('div'), botao = el('button', 'btn', tarefa.leadId ? 'Abrir' : 'Ver leads');
    texto.append(el('b', '', tarefa.nome), el('span', '', tarefa.acao));
    botao.onclick = () => (tarefa.leadId ? abrirFicha(tarefa.leadId) : irPara('leads'));
    li.append(texto, botao);
    return li;
  });
  if (!tarefas.length) { const li = el('li'); li.append(el('span', '', 'Nada para fazer hoje.')); itens.push(li); }
  if (tarefas.length > 6) { const li = el('li'); li.append(el('span', '', `Mais ${tarefas.length - 6} na lista de leads`)); itens.push(li); }
  $('#hoje').replaceChildren(...itens);

  const contagens = CAMADAS.map(([titulo, ids, fundo, cor]) => [titulo, ids.reduce((soma, id) => soma + (resumo.porStatus[id] ?? 0), 0), fundo, cor]);
  const maior = Math.max(...contagens.map((c) => c[1]), 1);
  $('#pilha').replaceChildren(...contagens.map(([titulo, n, fundo, cor]) => {
    const camada = el('button', 'camada'), linha = el('span', 'l', titulo), trilho = el('span', 't'), barra = el('i');
    linha.append(el('b', '', String(n)));
    trilho.append(barra);
    camada.append(linha, trilho);
    camada.style.background = fundo;
    camada.style.color = cor;
    barra.style.width = `${(n / maior) * 100}%`;
    camada.title = `${titulo}: ${n}`;
    camada.onclick = () => irPara('leads');
    return camada;
  }));
}

document.addEventListener('DOMContentLoaded', () => {
  const lateral = $('aside');
  lateral.classList.toggle('recolhido', localStorage.getItem('crm.menu') === 'recolhido');
  $('#menu-recolher').onclick = () => {
    const recolhido = lateral.classList.toggle('recolhido');
    localStorage.setItem('crm.menu', recolhido ? 'recolhido' : 'aberto');
  };
  $$('aside button[data-t]').forEach((b) => { b.onclick = () => irPara(b.dataset.t); });
  recarregar();
});

Object.assign(window, { api, el, irPara, recarregar, aviso, mudarStatus, pedirMotivo, pintarMenu });
