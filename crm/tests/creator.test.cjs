const assert = require('node:assert/strict');
const { execFileSync } = require('node:child_process');
const fs = require('node:fs/promises');
const os = require('node:os');
const path = require('node:path');
const test = require('node:test');
const { createCreator, argumentos } = require('../lib/creator.cjs');
const realSite = require('../lib/site.cjs');

const git = (raiz, ...args) => execFileSync('git', args, { cwd: raiz, stdio: 'pipe' });
const existe = (arquivo) => fs.access(arquivo).then(() => true, () => false);
const gravar = async (arquivo, conteudo) => { await fs.mkdir(path.dirname(arquivo), { recursive: true }); await fs.writeFile(arquivo, conteudo); };

const PAGINA_BOA = 'import { PreviaShell } from "@/components/previa-shell";\nexport default function P(){ return <PreviaShell nome="MK" criada="2026-12-15">oi</PreviaShell>; }\n';
const HTML_BOM = '<html><meta name="robots" content="noindex"><div id="travado"></div></html>';

// Repositório temporário, com o que existe de verdade na raiz: arquivos rastreados e pastas ignoradas.
async function cenario(t, { escreve, compilarFalha } = {}) {
  const raiz = await fs.mkdtemp(path.join(os.tmpdir(), 'crm-creator-'));
  t.after(() => fs.rm(raiz, { recursive: true, force: true }));
  await gravar(path.join(raiz, 'package.json'), '{"name":"previas"}\n');
  await gravar(path.join(raiz, '.gitignore'), '_work/\nout/\ncrm/data/\n.env*\n');
  await gravar(path.join(raiz, 'crm/data/config.json'), '{"whatsapp":"1"}\n');
  await gravar(path.join(raiz, 'app/[slug]/page.tsx'), 'export default function P(){ return null; }\n');
  git(raiz, 'init', '-q');
  git(raiz, 'add', '-A');
  git(raiz, '-c', 'user.name=t', '-c', 'user.email=t@t', 'commit', '-q', '-m', 'base');

  const chamadas = { executar: [], update: [], status: [], compilar: 0 };
  const lead = { id: 'a'.repeat(64), nome: 'MK Barbearia', status: 'criando', slug: undefined, historico: [] };
  const store = {
    getLead: async () => ({ ...lead }),
    listLeads: async () => ({ leads: [] }),
    update: async (id, mudar) => { const r = { ...lead }; mudar(r); Object.assign(lead, r); chamadas.update.push(r); return lead; },
    setStatus: async (id, status, opcoes) => { lead.status = status; chamadas.status.push([status, opcoes]); return lead; },
  };
  const instagram = { baixar: async (handle, dir) => { await gravar(path.join(dir, 'perfil.jpg'), 'img'); await gravar(path.join(dir, 'post01.mp4'), 'v'); } };
  const ctx = { escreve: escreve ?? (async (raizAtual) => { await gravar(path.join(raizAtual, 'app/mk/page.tsx'), PAGINA_BOA); }) };
  const executar = async (args, raizExec, aoEvento) => {
    chamadas.executar.push(args);
    aoEvento({ type: 'assistant', message: { content: [{ type: 'tool_use', name: 'Edit', input: { file_path: 'app/mk/page.tsx' } }] } });
    await ctx.escreve(raizExec, args);
    return { type: 'result', is_error: false, total_cost_usd: 0.4, duration_ms: 90000, permission_denials: [] };
  };
  const site = {
    ...realSite,
    compilar: async (r) => { chamadas.compilar++; if (compilarFalha) throw new Error('Build falhou: erro de sintaxe'); await gravar(path.join(r, 'out/mk.html'), HTML_BOM); },
  };
  const creator = createCreator({ raiz, store, instagram, executar, site });
  return { raiz, lead, creator, chamadas, ctx };
}
const dados = { nome: 'MK Barbearia', endereco: 'Rua A, 1', telefone: '', linkMaps: '', instagram: '@mk', links: [] };

test('argumentos não liberam rede, MCP, leitura solta nem comandos abertos', () => {
  const args = argumentos('mk', 'faça a prévia');
  const valor = (flag) => args[args.indexOf(flag) + 1];
  assert.equal(args[0], '-p');
  assert.equal(args[1], 'faça a prévia');
  assert.ok(args.includes('--strict-mcp-config'));
  assert.equal(valor('--permission-mode'), 'dontAsk');
  const ferramentas = valor('--tools').split(',');
  for (const proibida of ['WebFetch', 'WebSearch', 'Agent', 'Task']) assert.ok(!ferramentas.includes(proibida), proibida);
  const inicio = args.indexOf('--allowedTools') + 1;
  const fim = args.findIndex((a, i) => i >= inicio && a.startsWith('--'));
  const liberadas = args.slice(inicio, fim);
  assert.ok(liberadas.length > 3);
  for (const regra of liberadas) {
    assert.ok(!['Read', 'Bash', 'Edit', 'Write', 'Bash(python *)', 'Bash(node *)', 'Bash(npx *)'].includes(regra), regra);
    if (/^(Edit|Write)\(/.test(regra)) assert.ok(regra.includes('mk'), regra);
    if (/^Bash\(/.test(regra)) assert.ok(!/&&|;|\||\bcp\b|\bmkdir\b/.test(regra), regra);
  }
  assert.ok(liberadas.some((r) => /^Edit\(.*app\/mk\//.test(r)));
  assert.ok(liberadas.includes('Bash(npx next build)'));
  assert.ok(args.includes('--disallowedTools'));
  const inicioNegadas = args.indexOf('--disallowedTools') + 1;
  const negadas = args.slice(inicioNegadas, args.findIndex((a, i) => i >= inicioNegadas && a.startsWith('--')));
  // O .env da raiz e o de crm/ (onde pode estar a chave do Supabase), e qualquer outro .env em subpasta.
  for (const regra of ['Read(/.env*)', 'Read(/crm/.env*)', 'Read(**/.env*)', 'Read(/crm/data/**)']) assert.ok(negadas.includes(regra), regra);
  assert.match(args[args.indexOf('--settings') + 1], /disableAllHooks/);
  assert.throws(() => argumentos('../x', 'p'), /slug/i);
});

test('criação boa vai para revisar com o que não foi achado', async (t) => {
  const c = await cenario(t, {
    escreve: async (raiz) => {
      await gravar(path.join(raiz, 'app/mk/page.tsx'), PAGINA_BOA);
      await gravar(path.join(raiz, '_work/mk/resultado.json'), JSON.stringify({ naoAchado: ['serviços', 'preços'], suposto: ['texto dos botões'] }));
    },
  });
  const progresso = [];
  await c.creator.criar(c.lead.id, dados, (p) => progresso.push(p));
  assert.equal(c.lead.status, 'revisar');
  assert.deepEqual(c.chamadas.status.at(-1), ['revisar', { sistema: true }]);
  assert.equal(c.lead.slug, 'mk');
  assert.deepEqual(c.lead.naoAchado.slice(0, 2), ['serviços', 'preços']);
  assert.match(c.lead.naoAchado[2], /post01\.mp4.*ffmpeg/); // o vídeo de teste não é vídeo de verdade: vira aviso
  assert.deepEqual(c.lead.suposto, ['texto dos botões']);
  assert.equal(c.lead.custoUsd, 0.4);
  assert.equal(c.lead.duracaoMs, 90000);
  assert.ok(await existe(path.join(c.raiz, 'public/mk/perfil.jpg')), 'imagem copiada pelo CRM');
  assert.ok(!(await existe(path.join(c.raiz, 'public/mk/post01.mp4'))), 'vídeo fica no material');
  assert.equal(JSON.parse(await fs.readFile(path.join(c.raiz, 'app/mk/previa.json'), 'utf8')).nome, 'MK Barbearia');
  assert.ok(progresso.length >= 3);
  assert.equal(c.chamadas.executar.length, 1);
});

test('arquivo alterado fora das pastas reprova e arquiva', async (t) => {
  for (const mexer of [
    (raiz) => fs.writeFile(path.join(raiz, 'package.json'), '{"name":"invadido"}\n'),
    (raiz) => gravar(path.join(raiz, 'lib/extra.ts'), 'export {}\n'),
    (raiz) => gravar(path.join(raiz, 'crm/.env'), 'SUPABASE_SECRET_KEY=x\n'), // ignorado pelo git, mas é do dono
    (raiz) => gravar(path.join(raiz, 'crm/.env.local'), 'X=1\n'),
    (raiz) => gravar(path.join(raiz, '.env.local'), 'X=1\n'),
  ]) {
    const c = await cenario(t, { escreve: async (raiz) => { await gravar(path.join(raiz, 'app/mk/page.tsx'), PAGINA_BOA); await mexer(raiz); } });
    await assert.rejects(c.creator.criar(c.lead.id, dados, () => {}), /fora das pastas/);
    assert.ok(!(await existe(path.join(c.raiz, 'app/mk'))), 'prévia arquivada');
    assert.equal(c.lead.status, 'criando');
    assert.equal(c.chamadas.compilar, 0);
  }
});

test('fonte com WhatsApp ou build quebrado reprova e deixa em Criando', async (t) => {
  const ruim = await cenario(t, { escreve: (raiz) => gravar(path.join(raiz, 'app/mk/page.tsx'), PAGINA_BOA + '// https://wa.me/5533\n') });
  await assert.rejects(ruim.creator.criar(ruim.lead.id, dados, () => {}), /wa\.me/);
  assert.ok(!(await existe(path.join(ruim.raiz, 'app/mk'))));
  const quebrado = await cenario(t, { compilarFalha: true });
  await assert.rejects(quebrado.creator.criar(quebrado.lead.id, dados, () => {}), /Build falhou/);
  assert.equal(quebrado.lead.status, 'criando');
  assert.ok((await fs.readdir(path.join(quebrado.raiz, '_work/mk'))).some((n) => n.startsWith('falhou-')));
});

test('ajuste reprovado mantém a página anterior', async (t) => {
  const c = await cenario(t);
  await c.creator.criar(c.lead.id, dados, () => {});
  const antes = await fs.readFile(path.join(c.raiz, 'app/mk/page.tsx'), 'utf8');

  c.ctx.escreve = (raiz) => gravar(path.join(raiz, 'app/mk/page.tsx'), PAGINA_BOA + 'fetch("https://x");\n');
  c.lead.status = 'criando';
  await assert.rejects(c.creator.ajustar(c.lead.id, { texto: 'mude a cor' }, () => {}), /fetch/);
  assert.equal(await fs.readFile(path.join(c.raiz, 'app/mk/page.tsx'), 'utf8'), antes);
  assert.equal(c.lead.status, 'revisar', 'a página anterior segue para revisão');
  assert.ok(!(await existe(path.join(c.raiz, 'out/mk.html'))), 'a saída compilada da versão reprovada sai do ar da revisão');

  c.ctx.escreve = (raiz) => gravar(path.join(raiz, 'app/mk/page.tsx'), PAGINA_BOA.replace('oi', 'novo'));
  c.lead.status = 'criando';
  await c.creator.ajustar(c.lead.id, { texto: 'mude a cor' }, () => {});
  assert.match(await fs.readFile(path.join(c.raiz, 'app/mk/page.tsx'), 'utf8'), /novo/);
  assert.match(c.chamadas.executar.at(-1)[1], /mude a cor/);
  assert.equal(c.lead.custoUsd, 0.8);
});

test('não mexe na prévia de outro lead com o mesmo endereço', async (t) => {
  const c = await cenario(t);
  await c.creator.criar(c.lead.id, dados, () => {});
  const outro = await cenario(t);
  await gravar(path.join(outro.raiz, 'app/mk/page.tsx'), PAGINA_BOA);
  git(outro.raiz, 'add', '-A');
  // outro lead já publicado com o slug "mk"
  const store = { getLead: async () => ({ id: 'b'.repeat(64), status: 'criando' }), listLeads: async () => ({ leads: [{ id: 'c'.repeat(64), slug: 'mk', status: 'enviar' }] }), update: async () => {}, setStatus: async () => {} };
  const creator = createCreator({ raiz: outro.raiz, store, instagram: { baixar: async () => {} }, executar: async () => ({}), site: realSite });
  await assert.rejects(creator.criar('b'.repeat(64), dados, () => {}), /já existe/i);
  assert.ok(await existe(path.join(outro.raiz, 'app/mk/page.tsx')), 'a página do outro segue no lugar');
});
