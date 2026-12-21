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
    throw new Error('Não foi possível falar com o Katana. Confira se ele está aberto.');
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

// A criação da página é feita por fora: criando e revisar viram uma etapa só (Preparar, id criar).
const FUNDIDOS = { criando: 'criar', revisar: 'criar' };
const etapa = (status) => FUNDIDOS[status] ?? status;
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

// Pede o link da página na Vercel; devolve o link ou null se a pessoa cancelar.
function pedirLink() {
  const caixa = $('#link'), campo = $('#l-url');
  campo.value = '';
  caixa.returnValue = '';
  return new Promise((resolve) => {
    $('#l-ok').onclick = () => caixa.close(campo.value.trim());
    $('#l-cancelar').onclick = () => caixa.close();
    campo.onkeydown = (e) => { if (e.key === 'Enter') $('#l-ok').click(); };
    caixa.onclose = () => resolve(caixa.returnValue || null);
    caixa.showModal();
  });
}

// Troca o status pelo servidor e atualiza as telas. Devolve false se o servidor recusou (a mensagem já está na tela).
// Para Enviar prospecção sem link da página, pede o link antes e salva junto.
async function mudarStatus(id, status, motivo) {
  aviso('');
  try {
    if (status === 'enviar' && !leads.find((l) => l.id === id)?.publicUrl) {
      const publicUrl = await pedirLink();
      if (!publicUrl) return false;
      await api(`/api/leads/${id}`, { method: 'PATCH', body: { dados: { publicUrl } } });
    }
    await api(`/api/leads/${id}`, { method: 'PATCH', body: { status, motivo } });
  }
  catch (erro) { aviso(erro.message); return false; }
  await recarregar();
  return true;
}

// Pede confirmação, exclui e atualiza as telas. Devolve true se excluiu.
async function excluirLead(lead) {
  if (!confirm(`Excluir "${lead.nome ?? 'Sem nome'}" do CRM? Isso não dá para desfazer.`)) return false;
  aviso('');
  try { await api(`/api/leads/${lead.id}`, { method: 'DELETE' }); }
  catch (erro) { aviso(erro.message); return false; }
  await recarregar();
  return true;
}

function irPara(tela) {
  $$('main > section').forEach((s) => s.classList.toggle('on', s.id === tela));
  $$('aside button[data-t]').forEach((b) => (b.dataset.t === tela ? b.setAttribute('aria-current', 'page') : b.removeAttribute('aria-current')));  history.replaceState(null, '', `#${tela}`); // sobrevive ao F5
}

async function recarregar() {
  try {
    if (!estado.statuses.length) { estado = await api('/api/estado'); estado.statuses = estado.statuses.filter((s) => !FUNDIDOS[s.id]); }
    const [novoResumo, lista, configuracao] = await Promise.all([api('/api/inicio'), api('/api/leads'), api('/api/config')]);
    resumo = novoResumo;
    instagramDoDono = configuracao.config.instagram ?? '';
    leads = lista.leads.map((l) => ({ ...l, status: etapa(l.status) }));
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
  ['A preparar', ['avaliar', 'criar', 'criando', 'revisar', 'subir'], '#F5A524'],
  ['Prontos para enviar', ['enviar'], '#FFC857'],
  ['Em conversa', ['abordado', 'apresentado', 'preco', 'aceitou'], '#141416'],
  ['Clientes', ['cliente'], '#6B6B72'],
  ['Perdidos e descartados', ['perdido', 'cancelado', 'descartada'], '#D9D9DC'],
];
const EM_VENDA = ['enviar', 'abordado', 'apresentado', 'preco', 'aceitou'];
const SVG = 'http://www.w3.org/2000/svg';
const svg = (tag, attrs = {}) => {
  const no = document.createElementNS(SVG, tag);
  for (const [k, v] of Object.entries(attrs)) no.setAttribute(k, v);
  return no;
};

function cartaoNumero(rotulo, valor, { preto = false, delta = null, nota = '' } = {}) {
  const caixa = el('div', preto ? 'cartao preto' : 'cartao');
  caixa.append(el('span', 'rotulo-cartao', rotulo), el('b', '', valor));
  if (delta !== null) caixa.append(el('span', delta >= 0 ? 'delta mais' : 'delta menos', `${delta >= 0 ? '+' : ''}${delta}%`));
  if (nota) caixa.append(el('span', 'nota-cartao', nota));
  return caixa;
}

function graficoSemanas(valores) {
  const L = 480, A = 160, maior = Math.max(...valores, 1);
  const x = (i) => 8 + (i / (valores.length - 1)) * (L - 16);
  const y = (v) => A - 10 - (v / maior) * (A - 30);
  const ponto = (v, i) => `${x(i)},${y(v)}`;
  const grafico = svg('svg', { viewBox: `0 0 ${L} ${A}`, role: 'img', 'aria-label': 'Leads captados nas últimas 8 semanas' });
  grafico.append(svg('polygon', { points: `8,${A} ${valores.map(ponto).join(' ')} ${L - 8},${A}`, class: 'area' }));
  grafico.append(svg('polyline', { points: valores.map(ponto).join(' '), class: 'linha' }));
  valores.forEach((v, i) => {
    const bolinha = svg('circle', { cx: x(i), cy: y(v), r: 4, class: 'ponto' });
    const dica = svg('title'); dica.textContent = `${v} lead(s)`; bolinha.append(dica);
    grafico.append(bolinha);
  });
  return grafico;
}

function rosca(contagens) {
  const total = contagens.reduce((s, c) => s + c[1], 0), R = 52, C = 2 * Math.PI * R;
  const grafico = svg('svg', { viewBox: '0 0 140 140', role: 'img', 'aria-label': 'Leads por etapa do funil' });
  grafico.append(svg('circle', { cx: 70, cy: 70, r: R, class: 'trilho-rosca' }));
  let usado = 0;
  for (const [titulo, n, cor] of contagens) {
    if (!n) continue;
    const fatia = (n / total) * C;
    const arco = svg('circle', { cx: 70, cy: 70, r: R, class: 'fatia', 'stroke-dasharray': `${fatia} ${C - fatia}`, 'stroke-dashoffset': -usado, transform: 'rotate(-90 70 70)' });
    arco.style.stroke = cor;
    const dica = svg('title'); dica.textContent = `${titulo}: ${n}`; arco.append(dica);
    grafico.append(arco);
    usado += fatia;
  }
  const centro = svg('text', { x: 70, y: 76, 'text-anchor': 'middle', class: 'centro-rosca' });
  centro.textContent = String(total);
  grafico.append(centro);
  const legenda = el('ul', 'legenda');
  for (const [titulo, n, cor] of contagens) {
    const li = el('li'), bolinha = el('i');
    bolinha.style.background = cor;
    li.append(bolinha, el('span', '', titulo), el('b', '', String(n)));
    legenda.append(li);
  }
  return [grafico, legenda];
}

function pintarInicio() {
  $('#data-hoje').textContent = 'Como está a operação hoje, ' +
    new Date().toLocaleDateString('pt-BR', { day: '2-digit', month: '2-digit', timeZone: 'America/Sao_Paulo' }) + '.';

  const { mes, anterior } = resumo.captados;
  const emVenda = EM_VENDA.reduce((soma, id) => soma + (resumo.porStatus[id] ?? 0), 0);
  $('#numeros').replaceChildren(
    cartaoNumero('Leads captados', String(resumo.leads), { preto: true, delta: anterior > 0 ? Math.round(((mes - anterior) / anterior) * 100) : null, nota: `${mes} neste mês` }),
    cartaoNumero('Com WhatsApp', String(resumo.comWhatsapp), { nota: 'celular para chamar' }),
    cartaoNumero('Em venda', String(emVenda), { nota: 'prontos, abordados e em conversa' }),
    cartaoNumero('Receita', reais(resumo.receitaCents), { nota: `mensalidades · entrada ${reais(resumo.entradaCents)}` }),
  );

  $('#grafico-semanas').replaceChildren(graficoSemanas(resumo.porSemana));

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

  const contagens = CAMADAS.map(([titulo, ids, cor]) => [titulo, ids.reduce((soma, id) => soma + (resumo.porStatus[id] ?? 0), 0), cor]);
  $('#rosca').replaceChildren(...rosca(contagens));
}

// Janela rápida das tarefas de hoje, ao lado do cartão da barra lateral.
function fecharTarefas() {
  $('#tarefas-pop').hidden = true;
  $('#menu-tarefas').setAttribute('aria-expanded', 'false');
}

function abrirTarefas() {
  const pop = $('#tarefas-pop'), tarefas = resumo?.hoje ?? [];
  const lista = el('ul');
  for (const tarefa of tarefas) {
    const li = el('li'), texto = el('div'), botao = el('button', 'btn', tarefa.leadId ? 'Abrir' : 'Ver leads');
    texto.append(el('b', '', tarefa.nome), el('span', '', tarefa.acao));
    botao.onclick = () => { fecharTarefas(); if (tarefa.leadId) abrirFicha(tarefa.leadId); else irPara('leads'); };
    li.append(texto, botao);
    lista.append(li);
  }
  pop.replaceChildren(el('h2', '', 'Para fazer hoje'), tarefas.length ? lista : el('p', '', 'Nada para fazer hoje. Tudo em dia.'));
  pop.hidden = false;
  const caixa = $('#menu-tarefas').getBoundingClientRect();
  pop.style.left = `${caixa.right + 12}px`;
  pop.style.bottom = `${window.innerHeight - caixa.bottom}px`;
  $('#menu-tarefas').setAttribute('aria-expanded', 'true');
}

document.addEventListener('DOMContentLoaded', () => {
  $('#menu-tarefas').onclick = () => ($('#tarefas-pop').hidden ? abrirTarefas() : fecharTarefas());
  document.addEventListener('click', (e) => { if (!e.target.closest('#tarefas-pop, #menu-tarefas')) fecharTarefas(); });
  document.addEventListener('keydown', (e) => { if (e.key === 'Escape') fecharTarefas(); });
  const lateral = $('aside');
  lateral.classList.toggle('recolhido', localStorage.getItem('crm.menu') === 'recolhido');
  $('#menu-recolher').onclick = () => {
    const recolhido = lateral.classList.toggle('recolhido');
    localStorage.setItem('crm.menu', recolhido ? 'recolhido' : 'aberto');
  };
  $$('aside button[data-t]').forEach((b) => { b.onclick = () => irPara(b.dataset.t); });
  const tela = location.hash.slice(1);
  if ($(`aside button[data-t="${tela}"]`)) irPara(tela);
  recarregar();
});

Object.assign(window, { api, el, irPara, recarregar, aviso, mudarStatus, pedirMotivo, pintarMenu });
