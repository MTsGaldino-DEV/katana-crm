// Importação única: sobe o crm/data/ local (JSON) para o Supabase.
//   node scripts/importar-supabase.cjs [--dir <crm/data>] [--dry-run]
// Pode rodar de novo sem duplicar nada: capturas já gravadas são puladas, registros iguais não
// são regravados e a configuração só entra se o banco ainda não tiver uma.
const fs = require('node:fs/promises');
const path = require('node:path');
const { createStore } = require('../lib/store.cjs');
const { criarBanco } = require('../lib/banco.cjs');
const { createConfig } = require('../lib/config.cjs');
const { STATUSES } = require('../lib/status.cjs');

const fail = (status, message) => Object.assign(new Error(message), { status });
const objeto = (valor) => Boolean(valor) && typeof valor === 'object' && !Array.isArray(valor);
const texto = (valor) => (typeof valor === 'string' && valor.trim() ? valor : null);
const TENTATIVAS = 5;
const DIR_PADRAO = path.join(__dirname, '..', 'data');

// Nunca vêm do registro: identificam o lead e quem os mantém é a captura.
const PROTEGIDOS = ['id', 'identidades', 'fontes', 'telefoneChave', 'atualizadoEm', 'telefoneTipo', 'whatsappLink'];
const registroValido = (r) => objeto(r) && STATUSES.some((item) => item.id === r.status) &&
  typeof r.notas === 'string' && Array.isArray(r.historico) && Array.isArray(r.followups);

// Texto igual para objetos iguais, qualquer que seja a ordem das chaves.
const canonico = (valor) => JSON.stringify(valor, (_, v) => (objeto(v)
  ? Object.fromEntries(Object.keys(v).sort().map((chave) => [chave, v[chave]])) : v));

// Instante da última entrada do histórico; sem entrada (ou sem data) é -Infinity.
function ultimaEntrada(historico) {
  const instantes = (Array.isArray(historico) ? historico : []).map((item) => Date.parse(item?.em)).filter(Number.isFinite);
  return instantes.length ? Math.max(...instantes) : -Infinity;
}

async function lerJson(caminho) {
  try {
    return JSON.parse(await fs.readFile(caminho, 'utf8'));
  } catch (erro) {
    if (erro.code === 'ENOENT') return undefined;
    throw erro;
  }
}

// Capturas no formato antigo, da mais antiga para a mais nova (mesma regra do leitor antigo).
async function lerCapturas(dirCapturas) {
  const arquivos = await fs.readdir(dirCapturas).catch((erro) => { if (erro.code === 'ENOENT') return []; throw erro; });
  const capturas = [], avisos = [];
  for (const arquivo of arquivos.filter((nome) => nome.endsWith('.json'))) {
    try {
      const caminho = path.join(dirCapturas, arquivo);
      const data = JSON.parse(await fs.readFile(caminho, 'utf8'));
      if (!objeto(data) || !Array.isArray(data.leads)) throw new Error('sem leads');
      const id = arquivo.slice(0, -5);
      if (id.length > 200 || /[\u0000-\u001f]/.test(id)) throw new Error('nome inválido');
      const fonte = data.fonte ?? 'maps';
      if (!['maps', 'osm'].includes(fonte)) throw new Error('fonte desconhecida');
      let quando = Date.parse(data.capturado_em ?? data.leads[0]?.capturado_em);
      if (!Number.isFinite(quando)) quando = (await fs.stat(caminho)).mtimeMs;
      // A data é gravada explícita: o banco não tem o mtime do arquivo para decidir.
      capturas.push({ id, capturadoEm: new Date(quando).toISOString(), conteudo: { ...data, fonte, capturado_em: new Date(quando).toISOString() } });
    } catch {
      avisos.push(`Não foi possível ler ${arquivo}. O arquivo foi ignorado.`);
    }
  }
  capturas.sort((a, b) => (a.capturadoEm < b.capturadoEm ? -1 : a.capturadoEm > b.capturadoEm ? 1 : a.id < b.id ? -1 : a.id > b.id ? 1 : 0));
  return { capturas, avisos };
}

async function lerRegistros(dataDir) {
  const registros = await lerJson(path.join(dataDir, 'capturas', '.crm', 'stages.json')).catch(() => {
    throw fail(422, 'O arquivo de status (stages.json) está ilegível. Nada foi importado.');
  });
  if (registros === undefined) return {};
  const invalido = !objeto(registros) || Object.entries(registros).some(([id, r]) => !/^[a-f0-9]{64}$/.test(id) || !registroValido(r));
  if (invalido) throw fail(422, 'O arquivo de status (stages.json) está inválido: confira os status e os campos de cada lead. Nada foi importado.');
  return registros;
}

async function lerConfigLocal(dataDir) {
  const config = await lerJson(path.join(dataDir, 'config.json')).catch(() => {
    throw fail(422, 'O arquivo config.json está ilegível. Nada foi importado.');
  });
  if (config !== undefined && !objeto(config)) throw fail(422, 'O arquivo config.json está inválido. Nada foi importado.');
  return config;
}

// Banco só em memória, começando do que o banco de verdade tem: o --dry-run roda o mesmo
// planejamento sem escrever. As leituras vão ao banco de verdade uma vez; as escritas ficam aqui.
async function bancoSimulado(banco) {
  const leads = new Map((await banco.listarLeads()).map((lead) => [lead.id, structuredClone(lead)]));
  const capturas = new Map((await banco.listarCapturas()).map((c) => [c.id, structuredClone(c)]));
  let config = await banco.lerConfig();
  let relogio = Date.now();
  const carimbo = () => new Date(++relogio).toISOString();
  return {
    async listarLeads() { return [...leads.values()].map((lead) => structuredClone(lead)); },
    async lerLead(id) { return leads.has(id) ? structuredClone(leads.get(id)) : null; },
    async salvarLeads(novos) {
      for (const lead of novos) leads.set(lead.id, { ...structuredClone(lead), atualizadoEm: carimbo() });
    },
    async atualizarLead(lead, versaoAnterior) {
      if (leads.get(lead.id)?.atualizadoEm !== versaoAnterior) return false;
      leads.set(lead.id, { ...structuredClone(lead), atualizadoEm: carimbo() });
      return true;
    },
    async listarCapturas() { return [...capturas.values()].map((c) => structuredClone(c)); },
    async inserirCaptura(captura) {
      if (capturas.has(captura.id)) return false;
      capturas.set(captura.id, structuredClone(captura));
      return true;
    },
    async lerConfig() { return structuredClone(config); },
    async gravarConfig(dados) { config = structuredClone(dados); },
  };
}

// O lead com o registro do arquivo por cima. Data inválida no registro vira nula (a coluna é de data).
function comRegistro(lead, registro) {
  const campos = Object.fromEntries(Object.entries(registro).filter(([campo]) => !PROTEGIDOS.includes(campo)));
  if (campos.apresentadoEm != null && !Number.isFinite(Date.parse(campos.apresentadoEm))) campos.apresentadoEm = null;
  return { ...lead, ...campos };
}

// --dir errado (pasta que não existe, ou que não é a crm/data) não pode "importar nada com sucesso".
async function conferirPasta(dataDir) {
  const existe = (caminho) => fs.stat(caminho).then(() => true, () => false);
  if (!(await fs.stat(dataDir).then((info) => info.isDirectory(), () => false))) {
    throw fail(400, `A pasta ${dataDir} não existe. Confira o caminho de --dir.`);
  }
  if (!(await existe(path.join(dataDir, 'capturas'))) && !(await existe(path.join(dataDir, 'config.json')))) {
    throw fail(400, `A pasta ${dataDir} não tem a subpasta capturas nem o config.json: não parece ser a crm/data. Confira o caminho de --dir.`);
  }
}

async function importar({ dataDir, banco, precos, dryRun = false }) {
  await conferirPasta(dataDir);
  // Tudo que vem de arquivo é lido e conferido antes da primeira gravação.
  const { capturas, avisos } = await lerCapturas(path.join(dataDir, 'capturas'));
  const registros = await lerRegistros(dataDir);
  const config = await lerConfigLocal(dataDir);

  const alvo = dryRun ? await bancoSimulado(banco) : banco;
  const store = createStore(alvo, { precos: precos ?? (async () => { const c = await createConfig(alvo).read(); return { entradaCents: c.entradaCents, mensalidadeCents: c.mensalidadeCents }; }) });

  const jaGravadas = new Set((await alvo.listarCapturas()).map((c) => c.id));
  let importadas = 0, capturasPuladas = 0;
  for (const { id, conteudo } of capturas) {
    if (jaGravadas.has(id)) { capturasPuladas++; continue; }
    await store.saveCapture(conteudo, { id });
    importadas++;
  }

  // Um registro por lead, pela regra do CRM antigo: a primeira identidade do lead (na ordem de
  // identidades) que tem registro. Os outros registros do mesmo lead não valem e viram duplicados.
  const leadsAgora = await alvo.listarLeads();
  const dono = new Map();
  for (const lead of leadsAgora) for (const chave of [lead.id, ...lead.identidades]) if (!dono.has(chave)) dono.set(chave, lead);
  const plano = [], duplicados = [], orfaosDetalhe = [], idsTrocados = [];
  const usados = new Map(); // id do lead → chave do registro escolhido
  for (const lead of leadsAgora) {
    const chave = lead.identidades.find((k) => Object.hasOwn(registros, k)) ?? (Object.hasOwn(registros, lead.id) ? lead.id : undefined);
    if (chave === undefined) continue;
    usados.set(lead.id, chave);
    plano.push({ leadId: lead.id, chave });
    if (chave !== lead.id) idsTrocados.push({ de: chave, para: lead.id });
  }
  for (const [chave, registro] of Object.entries(registros)) {
    const lead = dono.get(chave);
    if (!lead) {
      const ultima = ultimaEntrada(registro.historico);
      orfaosDetalhe.push({ id: chave, status: registro.status, entradas: registro.historico.length, ultimaEm: Number.isFinite(ultima) ? new Date(ultima).toISOString() : null });
    } else if (usados.get(lead.id) !== chave) duplicados.push({ id: chave, usado: usados.get(lead.id) });
  }
  const orfaos = orfaosDetalhe.map((o) => o.id);

  let gravados = 0, pulados = 0;
  for (const { leadId, chave } of plano) {
    const registro = registros[chave];
    let feito = false;
    for (let tentativa = 0; tentativa < TENTATIVAS && !feito; tentativa++) {
      const lead = (await alvo.listarLeads()).find((item) => item.id === leadId);
      if (!lead) { feito = true; break; } // apagado por fora do CRM: nada onde gravar
      // O banco ganha se alguém mexeu no lead depois do último passo guardado no arquivo.
      if (ultimaEntrada(lead.historico) > ultimaEntrada(registro.historico)) { pulados++; feito = true; break; }
      const novo = comRegistro(lead, registro);
      if (canonico({ ...novo, atualizadoEm: null }) === canonico({ ...lead, atualizadoEm: null })) { feito = true; break; }
      if (await alvo.atualizarLead(novo, lead.atualizadoEm)) { gravados++; feito = true; }
    }
    if (!feito) throw fail(409, 'Um lead mudou em outro computador durante a importação. Rode de novo: o que já entrou é mantido.');
  }

  let configGravada = false;
  if (config !== undefined && (await alvo.lerConfig()) == null) {
    await alvo.gravarConfig(config);
    configGravada = true;
  }

  return {
    capturas: importadas, capturasPuladas, leads: (await alvo.listarLeads()).length,
    status: gravados, pulados, orfaos, orfaosDetalhe, duplicados, idsTrocados, config: configGravada, avisos,
  };
}

function lerArgumentos(argv) {
  const opcoes = { dir: DIR_PADRAO, dryRun: false };
  for (let i = 0; i < argv.length; i++) {
    const arg = argv[i];
    if (arg === '--dry-run') opcoes.dryRun = true;
    else if (arg === '--dir') {
      const valor = argv[++i];
      if (!texto(valor) || valor.startsWith('--')) throw fail(400, 'Informe a pasta depois de --dir.');
      opcoes.dir = path.resolve(valor);
    } else throw fail(400, `Opção desconhecida: ${arg}. Use --dir <pasta> e --dry-run.`);
  }
  return opcoes;
}

async function principal(argv) {
  const { dir, dryRun } = lerArgumentos(argv);
  await conferirPasta(dir); // antes de ler o .env ou falar com o banco
  // Só aqui o .env é lido e o cliente do Supabase é criado.
  const { carregarEnv, criarSupabase } = require('../lib/env.cjs');
  const banco = criarBanco(criarSupabase(carregarEnv())); // o Supabase fica fora de process.env (ver lib/env.cjs)
  const r = await importar({ dataDir: dir, banco, dryRun });
  console.log(dryRun ? 'Simulação (--dry-run): nada foi gravado. O que seria feito:' : 'Importação concluída:');
  console.log(`  Capturas ${dryRun ? 'a importar' : 'importadas'}: ${r.capturas} (já no banco, puladas: ${r.capturasPuladas})`);
  console.log(`  Leads no banco ao final: ${r.leads}`);
  console.log(`  Registros de status ${dryRun ? 'a gravar' : 'gravados'}: ${r.status} (mantidos do banco: ${r.pulados})`);
  console.log(`  Registros sem lead (órfãos): ${r.orfaosDetalhe.length}`);
  for (const o of r.orfaosDetalhe) console.log(`    ${o.id} status=${o.status} histórico=${o.entradas} entradas, última em ${o.ultimaEm ?? 'sem data'}`);
  console.log(`  Registros repetidos no mesmo lead (não aplicados): ${r.duplicados.length}`);
  for (const d of r.duplicados) console.log(`    ${d.id} (valeu o registro ${d.usado})`);
  console.log(`  Leads cujo id mudou: ${r.idsTrocados.length}${r.idsTrocados.length ? ' (renomeie as pastas de anexos e confira a fila: de -> para)' : ''}`);
  for (const t of r.idsTrocados) console.log(`    ${t.de} -> ${t.para}`);
  console.log(`  Configuração ${dryRun ? 'seria gravada' : 'gravada'}: ${r.config ? 'sim' : 'não (o banco já tem ou não há config.json)'}`);
  for (const aviso of r.avisos) console.log(`  Aviso: ${aviso}`);
}

if (require.main === module) {
  principal(process.argv.slice(2)).catch((erro) => {
    console.error(`Erro: ${erro.message}`);
    process.exitCode = 1;
  });
}

module.exports = { importar, lerArgumentos };
