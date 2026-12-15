// Tela Captura de leads: escolhe a fonte, inicia a captura no servidor e acompanha o andamento.
// Tudo que vem do servidor (consulta, mensagens, opções do Lead Scraper) entra na página só como texto.
const FONTES = { maps: 'Google Maps', osm: 'Lead Scraper' };
const ETAPAS = { opening: 'Abrindo o Google Maps', searching: 'Buscando resultados', details: 'Coletando contatos', exporting: 'Salvando os contatos' };
const RAIO_MAX_KM = 25; // limite do Lead Scraper
let fonteAtual = 'maps', capturas = [], acompanhando = false, osmPronto = false, carregandoOsm = false;

const plural = (n, um, varios) => `${n} ${n === 1 ? um : varios}`;

function escolherFonte(fonte) {
  fonteAtual = fonte;
  $$('.fonte').forEach((b) => b.setAttribute('aria-pressed', String(b.dataset.f === fonte)));
  $('#cap-form').classList.toggle('osm', fonte === 'osm');
  $$('#cap-form [data-so]').forEach((d) => { d.hidden = d.dataset.so !== fonte; });
}

// Cidades e segmentos do Lead Scraper. Se a ponte falhar, só o Maps continua disponível.
async function carregarOsm() {
  if (osmPronto || carregandoOsm) return;
  carregandoOsm = true;
  const cartao = $('.fonte[data-f=osm]'), onde = $('#cap-osm-aviso');
  try {
    const { cidades, segmentos } = await api('/api/fontes/osm');
    if (![cidades, segmentos].every((l) => Array.isArray(l) && l.length)) throw new Error('O Lead Scraper não devolveu cidades e segmentos.');
    const opcoes = (lista) => lista.map((valor) => Object.assign(el('option', '', String(valor)), { value: String(valor) }));
    $('#cid-osm').replaceChildren(...opcoes(cidades));
    $('#seg-osm').replaceChildren(...opcoes(segmentos));
    cartao.disabled = false;
    osmPronto = true;
    aviso('', false, onde);
  } catch (erro) {
    cartao.disabled = true;
    if (fonteAtual === 'osm') escolherFonte('maps');
    aviso(`Lead Scraper indisponível. ${erro.message} A captura pelo Google Maps continua funcionando.`, false, onde);
  } finally { carregandoOsm = false; }
}

function pintarCapturas() {
  const quando = (iso) => new Date(iso).toLocaleString('pt-BR', { day: '2-digit', month: '2-digit', hour: '2-digit', minute: '2-digit', timeZone: 'America/Sao_Paulo' });
  if (!capturas.length) { $('#cap-tabela').replaceChildren(el('p', 'muted', 'Nenhuma captura ainda.')); return; }
  const tabela = el('table'), cabecalho = el('tr');
  cabecalho.append(...['Quando', 'Fonte', 'Busca', 'Novos', 'Repetidos'].map((t) => el('th', '', t)));
  tabela.append(cabecalho, ...capturas.slice(0, 20).map((c) => {
    const linha = el('tr');
    linha.append(...[quando(c.capturadoEm), FONTES[c.fonte] ?? c.fonte, c.consulta, String(c.novos), String(c.repetidos)].map((t) => el('td', '', t)));
    return linha;
  }));
  $('#cap-tabela').replaceChildren(tabela);
}

async function carregarCapturas() {
  try {
    const dados = await api('/api/capturas');
    capturas = dados.captures;
    if (dados.warnings?.length) aviso(dados.warnings.join(' '));
  } catch (erro) { aviso(erro.message); return; }
  pintarCapturas();
}

function mostrarAndamento(job, prefixo) {
  const alvo = $('#cap-estado');
  const detalhe = job.total ? `${job.collected} de ${job.total}` : job.found ? `${job.found} encontrados` : '';
  aviso(`${prefixo}${ETAPAS[job.stage] ?? 'Capturando'}${detalhe ? `: ${detalhe}` : '...'}`, true, alvo);
  if (job.total) {
    const trilho = el('span', 'trilho'), barra = el('i');
    barra.style.width = `${Math.min(100, (job.collected / job.total) * 100)}%`;
    trilho.append(barra);
    alvo.append(trilho);
  }
}

async function terminar(job) {
  await Promise.all([recarregar(), carregarCapturas()]);
  const alvo = $('#cap-estado');
  if (job.status === 'failed') return aviso(job.message, false, alvo);
  if (job.status !== 'completed' && job.status !== 'partial') return aviso('', false, alvo);
  const c = capturas.find((item) => item.id === job.captureId);
  const contagem = c ? `${plural(c.novos, 'novo', 'novos')} e ${plural(c.repetidos, 'repetido', 'repetidos')}` : plural(job.collected, 'lead lido', 'leads lidos');
  if (job.status === 'completed') return aviso(`Captura concluída: ${contagem}. Os novos estão em Avaliar.`, true, alvo);
  const motivo = job.message || (job.failures ? `${plural(job.failures, 'contato não pôde', 'contatos não puderam')} ser lido${job.failures === 1 ? '' : 's'}; o restante foi salvo.` : '');
  aviso(`Captura parcial: ${contagem}. ${motivo} Os novos estão em Avaliar.`, false, alvo);
}

// Consulta /api/job até a captura terminar. `prefixo` guarda o aviso de uma captura que já estava rodando.
async function acompanhar(prefixo = '') {
  if (acompanhando) return;
  acompanhando = true;
  $('#cap-iniciar').disabled = true;
  try {
    for (;;) {
      const job = await api('/api/job');
      if (job.status !== 'running') return await terminar(job);
      mostrarAndamento(job, prefixo);
      await new Promise((resolve) => setTimeout(resolve, 800));
    }
  } catch (erro) {
    aviso(erro.message, false, $('#cap-estado'));
  } finally {
    acompanhando = false;
    $('#cap-iniciar').disabled = false;
  }
}

async function iniciarCaptura() {
  const osm = fonteAtual === 'osm', alvo = $('#cap-estado');
  const segmento = (osm ? $('#seg-osm') : $('#seg')).value.trim(), cidade = (osm ? $('#cid-osm') : $('#cid')).value.trim();
  const limite = $('#lim').valueAsNumber, raioKm = $('#raio').valueAsNumber;
  const recusa = !segmento || !cidade ? 'Informe o segmento e a cidade.'
    : !Number.isInteger(limite) || limite < 1 || limite > 500 ? 'O limite deve ser um número inteiro de 1 a 500.'
      : osm && !(raioKm >= 0.2 && raioKm <= RAIO_MAX_KM) ? `O raio deve ficar entre 0,2 e ${RAIO_MAX_KM} km.` : '';
  if (recusa) return aviso(recusa, false, alvo);
  $('#cap-iniciar').disabled = true;
  try {
    await api('/api/capturas', { method: 'POST', body: { fonte: fonteAtual, segmento, cidade, limite, ...(osm ? { raioKm } : {}) } });
  } catch (erro) {
    aviso(erro.message, false, alvo);
    if (erro.status === 409) acompanhar('Já havia uma captura em andamento. '); // outra aba começou: espera ela terminar
    else $('#cap-iniciar').disabled = false;
    return;
  }
  acompanhar();
}

async function abrirCaptura() {
  carregarOsm();
  carregarCapturas();
  if (acompanhando) return;
  try { if ((await api('/api/job')).status === 'running') acompanhar(); } // a página foi recarregada no meio de uma captura
  catch (erro) { aviso(erro.message, false, $('#cap-estado')); }
}

$$('.fonte').forEach((b) => { b.onclick = () => escolherFonte(b.dataset.f); });
$('#cap-iniciar').onclick = iniciarCaptura;
$('#ir-captura').addEventListener('click', () => irPara('captura'));
['#ir-captura', 'aside button[data-t=captura]'].forEach((seletor) => $(seletor).addEventListener('click', abrirCaptura));
