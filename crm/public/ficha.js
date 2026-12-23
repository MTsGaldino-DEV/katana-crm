// Ficha lateral do lead: dados, ações do status, observações, histórico e mudança de status.
// acoesDaFicha: status => (lead, container) => void. A entrega 2 acrescenta as ações dos outros status.
const acoesDaFicha = {};

// Só links http e https viram <a>; qualquer outra coisa (javascript:, data:) é ignorada.
function linkSeguro(texto, endereco) {
  try {
    if (!/^https?:$/.test(new URL(endereco).protocol)) return null;
  } catch { return null; }
  const a = el('a', '', texto);
  a.href = endereco;
  a.target = '_blank';
  a.rel = 'noopener noreferrer';
  return a;
}
// Botão de link com ícone (Maps, Instagram, site, WhatsApp, outros). Mesma regra de segurança do linkSeguro.
const ICONES = {
  maps: ['M12 21s-7-6.2-7-11a7 7 0 0 1 14 0c0 4.8-7 11-7 11z', 'M12 7.5a2.5 2.5 0 1 0 0 5 2.5 2.5 0 0 0 0-5z'],
  instagram: ['M7 3h10a4 4 0 0 1 4 4v10a4 4 0 0 1-4 4H7a4 4 0 0 1-4-4V7a4 4 0 0 1 4-4z', 'M12 8a4 4 0 1 0 0 8 4 4 0 0 0 0-8z', 'M17.5 6.5h.01'],
  site: ['M12 3a9 9 0 1 0 0 18 9 9 0 0 0 0-18z', 'M3 12h18', 'M12 3c2.5 2.6 3.8 5.6 3.8 9s-1.3 6.4-3.8 9c-2.5-2.6-3.8-5.6-3.8-9S9.5 5.6 12 3z'],
  whatsapp: ['M4 20l1.3-4.2A8 8 0 1 1 8.4 18.8z', 'M9 9.5c.3 2.2 2.3 4.2 5.5 5l1-1.3-1.8-1-.8.7c-.8-.3-1.6-1.1-1.9-1.9l.7-.8-1-1.8z'],
  link: ['M10 14a4 4 0 0 0 5.7 0l3-3a4 4 0 0 0-5.7-5.7l-1 1', 'M14 10a4 4 0 0 0-5.7 0l-3 3a4 4 0 0 0 5.7 5.7l1-1'],
};
function chipLink(tipo, texto, endereco) {
  const a = linkSeguro('', endereco ?? '');
  if (!a) return null;
  const icone = svg('svg', { viewBox: '0 0 24 24', 'aria-hidden': 'true' });
  ICONES[tipo].forEach((d) => icone.append(svg('path', { d })));
  a.className = `chip ${tipo}`;
  a.append(icone, el('span', '', texto));
  return a;
}
// Sem http(s) na frente, o link vira https://; vazio fica vazio.
const normalizarLink = (valor) => { const v = valor.trim(); return v && !/^https?:\/\//i.test(v) ? `https://${v}` : v; };
const temSite = (lead) => Boolean(linkSeguro('', lead.site ?? ''));
const quando = (iso) => { const d = new Date(iso); return Number.isNaN(d.getTime()) ? '' : d.toLocaleString('pt-BR'); };

// Troca o status e redesenha a ficha; se o servidor recusar, a mensagem fica na ficha.
async function aplicarStatus(lead, status, motivo) {
  const ok = await mudarStatus(lead.id, status, motivo);
  if (ok) await abrirFicha(lead.id);
  return ok;
}

acoesDaFicha.avaliar = (lead, container) => {
  const linha = el('div', 'row'), aprovar = el('button', 'btn red', 'Aprovar'), descartar = el('button', 'btn', 'Descartar');
  aprovar.onclick = () => aplicarStatus(lead, 'criar');
  descartar.onclick = () => aplicarStatus(lead, 'descartada');
  linha.append(aprovar, descartar);
  if (temSite(lead)) {
    const analisar = el('button', 'btn', 'Analisar site');
    analisar.onclick = async () => {
      analisar.disabled = true;
      analisar.textContent = 'Analisando…';
      aviso('');
      try { renderFicha((await api(`/api/leads/${lead.id}/analisar`, { method: 'POST', body: {} })).lead); }
      catch (erro) { aviso(erro.message); analisar.disabled = false; analisar.textContent = 'Analisar site'; }
    };
    linha.append(analisar);
  }
  container.append(linha);
};

acoesDaFicha.descartada = (lead, container) => {
  const voltar = el('button', 'btn red', 'Voltar para avaliar');
  voltar.onclick = () => aplicarStatus(lead, 'avaliar');
  const linha = el('div', 'row');
  linha.append(voltar);
  container.append(linha);
};

function blocoDados(lead) {
  const bloco = el('div');
  const contato = [lead.endereco, lead.telefone].filter(Boolean);
  if (contato.length) { const p = el('p'); p.append(...contato.flatMap((t, i) => (i ? [document.createElement('br'), t] : [t]))); bloco.append(p); }
  const links = [
    chipLink('maps', 'Google Maps', lead.linkMaps), chipLink('instagram', 'Instagram', lead.instagram), chipLink('site', 'Site', lead.site),
    lead.telefoneTipo === 'celular' ? chipLink('whatsapp', 'WhatsApp', lead.whatsappLink) : null,
    ...(lead.links ?? []).map((url) => { try { return chipLink('link', new URL(url).hostname, url); } catch { return null; } }),
  ].filter(Boolean);
  if (links.length) {
    const linha = el('div', 'chips');
    linha.append(...links);
    bloco.append(linha);
  }
  return bloco;
}

// Outros links do lead (agenda, TikTok, cardápio…): vale em qualquer status. Em Criar biolink os links já têm campo próprio.
function blocoLinks(lead) {
  const bloco = el('div'), campo = el('input'), salvar = el('button', 'btn red', 'Salvar link'), abrir = el('button', 'btn', '+ Adicionar link');
  const linha = el('div', 'row');
  campo.type = 'text';
  campo.maxLength = 2000;
  campo.placeholder = 'https://…';
  campo.setAttribute('aria-label', 'Novo link');
  linha.hidden = true;
  linha.append(campo, salvar);
  abrir.onclick = () => { abrir.hidden = true; linha.hidden = false; campo.focus(); };
  salvar.onclick = async () => {
    aviso('');
    const url = normalizarLink(campo.value);
    try {
      if (!url || !linkSeguro('', url)) throw new Error('Informe um link válido (http:// ou https://).');
      const atuais = lead.links ?? [];
      if (atuais.includes(url)) throw new Error('Esse link já está no lead.');
      if (atuais.length >= 20) throw new Error('O lead aceita até 20 links.');
      renderFicha((await api(`/api/leads/${lead.id}`, { method: 'PATCH', body: { dados: { links: [...atuais, url] } } })).lead);
      await recarregar();
    } catch (erro) { aviso(erro.message); }
  };
  campo.onkeydown = (e) => { if (e.key === 'Enter') { e.preventDefault(); salvar.click(); } };
  bloco.append(abrir, linha);
  return bloco;
}

const TEXTO_SITE = { respondeu: 'Respondeu', so_rede_social: 'Só rede social', sem_site: 'Sem site', nao_respondeu: 'Não respondeu', bloqueado: 'Bloqueado por segurança' };
const TEXTO_INSTAGRAM = { informado: 'Informado', achado_no_site: 'Achado no site', nao_achado: 'Não achado' };
const TEXTO_WHATSAPP = { celular: 'Celular', fixo: 'Fixo' };

// Conferência detalhada: site, Instagram e WhatsApp, com a data. Só celular tem link; o CRM não sabe se o número tem WhatsApp.
function blocoConferencia(lead) {
  const bloco = el('div', 'conferencia'), c = lead.conferencia;
  bloco.append(el('h3', '', 'Conferência'));
  if (!c) bloco.append(el('p', 'muted', 'Ainda não conferido.'));
  else {
    const linhas = [
      ['site', 'Site', TEXTO_SITE[c.site?.estado] ?? 'Sem resultado', c.site?.url],
      ['instagram', 'Instagram', TEXTO_INSTAGRAM[c.instagram?.estado] ?? 'Sem resultado', c.instagram?.url],
      ['whatsapp', 'WhatsApp', TEXTO_WHATSAPP[c.whatsapp?.tipo] ?? 'Sem número', c.whatsapp?.link],
    ];
    for (const [chave, nome, texto, url] of linhas) {
      const p = el('p');
      p.dataset.c = chave;
      p.append(el('b', '', `${nome}: `), texto);
      const link = url ? chipLink(chave, 'Abrir', url) : null;
      if (link) p.append(' · ', link);
      bloco.append(p);
    }
    bloco.append(el('p', 'muted', `Conferido em ${quando(c.conferidoEm)}`));
  }
  const botao = el('button', 'btn', c ? 'Conferir de novo' : 'Conferir agora');
  botao.onclick = async () => {
    botao.disabled = true;
    try { renderFicha((await api(`/api/leads/${lead.id}/conferir`, { method: 'POST', body: {} })).lead); await recarregar(); }
    catch (erro) { aviso(erro.message); botao.disabled = false; }
  };
  bloco.append(botao);
  return bloco;
}

function blocoAnalise(analise) {
  const bloco = el('div', 'analise');
  bloco.append(el('h3', '', 'Análise do site'));
  if (analise.resumo) bloco.append(el('p', '', analise.resumo));
  if (analise.observacoes?.length) { const ul = el('ul'); ul.append(...analise.observacoes.map((o) => el('li', '', o))); bloco.append(ul); }
  const zap = analise.whatsapp && linkSeguro('WhatsApp encontrado no site', analise.whatsapp);
  if (zap) { const p = el('p'); p.append(zap); bloco.append(p); }
  bloco.append(el('p', 'muted', `Analisado em ${quando(analise.analisadoEm)}.`));
  return bloco;
}

function blocoNotas(lead) {
  const bloco = el('div'), area = el('textarea'), rotulo = el('label', '', 'Observações'), salvar = el('button', 'btn', 'Salvar observações');
  area.id = 'f-notas';
  area.rows = 4;
  area.value = lead.notas;
  rotulo.htmlFor = 'f-notas';
  salvar.onclick = async () => {
    aviso('');
    try {
      const { lead: novo } = await api(`/api/leads/${lead.id}`, { method: 'PATCH', body: { notas: area.value, revisao: lead.revisao } });
      renderFicha(novo);
      aviso('Observações salvas.', true);
    } catch (erro) { aviso(erro.message); } // 409: outra aba mexeu na ficha; o texto digitado continua na caixa
  };
  const linha = el('div', 'row');
  linha.append(salvar);
  bloco.append(rotulo, area, linha);
  return bloco;
}

function blocoHistorico(lead) {
  const bloco = el('div'), lista = el('ul', 'historico');
  lista.append(...[...lead.historico].reverse().map((item) => {
    const li = el('li', '', item.texto), data = el('time', '', quando(item.em));
    li.prepend(data);
    return li;
  }));
  bloco.append(el('label', '', 'Histórico'));
  bloco.append(lead.historico.length ? lista : el('p', 'muted', 'Ainda sem registros.'));
  return bloco;
}

function blocoStatus(lead) {
  const bloco = el('div'), rotulo = el('label', '', 'Mudar status'), lista = el('select');
  rotulo.htmlFor = 'f-status';
  lista.id = 'f-status';
  lista.append(...estado.statuses
    .map((s) => Object.assign(el('option', '', s.label), { value: s.id, selected: s.id === lead.status })));
  lista.onchange = async () => {
    let motivo;
    if (lista.value === 'perdido') {
      motivo = await pedirMotivo();
      if (!motivo) { lista.value = lead.status; return; }
    }
    if (!await aplicarStatus(lead, lista.value, motivo)) lista.value = lead.status;
  };
  bloco.append(rotulo, lista);
  return bloco;
}

// Página feita fora do sistema: o dono cola o link e o lead pode ir direto para Enviar prospecção.
function blocoPaginaExterna(lead) {
  const bloco = el('div'), rotulo = el('label', '', 'Link da página (feita por fora)'), campo = el('input'), salvar = el('button', 'btn', 'Salvar link');
  campo.id = 'f-publicurl';
  campo.type = 'url';
  campo.placeholder = 'https://…';
  campo.value = lead.publicUrl ?? '';
  rotulo.htmlFor = 'f-publicurl';
  salvar.onclick = async () => {
    aviso('');
    try {
      const { lead: novo } = await api(`/api/leads/${lead.id}`, { method: 'PATCH', body: { dados: { publicUrl: campo.value.trim() } } });
      renderFicha(novo);
      aviso('Link salvo. Agora dá para mudar para Enviar prospecção.', true);
    } catch (erro) { aviso(erro.message); }
  };
  const linha = el('div', 'row');
  linha.append(salvar);
  bloco.append(rotulo, campo, linha);
  return bloco;
}

function renderFicha(lead) {
  lead = { ...lead, status: etapa(lead.status) };
  const ficha = $('#ficha');
  const indice = estado.statuses.findIndex((s) => s.id === lead.status);
  const topo = el('div', 'row entre'), fechar = el('button', 'btn', 'Fechar'), nome = el('h2', '', lead.nome ?? 'Sem nome');
  nome.id = 'f-nome';
  fechar.onclick = () => ficha.close();
  const excluir = el('button', 'btn', 'Excluir');
  excluir.onclick = async () => { if (await excluirLead(lead)) ficha.close(); };
  const botoes = el('div');
  botoes.append(excluir, ' ', fechar);
  topo.append(nome, botoes);

  const faixa = el('div', 'aviso');
  faixa.id = 'f-aviso';
  faixa.hidden = true;
  faixa.setAttribute('role', 'alert');

  const vida = el('div', 'vida'); // as etapas até Cliente; encerrados ficam sem barra
  const etapas = estado.statuses.findIndex((s) => s.id === 'cliente') + 1;
  for (let i = 0; i < etapas; i++) vida.append(el('i', i <= indice && indice < etapas ? 'ok' : ''));
  const situacao = el('p');
  situacao.append(el('span', 'pill', rotuloStatus(lead.status)));
  if (lead.status === 'perdido' && lead.motivoPerda) situacao.append(' ', el('span', 'muted', `Motivo: ${MOTIVOS[lead.motivoPerda] ?? lead.motivoPerda}`));

  const acoes = el('div');
  acoesDaFicha[lead.status]?.(lead, acoes);

  ficha.replaceChildren(topo, faixa, vida, situacao, blocoDados(lead), ...(lead.status === 'criar' ? [] : [blocoLinks(lead)]), blocoConferencia(lead), ...(lead.analise ? [blocoAnalise(lead.analise)] : []),
    acoes, ...(lead.slug ? [] : [blocoPaginaExterna(lead)]), blocoStatus(lead), blocoNotas(lead), blocoHistorico(lead));
}

async function abrirFicha(id) {
  let lead;
  try { lead = (await api(`/api/leads/${id}`)).lead; }
  catch (erro) { aviso(erro.message); return; }
  renderFicha(lead);
  if (!$('#ficha').open) $('#ficha').showModal();
}

// Clicar fora da ficha, na sombra, fecha.
$('#ficha').addEventListener('click', (e) => { if (e.target === e.currentTarget) e.currentTarget.close(); });

Object.assign(window, { abrirFicha, acoesDaFicha, aplicarStatus });
