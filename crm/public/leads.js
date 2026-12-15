// Tela Leads: filtro por fase, kanban com arrastar e soltar e lista.
let fase = '', modo = 'kanban', arrastado = null;

function pintarLeads() {
  const colunas = estado.statuses.filter((s) => !fase || s.fase === fase);
  $('#kanban').replaceChildren(...colunas.map((status) => {
    const coluna = el('div', `col ${status.fase}`), cabecalho = el('header', '', status.label);
    const doStatus = leads.filter((l) => l.status === status.id);
    coluna.dataset.s = status.id;
    cabecalho.append(el('span', '', String(doStatus.length)));
    coluna.append(cabecalho, ...doStatus.map((lead) => {
      const cartao = el('button', 'lead');
      cartao.draggable = true;
      cartao.append(el('b', '', lead.nome ?? 'Sem nome'), el('span', '', lead.endereco ?? ''));
      cartao.onclick = () => abrirFicha(lead.id);
      cartao.ondragstart = (e) => { arrastado = lead.id; e.dataTransfer.setData('text/plain', lead.id); };
      return cartao;
    }));
    return coluna;
  }));

  const acaoDe = new Map(resumo.hoje.filter((t) => t.leadId).map((t) => [t.leadId, t.acao]));
  const tabela = el('table'), cabecalho = el('tr');
  cabecalho.append(...['Lead', 'Endereço', 'Status', 'Próxima ação', ''].map((t) => el('th', '', t)));
  tabela.append(cabecalho, ...leads.filter((l) => !fase || estado.statuses.find((s) => s.id === l.status)?.fase === fase).map((lead) => {
    const linha = el('tr'), pill = el('td'), acao = el('td'), abrir = el('td'), botao = el('button', 'btn', 'Abrir');
    pill.append(el('span', 'pill', rotuloStatus(lead.status)));
    if (acaoDe.has(lead.id)) acao.textContent = acaoDe.get(lead.id);
    else acao.append(el('span', 'muted', 'Aguardar'));
    botao.onclick = () => abrirFicha(lead.id);
    abrir.append(botao);
    linha.append(el('td', '', lead.nome ?? 'Sem nome'), el('td', '', lead.endereco ?? ''), pill, acao, abrir);
    return linha;
  }));
  $('#lista').replaceChildren(...(leads.length ? [tabela] : [el('p', 'muted', 'Nenhum lead ainda.')]));

  $('#kanban').hidden = modo !== 'kanban';
  $('#lista').hidden = modo !== 'lista';
}

async function soltarEm(leadId, statusId) {
  const lead = leads.find((l) => l.id === leadId);
  if (!lead || lead.status === statusId) return;
  aviso('');
  if (statusId === 'criando') { aviso('O status Criando é marcado pelo sistema.'); return; }
  let motivo;
  if (statusId === 'perdido') {
    motivo = await pedirMotivo();
    if (!motivo) return;
  }
  await mudarStatus(leadId, statusId, motivo);
}

const marcar = (grupo, botao) => $$(grupo).forEach((b) => b.setAttribute('aria-pressed', String(b === botao)));
$$('#fase button').forEach((b) => { b.onclick = () => { fase = b.dataset.f; marcar('#fase button', b); pintarLeads(); }; });
$$('#modo button').forEach((b) => { b.onclick = () => { modo = b.dataset.m; marcar('#modo button', b); pintarLeads(); }; });

const kanban = $('#kanban');
const limparSobre = () => $$('.col.sobre').forEach((c) => c.classList.remove('sobre'));
kanban.addEventListener('dragover', (e) => {
  const coluna = e.target.closest('.col');
  if (!coluna || arrastado === null) return;
  e.preventDefault();
  limparSobre();
  coluna.classList.add('sobre');
});
kanban.addEventListener('drop', (e) => {
  const coluna = e.target.closest('.col');
  if (!coluna || arrastado === null) return;
  e.preventDefault();
  const id = arrastado;
  arrastado = null;
  limparSobre();
  soltarEm(id, coluna.dataset.s);
});
kanban.addEventListener('dragend', () => { arrastado = null; limparSobre(); });
