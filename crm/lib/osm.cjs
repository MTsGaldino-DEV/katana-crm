// Chama o Lead Scraper pela ponte em Python: um JSON na entrada (stdin), um JSON na saída (stdout).
// O resultado é só texto vindo da internet; nada aqui é executado.
const { execFile } = require('node:child_process');
const path = require('node:path');

const TEMPO_MAXIMO_MS = 120000;
const LIMITE_SAIDA = 8 * 1024 * 1024;
const PONTE = path.join(__dirname, '..', 'scripts', 'lead_scraper_bridge.py');

function rodarPonte(entrada) {
  const pasta = process.env.LEAD_SCRAPER_DIR || 'C:/APPWEB/Lead Scraper';
  const python = path.join(pasta, '.venv', 'Scripts', 'python.exe');
  return new Promise((resolve, reject) => {
    const filho = execFile(python, [PONTE], {
      timeout: TEMPO_MAXIMO_MS, maxBuffer: LIMITE_SAIDA, windowsHide: true, encoding: 'utf8',
      env: { ...process.env, LEAD_SCRAPER_DIR: pasta, PYTHONIOENCODING: 'utf-8' },
    }, (erro, saida, stderr) => {
      if (erro?.killed) return reject(new Error('O Lead Scraper demorou mais de 2 minutos e foi interrompido.'));
      let resposta;
      try { resposta = JSON.parse(saida); } catch { /* tratado abaixo */ }
      if (resposta === undefined) {
        const detalhe = String(stderr || erro?.message || '').trim().split('\n').at(-1).slice(0, 200);
        return reject(new Error(`Não foi possível usar o Lead Scraper. ${detalhe}`.trim()));
      }
      resolve(resposta);
    });
    filho.stdin.on('error', () => {}); // se o Python nem abrir, o erro vem pelo callback
    filho.stdin.end(JSON.stringify(entrada));
  });
}

function createOsm({ run = rodarPonte } = {}) {
  async function chamar(entrada) {
    const resposta = await run(entrada);
    if (resposta?.erro) throw new Error(String(resposta.erro));
    return resposta;
  }
  return {
    opcoes: () => chamar({ acao: 'opcoes' }),
    async capturarOsm({ segmento, cidade, limite, raioKm, onProgress }) {
      onProgress?.({ stage: 'searching', found: 0, collected: 0, total: 0 });
      const { leads } = await chamar({ acao: 'buscar', segmento, cidade, raioKm, limite });
      return { consulta: `${segmento} em ${cidade}`, leads };
    },
    analisarSite: (lead) => chamar({ acao: 'analisar', site: lead.site, nome: lead.nome }),
  };
}

module.exports = { createOsm };
