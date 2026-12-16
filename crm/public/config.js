// Tela Configurações: integrações, preços e contas do dono, modelos de mensagem.
// Preços aparecem em reais na tela e viajam como centavos inteiros.
const NOMES_MENSAGEM = {
  abertura: 'Abertura', apresentacao: 'Apresentação', antesPreco: 'Antes do preço', preco: 'Preço',
  fechamento: 'Fechamento', follow2: 'Follow-up do 2º dia', follow5: 'Follow-up do 5º dia', follow7: 'Follow-up do 7º dia',
};
const CAMPOS_TEXTO = ['instagram', 'whatsapp', 'projetoPages', 'enderecoPublicado'];

const emReais = (cents) => (Number.isInteger(cents / 100) ? String(cents / 100) : (cents / 100).toFixed(2).replace('.', ','));

// "197", "29,90", "R$ 1.234,50" ou "29.90". Devolve centavos inteiros, ou null se não for um valor positivo.
function emCentavos(texto) {
  let limpo = texto.replace(/R\$|\s/g, '');
  if (limpo.includes(',')) limpo = limpo.replace(/\./g, '').replace(',', '.');
  if (!/^\d+(\.\d{1,2})?$/.test(limpo)) return null;
  const cents = Math.round(Number(limpo) * 100);
  return cents > 0 ? cents : null;
}

function pintarConfig(config) {
  $('#cfg-entrada').value = emReais(config.entradaCents);
  $('#cfg-mensalidade').value = emReais(config.mensalidadeCents);
  CAMPOS_TEXTO.forEach((campo) => { $(`#cfg-${campo}`).value = config[campo] ?? ''; });
  $('#msg-lista').replaceChildren(...Object.entries(config.mensagens).flatMap(([nome, texto]) => {
    const rotulo = el('label', '', NOMES_MENSAGEM[nome] ?? nome), campo = el('textarea');
    rotulo.htmlFor = campo.id = `msg-${nome}`;
    campo.dataset.nome = nome;
    campo.rows = texto.length > 90 ? 5 : 3;
    campo.maxLength = 5000;
    campo.value = texto;
    return [rotulo, campo];
  }));
}

async function carregarConfig() {
  try { pintarConfig((await api('/api/config')).config); }
  catch (erro) { aviso(erro.message, false, $('#cfg-aviso')); }
}

async function salvarConfig(patch) {
  const alvo = $('#cfg-aviso');
  try {
    const { config } = await api('/api/config', { method: 'PUT', body: patch });
    pintarConfig(config);
    instagramDoDono = config.instagram ?? '';
    pintarMenu();
    aviso('Alterações salvas.', true, alvo);
  } catch (erro) { aviso(erro.message, false, alvo); }
}

$$('#abas button').forEach((botao) => {
  botao.onclick = () => {
    $$('#abas button').forEach((b) => b.setAttribute('aria-pressed', String(b === botao)));
    $$('[data-aba]').forEach((aba) => { aba.hidden = aba.dataset.aba !== botao.dataset.a; });
    aviso('', false, $('#cfg-aviso'));
  };
});

$('#cfg-salvar-precos').onclick = () => {
  const entradaCents = emCentavos($('#cfg-entrada').value), mensalidadeCents = emCentavos($('#cfg-mensalidade').value);
  if (!entradaCents || !mensalidadeCents) return aviso('Informe os preços em reais, como 197 ou 29,90.', false, $('#cfg-aviso'));
  salvarConfig({ entradaCents, mensalidadeCents, ...Object.fromEntries(CAMPOS_TEXTO.map((campo) => [campo, $(`#cfg-${campo}`).value.trim()])) });
};
$('#cfg-salvar-msgs').onclick = () => salvarConfig({ mensagens: Object.fromEntries($$('#msg-lista textarea').map((t) => [t.dataset.nome, t.value])) });
$('aside button[data-t=config]').addEventListener('click', carregarConfig);

// Integrações: o Instagram abre uma janela do navegador para o dono entrar; a tela só mostra o estado.
let esperaInstagram = null;
async function carregarIntegracoes() {
  clearTimeout(esperaInstagram);
  let ig;
  try { ig = (await api('/api/integracoes')).instagram; } catch (erro) { $('#ig-estado').textContent = erro.message; return; }
  const botao = $('#ig-conectar');
  botao.disabled = ig.conectando;
  botao.textContent = ig.conectado ? 'Reconectar' : 'Conectar';
  $('#ig-estado').textContent = ig.conectando ? 'Aguardando o login na janela que abriu…'
    : ig.erro ? `Não conectou: ${ig.erro}`
    : ig.conectado ? `Conectado${ig.conectadoEm ? ` em ${new Date(ig.conectadoEm).toLocaleString('pt-BR')}` : ''}.` : 'Não conectado.';
  if (ig.conectando) esperaInstagram = setTimeout(carregarIntegracoes, 2000);
}
$('#ig-conectar').onclick = async () => {
  try { await api('/api/integracoes/instagram/conectar', { method: 'POST', body: {} }); }
  catch (erro) { aviso(erro.message, false, $('#cfg-aviso')); }
  carregarIntegracoes();
};
$('aside button[data-t=config]').addEventListener('click', carregarIntegracoes);
