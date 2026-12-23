// Servidor do CRM: API em JSON, telas de public/ e a fonte Mokoto. Só escuta em 127.0.0.1.
// Base: server.cjs do MTsGaldino-SuperCRM (Host/Origin/Content-Type, corpo com limite, captura em segundo plano).
const http = require('node:http');
const fs = require('node:fs/promises');
const os = require('node:os');
const path = require('node:path');
const { createWriteStream } = require('node:fs');
const { pipeline } = require('node:stream/promises');
const { Transform } = require('node:stream');
const { conferirLead } = require('./lib/conferencia.cjs');
const { perfilGoogleDir, contasGoogle, atualizarContasGoogle } = require('./lib/google.cjs');
const { createStore, instagramDe } = require('./lib/store.cjs');
const { createConfig } = require('./lib/config.cjs');
const { carregarEnv, credenciais, criarSupabase } = require('./lib/env.cjs');
const { criarBanco } = require('./lib/banco.cjs');
const { tarefasDeHoje, dataSP, preencher, reais, linkWhatsapp, linkMensagem, followupDevido } = require('./lib/hoje.cjs');
const { STATUSES, MOTIVOS } = require('./lib/status.cjs');
const { createQueue } = require('./lib/queue.cjs');
const { createCreator } = require('./lib/creator.cjs');
const { createInstagram, handleDe } = require('./lib/instagram.cjs');
const { createWhatsapp, chaveDoTelefone } = require('./lib/whatsapp.cjs');
const { tipoDeTelefone } = require('./lib/phone.cjs');
const site = require('./lib/site.cjs');

const CSP = "default-src 'self'; style-src 'self' https://fonts.googleapis.com; font-src 'self' https://fonts.gstatic.com; " +
  "img-src 'self' data:; frame-src http://127.0.0.1:3201; base-uri 'none'; frame-ancestors 'none'";
const TIPOS = {
  '.html': 'text/html; charset=utf-8', '.css': 'text/css; charset=utf-8', '.js': 'text/javascript; charset=utf-8',
  '.svg': 'image/svg+xml', '.png': 'image/png', '.ico': 'image/x-icon', '.json': 'application/json',
  '.ttf': 'font/ttf', '.otf': 'font/otf', '.woff2': 'font/woff2',
};
const PASTA_PUBLIC = path.join(__dirname, 'public');
const PASTA_FONTES = path.join(__dirname, '..', 'docs', 'design', 'fonts');
const ID_LEAD = /^[a-f0-9]{64}$/;
const LIMITE_CORPO = 131072; // PATCH de lead e PUT de configuração (observações chegam a 20.000 caracteres)
const LIMITE_CORPO_CAPTURA = 4096;
const LIMITE_ANEXO = 200 * 1024 * 1024;
const MAX_ANEXOS = 60;
const PORTA_PREVIAS = 3201;
// Um nome só, com extensão de imagem ou vídeo; os nomes que o sistema gera (link-, folha-, shot) ficam de fora.
const nomeDeAnexo = (nome) => typeof nome === 'string' && nome.length <= 100 && /^[A-Za-z0-9][\w.-]*\.(jpe?g|png|webp|mp4|mov)$/i.test(nome) &&
  !nome.includes('..') && !/^(link-|folha-|shot)/i.test(nome);
const enderecoWeb = (v) => { try { return /^https?:$/.test(new URL(v).protocol) && v.length <= 2000; } catch { return false; } };
const textoLivre = (v, max) => typeof v === 'string' && v.length <= max && !/[\u0000-\u0008\u000b\u000c\u000e-\u001f]/.test(v);

const fail = (status, message) => Object.assign(new Error(message), { status });
const objeto = (v) => Boolean(v) && typeof v === 'object' && !Array.isArray(v);
const textoCurto = (v) => typeof v === 'string' && v.trim().length > 0 && v.trim().length <= 100 && !/[\u0000-\u001f]/.test(v);

function createServer({
  banco, dataDir = path.join(__dirname, 'data'), raiz = path.join(__dirname, '..'), capturarMaps, osm, instagram, criador, limiteAnexo = LIMITE_ANEXO, publicacao, conferencia = conferirLead, whatsapp,
} = {}) {
  banco ??= criarBanco(criarSupabase());
  const config = createConfig(banco);
  const store = createStore(banco, {
    precos: async () => { const { entradaCents, mensalidadeCents } = await config.read(); return { entradaCents, mensalidadeCents }; },
  });
  // O Playwright só é carregado quando uma captura real é pedida.
  capturarMaps ??= (consulta, opcoes) => require('./scripts/capture-google-maps.cjs').captureLeads(consulta, {
    ...opcoes, keepBrowserOpen: false, outputDir: path.join(dataDir, 'maps-bruto'), perfilDir: perfilGoogleDir(),
  });
  let job = { status: 'idle', stage: '', found: 0, collected: 0, total: 0 };

  // Criação do biolink: fila única, o Claude em segundo plano e a sessão do Instagram do dono.
  instagram ??= createInstagram({ dir: path.join(process.env.LOCALAPPDATA ?? os.homedir(), 'prospec-crm', 'instagram') });
  whatsapp ??= createWhatsapp({ dir: path.join(process.env.LOCALAPPDATA ?? os.homedir(), 'prospec-crm', 'whatsapp') });
  const dirAnexos = path.join(dataDir, 'anexos');
  criador = typeof criador === 'function' ? criador({ store, raiz }) : criador ?? createCreator({ raiz, store, instagram, anexosDir: dirAnexos });
  const fila = createQueue(dataDir, {
    criar: (...a) => criador.criar(...a), ajustar: (...a) => criador.ajustar(...a), publicar: (...a) => publicarSite(...a),
  });
  let conexao = { conectando: false, erro: null };

  async function lerCorpo(req, limite) {
    if (req.headers['content-type']?.split(';')[0].trim() !== 'application/json') throw fail(415, 'Envie os dados em JSON.');
    const pedacos = [];
    let bytes = 0;
    for await (const pedaco of req) {
      bytes += pedaco.length;
      if (bytes > limite) throw fail(413, 'A solicitação excede o tamanho permitido.');
      pedacos.push(pedaco);
    }
    try { return JSON.parse(Buffer.concat(pedacos).toString('utf8')); } catch { throw fail(400, 'Dados inválidos: envie um JSON válido.'); }
  }

  async function inicio() {
    const { leads } = await store.listLeads();
    const porStatus = Object.fromEntries(STATUSES.map((s) => [s.id, leads.filter((l) => l.status === s.id).length]));
    const clientes = leads.filter((l) => l.status === 'cliente');
    const hoje = dataSP(new Date().toISOString()), mes = hoje.slice(0, 7);
    const mesAnterior = dataSP(new Date(Date.parse(`${mes}-01`) - 86400000).toISOString()).slice(0, 7);
    const porSemana = Array(8).fill(0); // o último é a semana que termina hoje; cada semana são 7 dias
    const diaDe = (iso) => { try { return dataSP(iso); } catch { return ''; } }; // data de captura ruim não derruba o Início
    for (const lead of leads) {
      const semanasAtras = Math.floor((Date.parse(hoje) - Date.parse(diaDe(lead.capturadoEm))) / 86400000 / 7);
      if (semanasAtras >= 0 && semanasAtras < 8) porSemana[7 - semanasAtras]++;
    }
    const captadosEm = (referencia) => leads.filter((l) => diaDe(l.capturadoEm).startsWith(referencia)).length;
    return {
      leads: leads.length, previas: leads.filter((l) => l.publicUrl).length, clientes: clientes.length,
      receitaCents: clientes.reduce((soma, l) => soma + (l.mensalidadeCents ?? 0), 0),
      entradaCents: clientes.reduce((soma, l) => soma + (l.entradaCents ?? 0), 0),
      comWhatsapp: leads.filter((l) => l.telefoneTipo === 'celular').length,
      captados: { mes: captadosEm(mes), anterior: captadosEm(mesAnterior) }, porSemana,
      porStatus, hoje: tarefasDeHoje(leads, hoje),
    };
  }

  // Só o dono dispara, pelo clique: o clique é a autorização para ler aquele site. O retorno é texto da internet.
  async function analisarLead(id) {
    if (!osm) throw fail(400, 'A análise do site não está disponível neste servidor.');
    const lead = await store.getLead(id);
    if (!/^https?:\/\//i.test(lead.site ?? '')) throw fail(400, 'Este lead não tem site para analisar.');
    const r = await osm.analisarSite(lead);
    const texto = (v, max) => (typeof v === 'string' ? v.replace(/[\u0000-\u001f\u007f]/g, ' ').trim().slice(0, max) : '');
    const link = (v) => (/^https?:\/\//i.test(v ?? '') ? texto(v, 2000) : '');
    const analise = {
      resumo: texto(r.resumo, 500), whatsapp: link(r.whatsapp) || null, analisadoEm: new Date().toISOString(),
      observacoes: (Array.isArray(r.observacoes) ? r.observacoes : []).filter((o) => typeof o === 'string').map((o) => texto(o, 300)).filter(Boolean).slice(0, 10),
    };
    const instagram = link(r.instagram), telefone = texto(r.telefone, 40);
    return store.update(id, (registro) => {
      registro.analise = analise;
      // Só preenche o que falta no que está gravado agora (outro PC pode ter preenchido durante a análise).
      if (!(registro.instagram || instagramDe(registro.site)) && instagram) registro.instagram = instagram;
      if (!registro.telefone && telefone) registro.telefone = telefone;
      registro.historico.push({ em: analise.analisadoEm, tipo: 'analise', texto: 'Site analisado.' });
    });
  }

  // Conferência: abre o site do lead, procura o Instagram e confere o telefone. Só preenche o que falta.
  async function conferirDoLead(id) {
    const lead = await store.getLead(id);
    const resultado = await conferencia(lead);
    return store.update(id, (registro) => {
      registro.conferencia = resultado;
      const temInstagram = registro.instagram || instagramDe(registro.site); // o gravado agora, não o lido antes
      if (!temInstagram && resultado.instagram?.estado === 'achado_no_site') registro.instagram = resultado.instagram.url;
      registro.historico.push({ em: resultado.conferidoEm, tipo: 'conferencia', texto: 'Lead conferido.' });
    });
  }

  // Fila em segundo plano: um lead por vez; o erro de um não para os outros.
  let rodada = { status: 'idle', feitos: 0, total: 0 };
  async function conferirTodos() {
    if (rodada.status === 'running') throw fail(409, 'A conferência já está rodando.');
    const pendentes = (await store.listLeads()).leads.filter((lead) => !lead.conferencia);
    rodada = { status: 'running', feitos: 0, total: pendentes.length };
    (async () => {
      for (const lead of pendentes) {
        try { await conferirDoLead(lead.id); } catch (erro) { console.error(`Falha ao conferir ${lead.nome}:`, erro.message); }
        rodada.feitos++;
      }
      rodada.status = 'completed';
    })().catch(() => { rodada.status = 'failed'; });
    return { ...rodada };
  }

  async function exigirLead(id) {
    if (!ID_LEAD.test(id)) throw fail(404, 'Lead não encontrado.');
    return store.getLead(id);
  }

  async function listarAnexos(id) {
    const arquivos = await fs.readdir(path.join(dirAnexos, id)).catch(() => []);
    return Promise.all(arquivos.filter(nomeDeAnexo).map(async (nome) => ({ nome, bytes: (await fs.stat(path.join(dirAnexos, id, nome))).size })));
  }

  // O corpo é o arquivo. Grava num temporário e só renomeia se coube no limite.
  async function receberAnexo(req, id, nome) {
    if (!nomeDeAnexo(nome)) throw fail(400, 'Nome de arquivo inválido: use só o nome, com extensão jpg, jpeg, png, webp, mp4 ou mov.');
    await exigirLead(id);
    const tamanho = Number(req.headers['content-length']);
    if (!Number.isInteger(tamanho) || tamanho <= 0) throw fail(411, 'Envie o arquivo com o tamanho informado.');
    if (tamanho > limiteAnexo) throw fail(413, 'O arquivo passa do limite de 200 MB.');
    if ((await listarAnexos(id)).filter((a) => a.nome !== nome).length >= MAX_ANEXOS) throw fail(400, `No máximo ${MAX_ANEXOS} anexos por lead.`);
    const pasta = path.join(dirAnexos, id);
    await fs.mkdir(pasta, { recursive: true });
    const temporario = path.join(pasta, `${nome}.${process.pid}.tmp`);
    let bytes = 0;
    const limite = new Transform({
      transform(pedaco, _, ok) {
        bytes += pedaco.length;
        ok(bytes > limiteAnexo ? fail(413, 'O arquivo passa do limite de 200 MB.') : null, pedaco);
      },
    });
    try {
      await pipeline(req, limite, createWriteStream(temporario));
      await fs.rename(temporario, path.join(pasta, nome));
    } finally { await fs.rm(temporario, { force: true }); }
  }

  // Respostas do questionário. O Instagram e os links viram caminho de pasta e pedido de rede: validados aqui.
  function respostasDoQuestionario(corpo) {
    const campos = ['nome', 'endereco', 'telefone', 'linkMaps', 'instagram', 'links'];
    if (!objeto(corpo) || Object.keys(corpo).some((c) => !campos.includes(c))) throw fail(400, 'Questionário inválido.');
    const { nome, endereco = '', telefone = '', linkMaps = '', instagram: ig = '', links = [] } = corpo;
    if (typeof nome !== 'string' || !nome.trim() || !textoLivre(nome, 120)) throw fail(400, 'Informe o nome da barbearia.');
    if (![endereco, telefone].every((v) => textoLivre(v, 300))) throw fail(400, 'Endereço ou telefone inválido.');
    if (linkMaps && !enderecoWeb(linkMaps)) throw fail(400, 'O link do Maps deve começar com http:// ou https://.');
    if (!Array.isArray(links) || links.length > 20 || !links.every(enderecoWeb)) throw fail(400, 'Os links devem começar com http:// ou https:// (até 20).');
    if (!textoLivre(ig, 300)) throw fail(400, 'Instagram inválido.');
    if (ig.trim() && !handleDe(ig)) throw fail(400, 'Instagram inválido: use o @ ou o endereço do perfil.');
    return { nome: nome.trim(), endereco: endereco.trim(), telefone: telefone.trim(), linkMaps: linkMaps.trim(), instagram: ig.trim(), links: links.map((l) => l.trim()) };
  }

  // Põe o lead em Criando e na fila; se a fila recusar, o lead volta ao status de antes.
  async function iniciarTarefa(id, tipo, dados, anterior) {
    await store.setStatus(id, 'criando', { sistema: true });
    try { await fila.enfileirar(tipo, id, dados); }
    catch (erro) { await store.setStatus(id, anterior, { sistema: true }); throw erro; }
  }

  async function criarBiolink(id, corpo) {
    const lead = await exigirLead(id);
    if (lead.status !== 'criar') throw fail(400, 'Este lead não está em Criar biolink.');
    const dados = respostasDoQuestionario(corpo);
    if (!dados.instagram && !(await listarAnexos(id)).length) throw fail(400, 'Informe o Instagram ou anexe fotos da barbearia.');
    site.slugDe(dados.instagram, dados.nome); // recusa nome sem letras
    const { nome, endereco, telefone, linkMaps, instagram: ig, links } = dados;
    await store.patchLead(id, { dados: { nome, endereco, telefone, linkMaps, instagram: ig, links } });
    await iniciarTarefa(id, 'criar', dados, 'criar');
  }

  async function situacaoDaCriacao(id) {
    const lead = await exigirLead(id);
    const item = fila.situacao(id);
    const pronta = lead.slug && await fs.access(path.join(raiz, 'out', `${lead.slug}.html`)).then(() => true, () => false);
    return {
      estado: item?.estado ?? (pronta ? 'pronto' : null), tipo: item?.tipo ?? null, progresso: item?.progresso ?? '', erro: item?.erro ?? null,
      naoAchado: lead.naoAchado ?? [], suposto: lead.suposto ?? [], slug: lead.slug ?? null,
      previaUrl: pronta ? `http://127.0.0.1:${PORTA_PREVIAS}/${lead.slug}` : null,
    };
  }

  async function ajustarBiolink(id, corpo) {
    const lead = await exigirLead(id);
    if (lead.status !== 'revisar' || !lead.slug) throw fail(400, 'Só dá para pedir ajuste de uma página em Revisar.');
    if (!objeto(corpo) || typeof corpo.texto !== 'string' || !corpo.texto.trim() || !textoLivre(corpo.texto, 1000)) throw fail(400, 'Descreva o ajuste em até 1.000 caracteres.');
    await iniciarTarefa(id, 'ajustar', { texto: corpo.texto.trim() }, 'revisar');
  }

  async function tentarDeNovo(id) {
    const lead = await exigirLead(id);
    if (fila.situacao(id)?.estado !== 'falhou') throw fail(409, 'Só dá para tentar de novo o que falhou.');
    if (lead.status !== 'criando') await store.setStatus(id, 'criando', { sistema: true });
    await fila.tentarDeNovo(id);
  }

  // Tira a página do caminho (arquivada, não apagada) e volta ao questionário.
  async function descartarPagina(id) {
    const lead = await exigirLead(id);
    const item = fila.situacao(id);
    if (['fila', 'rodando'].includes(item?.estado)) throw fail(409, 'A criação está em andamento. Espere terminar.');
    const falhou = lead.status === 'criando' && item?.estado === 'falhou';
    if (lead.status !== 'revisar' && !falhou) throw fail(400, 'Este lead não tem página para descartar.');
    if (lead.slug) await site.arquivar(raiz, lead.slug, 'descartada');
    await store.update(id, (registro) => { registro.slug = null; registro.naoAchado = []; registro.suposto = []; registro.publicUrl = null; registro.previaCriada = null; });
    await store.setStatus(id, 'criar', { sistema: true });
  }

  // Publicação: só as páginas de leads em andamento vão ao ar. `publicacao` troca partes do site.cjs nos testes.
  const ops = { ...site, ...publicacao };
  const FORA_DO_AR = ['cancelado', 'descartada', 'perdido'];
  const SAIDA_DEPLOY = path.join('_work', '_deploy'); // cópia podada de out/: out/ guarda também as prévias ainda em revisão
  const REPUBLICAR = 'site'; // item da fila que não pertence a lead nenhum

  async function hospedagem() {
    const c = await config.read();
    const handle = handleDe(c.instagram), projeto = c.projetoPages.trim(), endereco = c.enderecoPublicado.trim().replace(/\/+$/, '');
    if (!handle) throw fail(400, 'Informe o seu @ do Instagram em Configurações antes de publicar.');
    if (!projeto) throw fail(400, 'Informe o nome do projeto da Cloudflare em Configurações antes de publicar.');
    if (!enderecoWeb(endereco)) throw fail(400, 'Informe o endereço publicado (https://…) em Configurações antes de publicar.');
    return { handle, projeto, endereco };
  }

  // As conferências devolvem a lista de problemas; qualquer um impede que algo vá ao ar.
  async function exigirSemProblemas(slugs, conferir) {
    const problemas = [];
    for (const slug of slugs) problemas.push(...((await conferir(raiz, slug)) ?? []));
    if (problemas.length) throw new Error(`Publicação barrada: ${problemas.slice(0, 5).join(' ')}`);
  }

  // Executor da fila. Sem `idNovo` (republicar) só refaz o site com quem já está no ar.
  async function publicarSite(idNovo, _dados, progresso = () => {}) {
    const { handle, projeto, endereco } = await hospedagem();
    const { leads } = await store.listLeads();
    const novo = idNovo === REPUBLICAR ? null : leads.find((l) => l.id === idNovo);
    if (idNovo !== REPUBLICAR && !novo?.slug) throw new Error('A página deste lead não existe mais.');
    // No ar: quem já foi publicado e segue em venda. Página em Criar, Criando ou Revisar não foi (re)conferida pelo dono.
    const noAr = leads.filter((l) => l.slug && l.publicUrl && ![...FORA_DO_AR, 'criar', 'criando', 'revisar'].includes(l.status));
    const slugs = [...new Set([...noAr, ...(novo ? [novo] : [])].map((l) => l.slug))];
    const hoje = dataSP(new Date().toISOString());
    if (novo) await ops.renovar(raiz, novo.slug, hoje);
    await exigirSemProblemas(slugs, ops.conferirFonte);
    progresso('Compilando o site');
    await ops.compilar(raiz, { NEXT_PUBLIC_SITE_URL: endereco, NEXT_PUBLIC_MEU_INSTAGRAM: handle });
    await exigirSemProblemas(slugs, ops.conferirSaida);
    progresso('Enviando para a Cloudflare');
    await fs.rm(path.join(raiz, SAIDA_DEPLOY), { recursive: true, force: true });
    await fs.cp(path.join(raiz, 'out'), path.join(raiz, SAIDA_DEPLOY), { recursive: true });
    await ops.podar(raiz, slugs, SAIDA_DEPLOY);
    await ops.publicar(raiz, projeto, SAIDA_DEPLOY);
    if (!novo) return;
    // A publicação levou minutos: se a página foi descartada ou trocada (outro PC), nada aqui vale mais.
    let mesmaPagina = false;
    await store.update(novo.id, (registro) => {
      mesmaPagina = registro.slug === novo.slug;
      if (mesmaPagina) Object.assign(registro, { publicUrl: `${endereco}/${novo.slug}`, previaCriada: hoje });
    });
    if (mesmaPagina && novo.status === 'revisar') await store.setStatus(novo.id, 'enviar', { sistema: true, se: 'revisar' });
  }

  async function publicarLead(id) {
    const lead = await exigirLead(id);
    if (!lead.slug || FORA_DO_AR.includes(lead.status) || ['avaliar', 'criar', 'criando'].includes(lead.status)) throw fail(400, 'Só dá para publicar uma página pronta.');
    await hospedagem();
    await fila.enfileirar('publicar', id);
  }

  async function republicar() {
    await hospedagem();
    await fila.enfileirar('publicar', REPUBLICAR);
  }

  // A mensagem da vez para o status do lead, já preenchida; null quando não há nada a mandar hoje.
  async function mensagemDaVez(lead) {
    const c = await config.read(), m = c.mensagens, hoje = dataSP(new Date().toISOString());
    const dia = lead.status === 'apresentado' ? followupDevido(lead, hoje) : null;
    const [tipo, modelo] = {
      enviar: ['abertura', m.abertura], abordado: ['apresentacao', m.apresentacao], preco: ['preco', `${m.antesPreco}\n\n${m.preco}`], aceitou: ['fechamento', m.fechamento],
      apresentado: dia ? [`follow${dia}`, m[`follow${dia}`]] : [],
    }[lead.status] ?? [];
    if (!tipo) return null;
    const texto = preencher(modelo, {
      nome: lead.nome, link_previa: lead.publicUrl, link_whatsapp: c.whatsapp && linkWhatsapp(c.whatsapp),
      entrada: reais(c.entradaCents), mensalidade: reais(c.mensalidadeCents),
    });
    const handle = handleDe(lead.instagram ?? '');
    return {
      tipo, texto, whatsapp: linkMensagem(lead.telefone, texto), instagram: handle ? `https://ig.me/m/${handle}` : null,
      precisaRenovar: tipo === 'apresentacao' && Boolean(lead.slug) && lead.previaCriada !== hoje, // página feita por fora não tem slug: não há o que renovar
      whatsappAutomatico: whatsapp.estado().estado === 'conectado' && tipoDeTelefone(lead.telefone) === 'celular',
      acao: tarefasDeHoje([lead], hoje)[0]?.acao ?? null,
    };
  }

  async function mensagemDoLead(id) {
    const mensagem = await mensagemDaVez(await exigirLead(id));
    if (!mensagem) throw fail(400, 'Não há mensagem para mandar a este lead hoje.');
    return mensagem;
  }

  // O dono mandou a mensagem por conta própria: o sistema só anota e anda com o status.
  // `mandar` é o envio pelo próprio sistema (WhatsApp conectado): só vai depois de todas as conferências e só se der certo é anotado.
  async function registrarEnvio(id, corpo, mandar) {
    if (!objeto(corpo) || Object.keys(corpo).some((c) => !['tipo', 'canal'].includes(c))) throw fail(400, 'Pedido inválido.');
    if (!['instagram', 'whatsapp'].includes(corpo.canal)) throw fail(400, 'Informe o canal: instagram ou whatsapp.');
    const lead = await exigirLead(id);
    const vez = await mensagemDoLead(id);
    if (corpo.tipo !== vez.tipo) throw fail(409, 'Esta não é a mensagem da vez. Atualize a ficha.');
    if (vez.precisaRenovar) throw fail(409, 'Renove e publique a prévia antes de mandar a apresentação.');
    await mandar?.(lead, vez);
    await store.update(id, (registro) => {
      registro.respondeuEm = null; // a resposta pendente foi atendida
      registro.historico.push({ em: new Date().toISOString(), tipo: 'envio', texto: `Mensagem (${vez.tipo}) enviada por ${corpo.canal}.`, canal: corpo.canal, mensagem: vez.texto });
      if (vez.tipo.startsWith('follow')) registro.followups = [...registro.followups, Number(vez.tipo.slice(6))];
    });
    const proximo = { enviar: 'abordado', abordado: 'apresentado' }[lead.status];
    if (proximo) await store.setStatus(id, proximo, { se: lead.status }); // se outro PC já andou com o lead, não volta
  }

  // Envia a mensagem da vez pelo WhatsApp conectado e anota como o "Enviei" do dono.
  async function enviarPeloWhatsapp(id, corpo) {
    if (!objeto(corpo) || Object.keys(corpo).some((c) => c !== 'tipo')) throw fail(400, 'Pedido inválido.');
    await registrarEnvio(id, { tipo: corpo.tipo, canal: 'whatsapp' }, (lead, vez) => {
      if (tipoDeTelefone(lead.telefone) !== 'celular') throw fail(400, 'Este lead não tem celular para o WhatsApp.');
      return whatsapp.enviar(lead.telefone, vez.texto);
    });
  }

  // Mensagem que chegou no WhatsApp conectado. O lead é achado pelo telefone; o texto é só dado e vai ao histórico.
  // Resposta do lead marca "respondeu"; mensagem do próprio dono (pelo celular) tira a marca.
  whatsapp.aoReceber(async ({ telefone, texto, daMim, em }) => {
    const chave = chaveDoTelefone(telefone);
    const lead = chave && (await store.listLeads()).leads.find((l) => chaveDoTelefone(l.telefone) === chave);
    if (!lead) return;
    const limpo = texto.replace(/[\u0000-\u0008\u000b\u000c\u000e-\u001f\u007f]/g, ' ').trim().slice(0, 1000);
    await store.update(lead.id, (registro) => {
      registro.respondeuEm = daMim ? null : em;
      if (!daMim) registro.historico.push({ em, tipo: 'resposta', texto: `Respondeu pelo WhatsApp: ${limpo}`, canal: 'whatsapp' });
    });
  });

  let identificando = false;
  async function estadoDasIntegracoes() {
    const ig = await instagram.estado();
    if (ig.conectado && !ig.usuario && !identificando && !conexao.conectando) {
      identificando = true;
      instagram.identificar().catch(() => {}).finally(() => { identificando = false; });
    }
    return {
      instagram: { ...ig, identificando, conectando: conexao.conectando, ...(conexao.erro ? { erro: conexao.erro } : {}) },
      google: await contasGoogle(),
      whatsapp: whatsapp.estado(),
    };
  }

  function conectarInstagram() {
    if (conexao.conectando) throw fail(409, 'A janela de login do Instagram já está aberta.');
    conexao = { conectando: true, erro: null };
    instagram.conectar().then(
      () => { conexao = { conectando: false, erro: null }; },
      (erro) => { conexao = { conectando: false, erro: String(erro.message).slice(0, 200) }; },
    );
  }

  async function alterarLead(id, corpo) {
    const permitidos = ['status', 'motivo', 'notas', 'revisao', 'dados'];
    if (!objeto(corpo) || Object.keys(corpo).some((c) => !permitidos.includes(c)) ||
      corpo.status === undefined && corpo.notas === undefined && corpo.dados === undefined) throw fail(400, 'Envie status, observações ou dados do lead.');
    let lead;
    if (corpo.notas !== undefined || corpo.dados !== undefined) lead = await store.patchLead(id, { notas: corpo.notas, revisao: corpo.revisao, dados: corpo.dados });
    if (corpo.status !== undefined) {
      const atual = await store.getLead(id);
      if (corpo.status === 'revisar' && !atual.slug) throw fail(400, 'Este lead ainda não tem página criada. Crie o biolink primeiro.');
      if (corpo.status === 'enviar' && !atual.publicUrl) throw fail(400, 'Informe o link da página na Vercel antes de enviar a prospecção.');
      lead = await store.setStatus(id, corpo.status, { motivo: corpo.motivo });
    }
    return lead;
  }

  function pedidoDeCaptura(corpo) {
    const permitidos = ['fonte', 'segmento', 'cidade', 'limite', 'raioKm'];
    if (!objeto(corpo) || Object.keys(corpo).some((c) => !permitidos.includes(c))) throw fail(400, 'Pedido de captura inválido.');
    if (!['maps', 'osm'].includes(corpo.fonte)) throw fail(400, 'Escolha a fonte da captura: Google Maps ou OpenStreetMap.');
    if (!textoCurto(corpo.segmento) || !textoCurto(corpo.cidade)) throw fail(400, 'Informe segmento e cidade com até 100 caracteres cada.');
    const limite = corpo.limite ?? 30;
    if (!Number.isInteger(limite) || limite < 1 || limite > 500) throw fail(400, 'O limite deve ser um número inteiro de 1 a 500.');
    const { raioKm } = corpo;
    if (raioKm !== undefined && !(typeof raioKm === 'number' && raioKm > 0 && raioKm <= 100)) throw fail(400, 'O raio deve ficar entre 0 e 100 km.');
    if (corpo.fonte === 'osm' && !osm) throw fail(400, 'A captura pelo OpenStreetMap não está disponível neste servidor.');
    return { fonte: corpo.fonte, segmento: corpo.segmento.trim(), cidade: corpo.cidade.trim(), limite, raioKm };
  }

  // Roda em segundo plano; o andamento fica em `job`. Falha não mexe nas capturas anteriores.
  async function capturar({ fonte, segmento, cidade, limite, raioKm }) {
    const consulta = `${segmento} em ${cidade}`;
    const onProgress = (p) => { job = { ...job, ...p }; };
    try {
      const resultado = fonte === 'maps'
        ? await capturarMaps(consulta, { limit: limite, onProgress })
        : await osm.capturarOsm({ segmento, cidade, limite, raioKm, onProgress });
      if (!resultado?.leads?.length) throw new Error('Nenhum resultado encontrado para essa busca.');
      const { id: _ignorado, ...dados } = resultado;
      const captureId = await store.saveCapture({ ...dados, consulta: dados.consulta ?? consulta, fonte });
      await conferirTodos().catch(() => {}); // ponytail: se já houver rodada, os novos esperam a próxima
      const parcial = Boolean(resultado.interrompida || resultado.falhas?.length);
      job = {
        ...job, status: parcial ? 'partial' : 'completed', stage: 'done', captureId, collected: resultado.leads.length,
        failures: resultado.falhas?.length ?? 0,
        message: resultado.interrompida ? 'O navegador foi fechado. Os contatos já obtidos foram salvos.' : '',
      };
    } catch (erro) {
      console.error('Falha na captura:', erro.message);
      job = { ...job, status: 'failed', stage: 'done', message: `Não foi possível concluir a captura. ${String(erro.message).split('\n')[0].slice(0, 200)}` };
    }
  }

  async function arquivoEstatico(res, pathname) {
    let alvo;
    if (/^\/fonts\/Mokoto\.(ttf|otf)$/.test(pathname)) alvo = path.join(PASTA_FONTES, pathname.slice(7));
    else {
      alvo = path.resolve(PASTA_PUBLIC, '.' + (pathname === '/' ? '/index.html' : pathname));
      if (!alvo.startsWith(PASTA_PUBLIC + path.sep)) throw fail(404, 'Página não encontrada.');
    }
    const tipo = TIPOS[path.extname(alvo).toLowerCase()];
    const corpo = tipo && await fs.readFile(alvo).catch(() => null);
    if (!corpo) throw fail(404, 'Página não encontrada.');
    res.writeHead(200, { 'Content-Type': tipo, 'Cache-Control': 'no-store' }).end(corpo);
  }

  const server = http.createServer(async (req, res) => {
    res.setHeader('X-Content-Type-Options', 'nosniff');
    res.setHeader('Referrer-Policy', 'no-referrer');
    res.setHeader('Content-Security-Policy', CSP);
    const enviar = (status, dados) => {
      res.writeHead(status, { 'Content-Type': 'application/json; charset=utf-8', 'Cache-Control': 'no-store' }).end(JSON.stringify(dados));
    };
    try {
      const hosts = [`127.0.0.1:${server.address().port}`, `localhost:${server.address().port}`];
      if (!hosts.includes(req.headers.host)) throw fail(403, 'Acesso permitido apenas pelo endereço local.');
      const pathname = new URL(req.url, 'http://127.0.0.1').pathname;
      const { method } = req;
      if (method !== 'GET' && !hosts.some((h) => req.headers.origin === `http://${h}`) && req.headers.origin) {
        throw fail(403, 'Esta origem não pode alterar dados.');
      }

      if (method === 'GET' && pathname === '/api/estado') return enviar(200, { statuses: STATUSES, motivos: MOTIVOS });
      if (method === 'GET' && pathname === '/api/inicio') return enviar(200, await inicio());
      if (method === 'GET' && pathname === '/api/leads') return enviar(200, await store.listLeads());
      if (method === 'POST' && pathname === '/api/leads') return enviar(201, { lead: await store.criarLead(await lerCorpo(req, LIMITE_CORPO_CAPTURA * 4)) });
      if (method === 'GET' && pathname === '/api/capturas') return enviar(200, await store.listCaptures());
      if (method === 'GET' && pathname === '/api/job') return enviar(200, job);
      if (method === 'GET' && pathname === '/api/config') return enviar(200, { config: await config.read() });
      if (method === 'GET' && pathname === '/api/fontes/osm') {
        if (!osm) throw fail(400, 'A captura pelo OpenStreetMap não está disponível neste servidor.');
        return enviar(200, await osm.opcoes());
      }
      if (method === 'PUT' && pathname === '/api/config') return enviar(200, { config: await config.write(await lerCorpo(req, LIMITE_CORPO)) });

      if (method === 'POST' && pathname === '/api/capturas') {
        const pedido = pedidoDeCaptura(await lerCorpo(req, LIMITE_CORPO_CAPTURA));
        if (job.status === 'running') throw fail(409, 'Uma captura já está em andamento. Aguarde a conclusão.');
        job = { status: 'running', stage: 'opening', query: `${pedido.segmento} em ${pedido.cidade}`, fonte: pedido.fonte, found: 0, collected: 0, total: 0, startedAt: new Date().toISOString() };
        enviar(202, job);
        capturar(pedido);
        return;
      }

      if (method === 'GET' && pathname === '/api/integracoes') return enviar(200, await estadoDasIntegracoes());
      if (method === 'POST' && pathname === '/api/integracoes/google/atualizar') {
        await lerCorpo(req, 64);
        await atualizarContasGoogle(require('playwright').chromium);
        return enviar(200, await estadoDasIntegracoes());
      }
      if (method === 'POST' && pathname === '/api/integracoes/instagram/conectar') {
        await lerCorpo(req, 64);
        conectarInstagram();
        return enviar(202, await estadoDasIntegracoes());
      }

      if (method === 'POST' && /^\/api\/integracoes\/whatsapp\/(conectar|desconectar)$/.test(pathname)) {
        await lerCorpo(req, 64);
        if (pathname.endsWith('/conectar')) whatsapp.conectar();
        else await whatsapp.desconectar();
        return enviar(202, whatsapp.estado());
      }

      const rotaAnexo = pathname.match(/^\/api\/leads\/([^/]+)\/anexos(?:\/([^/]+))?$/);
      if (rotaAnexo) {
        const id = decodeURIComponent(rotaAnexo[1]);
        if (method === 'GET' && !rotaAnexo[2]) { await exigirLead(id); return enviar(200, { anexos: await listarAnexos(id) }); }
        if (method === 'PUT' && rotaAnexo[2]) {
          await receberAnexo(req, id, decodeURIComponent(rotaAnexo[2]));
          return enviar(200, { anexos: await listarAnexos(id) });
        }
      }

      const rotaCriacao = pathname.match(/^\/api\/leads\/([^/]+)\/(criar|criacao|tentar|ajustar|descartar-pagina|publicar)$/);
      if (rotaCriacao) {
        const id = decodeURIComponent(rotaCriacao[1]), acao = rotaCriacao[2];
        if (method === 'GET' && acao === 'criacao') return enviar(200, await situacaoDaCriacao(id));
        if (method === 'POST' && acao !== 'criacao') {
          const corpo = await lerCorpo(req, LIMITE_CORPO);
          if (acao === 'criar') await criarBiolink(id, corpo);
          else if (acao === 'ajustar') await ajustarBiolink(id, corpo);
          else if (acao === 'tentar') await tentarDeNovo(id);
          else if (acao === 'publicar') await publicarLead(id);
          else await descartarPagina(id);
          return enviar(acao === 'descartar-pagina' ? 200 : 202, await situacaoDaCriacao(id));
        }
      }

      const rotaMensagem = pathname.match(/^\/api\/leads\/([^/]+)\/(mensagem|enviei|enviar-whatsapp)$/);
      if (rotaMensagem) {
        const id = decodeURIComponent(rotaMensagem[1]);
        if (method === 'GET' && rotaMensagem[2] === 'mensagem') return enviar(200, await mensagemDoLead(id));
        if (method === 'POST' && rotaMensagem[2] === 'enviar-whatsapp') {
          await enviarPeloWhatsapp(id, await lerCorpo(req, LIMITE_CORPO));
          return enviar(200, { lead: await store.getLead(id) });
        }
        if (method === 'POST' && rotaMensagem[2] === 'enviei') {
          await registrarEnvio(id, await lerCorpo(req, LIMITE_CORPO));
          return enviar(200, { lead: await store.getLead(id) });
        }
      }

      if (pathname === '/api/republicar') {
        if (method === 'GET') return enviar(200, fila.situacao(REPUBLICAR) ?? { estado: null });
        if (method === 'POST') { await lerCorpo(req, 64); await republicar(); return enviar(202, fila.situacao(REPUBLICAR)); }
      }

      if (pathname === '/api/conferir') {
        if (method === 'GET') return enviar(200, rodada);
        if (method === 'POST') { await lerCorpo(req, 64); return enviar(202, await conferirTodos()); }
      }

      const rotaConferir = pathname.match(/^\/api\/leads\/([^/]+)\/conferir$/);
      if (rotaConferir && method === 'POST') {
        const id = decodeURIComponent(rotaConferir[1]);
        if (!ID_LEAD.test(id)) throw fail(404, 'Lead não encontrado.');
        await lerCorpo(req, 64);
        return enviar(200, { lead: await conferirDoLead(id) });
      }

      const rotaAnalise = pathname.match(/^\/api\/leads\/([^/]+)\/analisar$/);
      if (rotaAnalise && method === 'POST') {
        const id = decodeURIComponent(rotaAnalise[1]);
        if (!ID_LEAD.test(id)) throw fail(404, 'Lead não encontrado.');
        await lerCorpo(req, 64);
        return enviar(200, { lead: await analisarLead(id) });
      }

      const rotaLead = pathname.match(/^\/api\/leads\/([^/]+)$/);
      if (rotaLead && ['GET', 'PATCH', 'DELETE'].includes(method)) {
        const id = decodeURIComponent(rotaLead[1]);
        if (!ID_LEAD.test(id)) throw fail(404, 'Lead não encontrado.');
        if (method === 'GET') return enviar(200, { lead: await store.getLead(id) });
        if (method === 'DELETE') { await store.excluir(id); return enviar(200, { ok: true }); }
        return enviar(200, { lead: await alterarLead(id, await lerCorpo(req, LIMITE_CORPO)) });
      }

      if (method === 'GET' && !pathname.startsWith('/api/')) return await arquivoEstatico(res, decodeURIComponent(pathname));
      throw fail(404, 'Página não encontrada.');
    } catch (erro) {
      if (res.writableEnded) return;
      const status = erro.status || (erro instanceof URIError ? 400 : 500);
      if (status === 500) console.error(erro);
      // Banco fora do ar: uma linha por pedido, para o dono ver no console sem a pilha inteira.
      else if (status === 502) console.error(`502 ${req.method} ${req.url?.split('?')[0]}: ${String(erro.message).replace(/\s+/g, ' ')}`);
      enviar(status, { error: status === 500 ? 'Não foi possível concluir a operação. Tente novamente.' : erro.message });
    }
  });
  // Ao iniciar: o que estava rodando vira "interrompida", a fila segue e as prévias saem de out/ na porta 3201.
  // CRM fechado no meio de uma tarefa: a pasta pela metade sai do caminho para não quebrar o próximo build.
  // Criar: arquiva app/<slug>. Ajustar: volta a versão guardada antes do ajuste e o lead retorna a Revisar.
  async function limparInterrompidas(interrompidas) {
    for (const { tipo, leadId, dados } of interrompidas) {
      try {
        if (tipo === 'criar') await site.arquivar(raiz, site.slugDe(dados.instagram, dados.nome), 'interrompida');
        if (tipo !== 'ajustar') continue;
        const { slug } = await store.getLead(leadId);
        for (const parte of ['app', 'public']) {
          const copia = path.join(raiz, '_work', slug, 'anterior', parte);
          if (!(await fs.access(copia).then(() => true, () => false))) continue;
          await fs.rm(path.join(raiz, parte, slug), { recursive: true, force: true });
          await fs.cp(copia, path.join(raiz, parte, slug), { recursive: true });
        }
        await Promise.all([`${slug}.html`, `${slug}.txt`, slug].map((n) => fs.rm(path.join(raiz, 'out', n), { recursive: true, force: true }))); // a prévia compilada era da versão interrompida
        await store.setStatus(leadId, 'revisar', { sistema: true });
      } catch (erro) { console.error('Não consegui limpar a tarefa interrompida:', erro.message); }
    }
  }
  server.retomarFila = async () => limparInterrompidas(await fila.retomar());
  server.iniciarCriacao = async () => {
    await server.retomarFila();
    const previas = require('./lib/static.cjs').createStaticServer(path.join(raiz, 'out'));
    await new Promise((ok, erro) => { previas.once('error', erro); previas.listen(PORTA_PREVIAS, '127.0.0.1', ok); });
    server.on('close', () => previas.close());
  };
  server.whatsapp = whatsapp;
  server.filaOciosa = () => fila.ocioso(); // só para os testes: espera a fila terminar e gravar o fila.json
  return server;
}

module.exports = { createServer };
if (require.main === module) {
  const porta = Number(process.env.PORT || 3200);
  if (!Number.isInteger(porta) || porta < 1 || porta > 65535) throw new Error('PORT inválida.');
  const env = carregarEnv(); // o Supabase fica só neste objeto, fora de process.env (ver lib/env.cjs)
  try { credenciais(env); } catch (erro) { console.error(erro.message); process.exit(1); }
  const server = createServer({ banco: criarBanco(criarSupabase(env)), osm: require('./lib/osm.cjs').createOsm() });
  server.on('error', (erro) => { console.error('Não foi possível iniciar o Katana:', erro.message); process.exitCode = 1; });
  server.listen(porta, '127.0.0.1', () => {
    console.log(`Katana disponível em http://127.0.0.1:${porta}`);
    server.iniciarCriacao().catch((erro) => console.error('Criação do biolink indisponível:', erro.message));
    server.whatsapp.retomar().catch((erro) => console.error('WhatsApp indisponível:', erro.message));
  });
}
