// Ações da ficha nos status de criação: questionário (Criar biolink), andamento (Criando) e revisão (Revisar).
// Tudo que vem do servidor entra por textContent; o quadro da prévia só abre endereços http locais.
const rotuloCampo = (texto, campo, id) => {
  const rotulo = el('label', '', texto);
  rotulo.htmlFor = campo.id = id;
  return [rotulo, campo];
};
const campoTexto = (valor, maxlength = 300) => Object.assign(el('input'), { value: valor ?? '', maxLength: maxlength });

// O servidor só aceita letras, números, ponto, hífen e sublinhado: "vídeo hernandes.mp4" vira "video-hernandes.mp4".
const nomeSeguro = (nome) => {
  const [, base, ext] = nome.normalize('NFD').replace(/\p{M}/gu, '').match(/^(.*?)(\.[^.]*)?$/);
  return (base.replace(/[^\w-]+/g, '-').replace(/^[-_]+|-+$/g, '').slice(0, 80) || 'arquivo') + (ext ?? '').toLowerCase();
};

async function enviarAnexo(lead, arquivo) {
  let resposta;
  try { resposta = await fetch(`/api/leads/${lead.id}/anexos/${encodeURIComponent(nomeSeguro(arquivo.name))}`, { method: 'PUT', body: arquivo }); }
  catch { throw new Error('Não foi possível falar com o Katana. Confira se ele está aberto.'); }
  const dados = await resposta.json().catch(() => null);
  if (!resposta.ok) throw new Error(`${arquivo.name}: ${dados?.error || 'não foi possível enviar.'}`);
  return dados.anexos;
}

acoesDaFicha.criar = (lead, container) => {
  const nome = campoTexto(lead.nome, 120), endereco = campoTexto(lead.endereco), telefone = campoTexto(lead.telefone, 40);
  const maps = campoTexto(lead.linkMaps, 2000), instagram = campoTexto(lead.instagram, 300);
  instagram.placeholder = '@usuario ou endereço do perfil';
  const links = el('div'), anexos = el('input'), listaAnexos = el('p', 'muted');
  const novoLink = (valor = '') => {
    const campo = Object.assign(campoTexto(valor, 2000), { className: 'q-link', placeholder: 'https://…' });
    campo.setAttribute('aria-label', 'Outro link');
    links.append(campo);
    return campo;
  };
  (lead.links ?? []).forEach((l) => novoLink(l));
  const acrescentar = el('button', 'btn', 'Acrescentar link');
  acrescentar.onclick = () => novoLink().focus();

  Object.assign(anexos, { type: 'file', multiple: true, accept: '.jpg,.jpeg,.png,.webp,.mp4,.mov' });
  const mostrarAnexos = (lista) => { listaAnexos.textContent = lista.length ? `Anexados: ${lista.map((a) => a.nome).join(', ')}` : 'Nenhum arquivo anexado.'; };
  api(`/api/leads/${lead.id}/anexos`).then((r) => mostrarAnexos(r.anexos), () => {});
  anexos.onchange = async () => {
    aviso('');
    for (const arquivo of anexos.files) {
      listaAnexos.textContent = `Enviando ${arquivo.name}…`;
      try { mostrarAnexos(await enviarAnexo(lead, arquivo)); } catch (erro) { aviso(erro.message); }
    }
    anexos.value = '';
  };

  const criar = el('button', 'btn red', 'Criar biolink');
  criar.onclick = async () => {
    criar.disabled = true;
    aviso('');
    try {
      await api(`/api/leads/${lead.id}/criar`, { method: 'POST', body: {
        nome: nome.value, endereco: endereco.value, telefone: telefone.value, linkMaps: maps.value, instagram: instagram.value,
        links: $$('#ficha .q-link').map((c) => c.value.trim()).filter(Boolean),
      } });
      await recarregar();
      await abrirFicha(lead.id);
    } catch (erro) { aviso(erro.message); criar.disabled = false; }
  };

  const intro = el('p', 'muted', 'Confira os dados e cole os links. Serviços, preços, logo, fotos e vídeos são buscados pelo sistema; o que não for achado fica fora da página.');
  const linhaLinks = el('div', 'row');
  linhaLinks.append(acrescentar);
  const linhaCriar = el('div', 'row');
  linhaCriar.append(criar);
  container.append(intro,
    ...rotuloCampo('Nome', nome, 'q-nome'), ...rotuloCampo('Endereço', endereco, 'q-endereco'), ...rotuloCampo('Telefone', telefone, 'q-telefone'),
    ...rotuloCampo('Link do Google Maps', maps, 'q-maps'), ...rotuloCampo('Instagram', instagram, 'q-instagram'),
    el('label', '', 'Outros links (site, agenda, TikTok…)'), links, linhaLinks,
    ...rotuloCampo('Anexos opcionais (fotos e vídeos)', anexos, 'q-anexos'), listaAnexos, linhaCriar);
};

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

acoesDaFicha.criando = (lead, container) => {
  const texto = el('p', '', 'Na fila…'), erro = el('p', 'aviso'), botoes = el('div', 'row');
  erro.hidden = true;
  container.append(texto, erro, botoes);

  // Falha, ou tarefa que sumiu: o dono tenta de novo (se houver o que repetir) ou volta ao questionário.
  const mostrarFalha = (mensagem, detalhe, podeRepetir) => {
    texto.textContent = mensagem;
    erro.textContent = detalhe ?? '';
    erro.hidden = !detalhe;
    const voltar = el('button', 'btn', 'Voltar ao questionário');
    voltar.onclick = async () => {
      try { await api(`/api/leads/${lead.id}/descartar-pagina`, { method: 'POST', body: {} }); await recarregarFicha(lead); }
      catch (e) { aviso(e.message); }
    };
    botoes.replaceChildren(voltar);
    if (podeRepetir) {
      const outraVez = el('button', 'btn red', 'Tentar de novo');
      outraVez.onclick = async () => {
        outraVez.disabled = true;
        try { await api(`/api/leads/${lead.id}/tentar`, { method: 'POST', body: {} }); await recarregarFicha(lead); }
        catch (e) { aviso(e.message); outraVez.disabled = false; }
      };
      botoes.prepend(outraVez);
    }
  };

  acompanharTarefa(texto, lead, async (s) => {
    if (s.estado === 'falhou') { mostrarFalha('A criação não terminou.', s.erro, true); return false; }
    if (s.estado === 'pronto' || s.estado === null) {
      const { lead: atual } = await api(`/api/leads/${lead.id}`);
      if (atual.status !== 'criando') { await recarregarFicha(lead); return false; }
      mostrarFalha('Não há criação em andamento para este lead.', '', false);
      return false;
    }
    texto.textContent = `${s.tipo === 'ajustar' ? 'Ajustando a página' : 'Criando o biolink'}: ${s.progresso || 'na fila'}`;
    return true;
  });
};

const listaDeTextos = (titulo, itens) => {
  const bloco = el('div'), ul = el('ul');
  ul.append(...itens.map((i) => el('li', '', i)));
  bloco.append(el('label', '', titulo), ul);
  return bloco;
};

acoesDaFicha.revisar = (lead, container) => {
  const quadro = el('div'), pedido = el('textarea'), estadoEnvio = el('p', 'muted'), botoes = el('div', 'row');
  const publicar = el('button', 'btn red', 'Publicar'), ajustar = el('button', 'btn', 'Pedir ajuste'), descartar = el('button', 'btn', 'Descartar página');

  api(`/api/leads/${lead.id}/criacao`).then((s) => {
    const url = /^http:\/\/127\.0\.0\.1:\d+\//.test(s.previaUrl ?? '') ? s.previaUrl : null;
    if (url) {
      const moldura = el('iframe', 'previa'), abrir = el('p');
      Object.assign(moldura, { src: url, title: `Prévia de ${lead.nome ?? 'barbearia'}`, loading: 'lazy', referrerPolicy: 'no-referrer' });
      moldura.setAttribute('sandbox', 'allow-scripts allow-same-origin allow-popups');
      abrir.append(linkSeguro('Abrir a prévia em outra aba', url));
      quadro.append(moldura, abrir);
    } else quadro.append(el('p', 'aviso', 'A página não foi encontrada na pasta de saída. Peça um ajuste ou descarte e crie de novo.'));
    if (s.erro && s.tipo === 'ajustar') quadro.append(el('p', 'aviso', `O último ajuste falhou e a página anterior foi mantida: ${s.erro}`));
    if (s.erro && s.tipo === 'publicar') quadro.append(el('p', 'aviso', `A publicação falhou: ${s.erro}`));
    if (s.naoAchado.length) quadro.append(listaDeTextos('Não foi achado (ficou fora da página)', s.naoAchado));
    if (s.suposto.length) quadro.append(listaDeTextos('Foi suposto (confira)', s.suposto));
    if (['fila', 'rodando'].includes(s.estado) && s.tipo === 'publicar') acompanharPublicacao(lead, estadoEnvio, botoes);
  }, (e) => aviso(e.message));

  publicar.onclick = async () => {
    aviso('');
    try {
      await api(`/api/leads/${lead.id}/publicar`, { method: 'POST', body: {} });
      acompanharPublicacao(lead, estadoEnvio, botoes);
    } catch (e) { aviso(e.message); }
  };
  ajustar.onclick = async () => {
    aviso('');
    try { await api(`/api/leads/${lead.id}/ajustar`, { method: 'POST', body: { texto: pedido.value } }); await recarregarFicha(lead); }
    catch (e) { aviso(e.message); }
  };
  descartar.onclick = async () => {
    if (!confirm('Descartar esta página e voltar ao questionário? A página fica guardada na pasta de trabalho.')) return;
    try { await api(`/api/leads/${lead.id}/descartar-pagina`, { method: 'POST', body: {} }); await recarregarFicha(lead); }
    catch (e) { aviso(e.message); }
  };
  pedido.maxLength = 1000;
  pedido.rows = 3;
  pedido.placeholder = 'O que mudar na página?';
  botoes.append(publicar, ajustar, descartar);
  container.append(quadro, estadoEnvio, botoes, ...rotuloCampo('Pedir ajuste', pedido, 'q-ajuste'));
};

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
