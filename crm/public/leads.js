// Tela Leads: lista de prospecção (padrão), kanban só para olhar o funil, abas por fase, busca e filtros.
let fase = '', modo = 'lista', arrastado = null;
const ordem = { campo: 'avaliacoes', dir: 'desc' };
const filtros = { busca: '', whatsapp: false, site: false, instagram: false };

// A aba guarda a lista de status em data-f (vazio = Todos).
const naAba = (statusId, aba) => !aba || aba.split(',').includes(statusId);
const passaFiltros = (lead) => (!filtros.busca || `${lead.nome ?? ''} ${lead.endereco ?? ''}`.toLowerCase().includes(filtros.busca)) &&
  (!filtros.whatsapp || lead.telefoneTipo === 'celular') && (!filtros.site || lead.site) && (!filtros.instagram || lead.instagram);

// Sem avaliações vai sempre para o fim, em qualquer direção.
function comparar(a, b) {
  const sinal = ordem.dir === 'asc' ? 1 : -1;
  if (ordem.campo === 'avaliacoes') {
    const [x, y] = [a.avaliacoes, b.avaliacoes];
    if ((x === null) !== (y === null)) return x === null ? 1 : -1;
    return sinal * ((x ?? 0) - (y ?? 0) || (a.nota ?? 0) - (b.nota ?? 0));
  }
  if (ordem.campo === 'status') return sinal * (estado.statuses.findIndex((s) => s.id === a.status) - estado.statuses.findIndex((s) => s.id === b.status));
  return sinal * (a.nome ?? '').localeCompare(b.nome ?? '', 'pt-BR');
}

const SITE = { respondeu: 'respondeu', so_rede_social: 'só rede social', sem_site: 'sem site', nao_respondeu: 'não respondeu', bloqueado: 'bloqueado' };
const handleDe = (valor) => {
  try { return '@' + new URL(valor).pathname.split('/').filter(Boolean)[0]; } catch { return /^@?[\w.]+$/.test(valor) ? '@' + valor.replace(/^@/, '') : null; }
};

function celulaNome(lead) {
  const celula = el('td', 'nome'), bloco = el('div');
  bloco.append(el('b', '', lead.nome ?? 'Sem nome'), el('small', '', lead.endereco ?? ''));
  celula.append(el('span', 'avatar', (lead.nome ?? '?').trim().charAt(0).toUpperCase()), bloco);
  return celula;
}

function celulaAvaliacoes(lead) {
  const texto = lead.avaliacoes === null ? '—'
    : `${lead.nota === null ? '' : lead.nota.toLocaleString('pt-BR', { minimumFractionDigits: 1 }) + ' · '}${lead.avaliacoes}`;
  return el('td', 'aval', texto);
}

function celulaWhatsapp(lead) {
  const celula = el('td');
  if (lead.telefoneTipo === 'celular') {
    celula.append(chipLink('whatsapp', 'celular', lead.whatsappLink) ?? el('span', '', 'celular'), el('small', '', lead.telefone ?? ''));
  } else celula.append(el('span', lead.telefoneTipo ? '' : 'muted', lead.telefoneTipo ?? '—'));
  return celula;
}

function celulaSite(lead) {
  const celula = el('td'), estadoSite = lead.conferencia?.site.estado;
  const rotulo = estadoSite ? SITE[estadoSite] : lead.site ? 'não conferido' : 'sem site';
  celula.append((lead.site && chipLink('site', rotulo, lead.site)) || el('span', estadoSite || lead.site ? '' : 'muted', rotulo));
  return celula;
}

function celulaInstagram(lead) {
  const celula = el('td'), usuario = lead.instagram && handleDe(lead.instagram);
  celula.append((usuario && chipLink('instagram', usuario, lead.instagram)) || el('span', usuario ? '' : 'muted', usuario || '—'));
  return celula;
}

function titulo(texto, campo) {
  const th = el('th');
  if (!campo) { th.textContent = texto; return th; }
  const ativo = ordem.campo === campo, botao = el('button', 'ordenar', texto + (ativo ? (ordem.dir === 'asc' ? ' ↑' : ' ↓') : ''));
  botao.dataset.ordem = campo;
  th.setAttribute('aria-sort', ativo ? (ordem.dir === 'asc' ? 'ascending' : 'descending') : 'none');
  botao.onclick = () => {
    if (ordem.campo === campo) ordem.dir = ordem.dir === 'asc' ? 'desc' : 'asc';
    else Object.assign(ordem, { campo, dir: campo === 'avaliacoes' ? 'desc' : 'asc' });
    pintarLeads();
  };
  th.append(botao);
  return th;
}

function pintarLista(daLista, acaoDe) {
  const cabecalho = el('tr');
  cabecalho.append(titulo('Barbearia', 'nome'), titulo('Avaliações', 'avaliacoes'), titulo('WhatsApp'), titulo('Site'),
    titulo('Instagram'), titulo('Status', 'status'), titulo('Ação'));
  const linhas = [...daLista].sort(comparar).map((lead) => {
    const linha = el('tr'), pill = el('td'), acao = el('td', 'acao');
    linha.dataset.id = lead.id;
    pill.append(el('span', 'pill', rotuloStatus(lead.status)));
    acao.append(el('span', acaoDe.has(lead.id) ? '' : 'muted', acaoDe.get(lead.id) ?? 'Aguardar'), el('button', 'btn', 'Abrir'));
    const excluir = el('button', 'btn', 'Excluir');
    excluir.onclick = (e) => { e.stopPropagation(); excluirLead(lead); };
    acao.append(' ', excluir);
    linha.append(celulaNome(lead), celulaAvaliacoes(lead), celulaWhatsapp(lead), celulaSite(lead), celulaInstagram(lead), pill, acao);
    linha.onclick = (e) => { if (!e.target.closest('a')) abrirFicha(lead.id); };
    return linha;
  });
  const tabela = el('table'), cabeca = el('thead'), corpo = el('tbody');
  cabeca.append(cabecalho);
  corpo.append(...linhas);
  tabela.append(cabeca, corpo);
  $('#lista').replaceChildren(...(daLista.length ? [tabela] : [el('p', 'muted', leads.length ? 'Nenhum lead com esses filtros.' : 'Nenhum lead ainda.')]));
}

function cartaoKanban(lead, acaoDe) {
  const cartao = el('button', 'lead'), nome = el('div', 'lead-nome'), marcas = el('div', 'marcas');
  nome.append(el('span', 'avatar', (lead.nome ?? '?').trim().charAt(0).toUpperCase()), el('b', '', lead.nome ?? 'Sem nome'));
  if (lead.avaliacoes !== null) marcas.append(el('span', 'nota', `${lead.nota === null ? '' : lead.nota.toLocaleString('pt-BR', { minimumFractionDigits: 1 }) + ' · '}${lead.avaliacoes} aval.`));
  if (lead.respondeuEm) marcas.append(el('span', 'nota', 'Respondeu'));
  if (lead.telefoneTipo === 'celular') marcas.append(el('span', '', 'WhatsApp'));
  if (lead.site) marcas.append(el('span', '', 'Site'));
  if (lead.instagram) marcas.append(el('span', '', 'Instagram'));
  cartao.append(nome, el('small', '', lead.endereco ?? ''), marcas);
  if (acaoDe.has(lead.id)) cartao.append(el('em', 'proxima', acaoDe.get(lead.id)));
  cartao.draggable = true;
  cartao.onclick = () => abrirFicha(lead.id);
  cartao.ondragstart = (e) => { arrastado = lead.id; e.dataTransfer.setData('text/plain', lead.id); };
  return cartao;
}

function pintarLeads() {
  // Contadores das abas, lista e kanban respeitam a busca e as pílulas.
  const filtrados = leads.filter(passaFiltros);
  const acaoDe = new Map(resumo.hoje.filter((t) => t.leadId).map((t) => [t.leadId, t.acao]));
  $('#kanban').replaceChildren(...estado.statuses.filter((s) => naAba(s.id, fase)).map((status) => {
    const coluna = el('div', `col ${status.fase}`), cabecalho = el('header', '', status.label);
    const doStatus = filtrados.filter((l) => l.status === status.id).sort(comparar);
    coluna.dataset.s = status.id;
    cabecalho.append(el('span', '', String(doStatus.length)));
    coluna.append(cabecalho, ...doStatus.map((lead) => cartaoKanban(lead, acaoDe)));
    return coluna;
  }));

  $$('#fase button').forEach((b) => { b.querySelector('.n').textContent = String(filtrados.filter((l) => naAba(l.status, b.dataset.f)).length); });
  pintarLista(filtrados.filter((l) => naAba(l.status, fase)), acaoDe);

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

$('#busca').oninput = (e) => { filtros.busca = e.target.value.trim().toLowerCase(); pintarLeads(); };
$$('button[data-filtro]').forEach((b) => {
  b.onclick = () => {
    filtros[b.dataset.filtro] = !filtros[b.dataset.filtro];
    b.setAttribute('aria-pressed', String(filtros[b.dataset.filtro]));
    pintarLeads();
  };
});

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

// Novo lead digitado à mão: grava no servidor, recarrega e abre a ficha.
const formNovo = $('#n-form');
const novoCampoLink = () => {
  const campo = Object.assign(el('input'), { className: 'n-link', type: 'text', maxLength: 2000, placeholder: 'https://…', autocomplete: 'off' });
  campo.setAttribute('aria-label', 'Outro link');
  $('#n-links').append(campo);
  return campo;
};
$('#n-add-link').onclick = () => novoCampoLink().focus();
$('#novo-lead').onclick = () => { formNovo.reset(); $('#n-links').replaceChildren(); aviso('', false, $('#n-aviso')); $('#novo').showModal(); $('#n-nome').focus(); };
$('#n-cancelar').onclick = () => $('#novo').close();
$('#novo').addEventListener('click', (e) => { if (e.target === e.currentTarget) e.currentTarget.close(); });
formNovo.onsubmit = async (e) => {
  e.preventDefault();
  const botao = $('#n-ok');
  botao.disabled = true;
  aviso('', false, $('#n-aviso'));
  try {
    const { lead } = await api('/api/leads', { method: 'POST', body: { ...Object.fromEntries(new FormData(formNovo)), links: $$('#n-links .n-link').map((c) => normalizarLink(c.value)).filter(Boolean) } });
    $('#novo').close();
    await recarregar();
    irPara('leads');
    await abrirFicha(lead.id);
  } catch (erro) { aviso(erro.message, false, $('#n-aviso')); }
  botao.disabled = false;
};

// Conferir todos: a fila anda no servidor, um lead por vez; aqui só se acompanha.
$('#conferir-todos').onclick = async () => {
  const botao = $('#conferir-todos'), andamento = $('#conferir-andamento');
  botao.disabled = true;
  try {
    let rodada = await api('/api/conferir', { method: 'POST', body: {} });
    while (rodada.status === 'running') {
      andamento.textContent = `Conferindo ${rodada.feitos} de ${rodada.total}`;
      await new Promise((resolve) => setTimeout(resolve, 700));
      rodada = await api('/api/conferir');
    }
    andamento.textContent = rodada.status === 'failed' ? 'A conferência falhou.' : 'Conferência concluída';
    await recarregar();
  } catch (erro) { andamento.textContent = ''; aviso(erro.message); }
  botao.disabled = false;
};
