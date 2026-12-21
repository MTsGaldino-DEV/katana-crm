// Ficha: acompanhamento de tarefas, publicação e envio das mensagens (Instagram e WhatsApp). Carregado sempre.
// Pergunta o andamento ao servidor de 2 em 2 segundos. `aoAtualizar` devolve false quando não há mais o que esperar.
function acompanharTarefa(ancora, lead, aoAtualizar) {
  const tick = async () => {
    if (!ancora.isConnected) return; // a ficha foi redesenhada ou fechada
    let situacao;
    try { situacao = await api(`/api/leads/${lead.id}/criacao`); } catch { return setTimeout(tick, 4000); }
    if (!ancora.isConnected) return;
    if (await aoAtualizar(situacao) !== false) setTimeout(tick, 2000);
  };
  setTimeout(tick, 300);
}

async function recarregarFicha(lead) {
  await recarregar();
  await abrirFicha(lead.id);
}

// Publicando: espera a fila terminar; o servidor muda o status para Enviar prospecção quando dá certo.
function acompanharPublicacao(lead, texto, botoes) {
  botoes.querySelectorAll('button').forEach((b) => { b.disabled = true; });
  texto.textContent = 'Publicando…';
  acompanharTarefa(texto, lead, async (s) => {
    if (s.estado === 'fila' || s.estado === 'rodando') { texto.textContent = `Publicando: ${s.progresso || 'na fila'}`; return true; }
    await recarregarFicha(lead); // pronto: a ficha já mostra Enviar; falhou: a ficha volta com o erro
    return false;
  });
}

// Envio e acompanhamento: a mensagem da vez, os links para mandar e o "Enviei" de cada canal.
// No Instagram o dono cola e envia. No WhatsApp também, a menos que ele conecte o número em Configurações: aí o botão envia.
const CANAIS = { instagram: 'Instagram', whatsapp: 'WhatsApp' };
function acaoDeEnvio(lead, container) {
  const bloco = el('div');
  container.append(bloco);
  api(`/api/leads/${lead.id}/mensagem`).then((m) => {
    if (lead.respondeuEm) bloco.append(el('p', '', `Respondeu no WhatsApp em ${new Date(lead.respondeuEm).toLocaleString('pt-BR')}. Veja o histórico abaixo.`));
    if (m.acao) bloco.append(el('p', 'muted', `Próxima ação: ${m.acao}`));
    const botoes = el('div', 'row'), estado = el('p', 'muted');
    if (m.precisaRenovar) { // a prévia expira em 7 dias: renova e publica antes de liberar o texto
      const renovar = el('button', 'btn red', 'Renovar e publicar');
      renovar.onclick = async () => {
        aviso('');
        try { await api(`/api/leads/${lead.id}/publicar`, { method: 'POST', body: {} }); acompanharPublicacao(lead, estado, botoes); }
        catch (e) { aviso(e.message); }
      };
      botoes.append(renovar);
      bloco.append(el('p', '', 'A prévia foi criada em outro dia. Renove e publique antes de mandar a apresentação.'), botoes, estado);
      return;
    }
    const texto = Object.assign(el('textarea'), { value: m.texto, readOnly: true, rows: 6 });
    texto.setAttribute('aria-label', 'Mensagem pronta');
    const links = el('div', 'row'), enviei = el('div', 'row');
    for (const canal of ['instagram', 'whatsapp']) {
      const abrir = m[canal] && linkSeguro(canal === 'instagram' ? 'Abrir o Instagram (copia a mensagem)' : 'Abrir o WhatsApp', m[canal]);
      if (abrir) {
        abrir.className = 'btn';
        abrir.dataset.canal = canal;
        if (canal === 'instagram') abrir.addEventListener('click', () => navigator.clipboard?.writeText(m.texto).catch(() => aviso('Não consegui copiar: selecione o texto e copie.')));
        links.append(abrir);
      }
      const feito = el('button', 'btn red', `Enviei pelo ${CANAIS[canal]}`);
      feito.onclick = async () => {
        aviso('');
        try { await api(`/api/leads/${lead.id}/enviei`, { method: 'POST', body: { tipo: m.tipo, canal } }); await recarregarFicha(lead); }
        catch (e) { aviso(e.message); }
      };
      enviei.append(feito);
    }
    if (m.whatsappAutomatico) { // WhatsApp conectado em Configurações: o sistema manda e já anota
      const mandar = el('button', 'btn red', 'Enviar pelo WhatsApp conectado');
      mandar.onclick = async () => {
        aviso('');
        mandar.disabled = true;
        try { await api(`/api/leads/${lead.id}/enviar-whatsapp`, { method: 'POST', body: { tipo: m.tipo } }); await recarregarFicha(lead); }
        catch (e) { aviso(e.message); mandar.disabled = false; }
      };
      enviei.prepend(mandar);
    }
    bloco.append(texto, links, enviei);
  }, (e) => bloco.append(el('p', 'muted', e.message)));
}
for (const status of ['enviar', 'abordado', 'apresentado', 'preco', 'aceitou']) acoesDaFicha[status] = acaoDeEnvio;

// Cancelado: se a página ainda está no ar, oferece refazer o site sem ela.
acoesDaFicha.cancelado = (lead, container) => {
  if (!lead.publicUrl) return;
  const botao = el('button', 'btn', 'Tirar a página do ar'), estado = el('p', 'muted');
  botao.onclick = async () => {
    botao.disabled = true;
    aviso('');
    try {
      await api('/api/republicar', { method: 'POST', body: {} });
      estado.textContent = 'Republicando o site sem a página…';
      const espera = async () => {
        if (!estado.isConnected) return;
        const s = await api('/api/republicar').catch(() => ({ estado: 'rodando' }));
        if (s.estado === 'falhou') { estado.textContent = `A republicação falhou: ${s.erro}`; botao.disabled = false; }
        else if (s.estado === 'pronto') estado.textContent = 'Pronto: a página saiu do ar.';
        else setTimeout(espera, 2000);
      };
      setTimeout(espera, 1000);
    } catch (e) { aviso(e.message); botao.disabled = false; }
  };
  const linha = el('div', 'row');
  linha.append(botao);
  container.append(linha, estado);
};

// Preparar: a página é feita por fora; quando estiver pronta, vai para Subir na vercel.
acoesDaFicha.criar = (lead, container) => {
  if (lead.publicUrl) return acoesDaFicha.subir(lead, container);
  const subir = el('button', 'btn red', 'Subir na vercel'), linha = el('div', 'row');
  subir.onclick = () => aplicarStatus(lead, 'subir');
  linha.append(subir);
  container.append(linha);
};

// Subir na vercel: depois de subir, cole o link (bloco da ficha) e siga para Enviar prospecção.
acoesDaFicha.subir = (lead, container) => {
  if (!lead.publicUrl) container.append(el('p', 'muted', 'Suba a página na Vercel e cole o link abaixo para ele entrar na mensagem.'));
  const pronto = el('button', 'btn red', 'Pronto para enviar'), linha = el('div', 'row');
  pronto.onclick = () => aplicarStatus(lead, 'enviar');
  linha.append(pronto);
  container.append(linha);
};
