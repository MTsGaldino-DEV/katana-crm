// Cliente falso do Supabase para os testes: imita só o trecho do query builder do
// supabase-js v2 que o banco.cjs usa. Nenhum teste pode tocar a rede.
// Fidelidade que importa: linhas passam por JSON (como no fio), id repetido em insert dá
// 23505, select sem range corta em `limite` linhas (max_rows do PostgREST) e filtros de
// data comparam instantes com microssegundos (timestamptz), não texto.

const TABELAS = ['crm_leads', 'crm_capturas', 'crm_config'];
const copia = (v) => (v === undefined ? v : JSON.parse(JSON.stringify(v)));

// timestamptz tem microssegundos: o instante é (segundos, fração completada a 6 dígitos), e
// "Z" e "+00:00" são o mesmo instante. Nada de Date.parse, que cortaria em milissegundos.
function instante(v) {
  const m = typeof v === 'string' && v.match(/^(\d{4}-\d\d-\d\dT\d\d:\d\d:\d\d)(?:\.(\d+))?(?:Z|[+-]00(?::?00)?)$/);
  return m ? `${m[1]}.${(m[2] ?? '').padEnd(6, '0')}` : null;
}

function igual(a, b) {
  const ia = instante(a);
  const ib = instante(b);
  if (ia && ib) return ia === ib;
  return String(a) === String(b);
}

function comparar(a, b) {
  if (a === b) return 0;
  if (a == null) return -1;
  if (b == null) return 1;
  const ia = instante(a);
  const ib = instante(b);
  if (ia && ib) return ia < ib ? -1 : ia > ib ? 1 : 0;
  return a < b ? -1 : 1;
}

function supabaseFalso({ falhar, limite = 1000 } = {}) {
  const tabelas = Object.fromEntries(TABELAS.map((nome) => [nome, []]));

  function builder(tabela) {
    const q = { op: 'select', colunas: '*', filtros: [], ordem: [], faixa: null, retornar: false, unico: false, linhas: null, patch: null, conflito: 'id' };

    const executar = () => {
      const falha = falhar?.(tabela, q.op);
      if (falha) return { data: null, error: { message: falha.message } };
      if (!tabelas[tabela]) return { data: null, error: { code: '42P01', message: `relation "${tabela}" does not exist` } };
      const linhas = tabelas[tabela];
      const casa = (linha) => q.filtros.every(([tipo, coluna, valor]) =>
        (tipo === 'eq' ? igual(linha[coluna], valor) : valor.some((v) => igual(linha[coluna], v))));

      if (q.op === 'insert') {
        const ids = new Set(linhas.map((l) => l.id));
        for (const nova of q.linhas) {
          if (ids.has(nova.id)) return { data: null, error: { code: '23505', message: `duplicate key value violates unique constraint "${tabela}_pkey"` } };
          ids.add(nova.id);
        }
        linhas.push(...q.linhas);
        return { data: q.retornar ? copia(q.linhas) : null, error: null };
      }
      if (q.op === 'upsert') {
        const chaves = q.conflito.split(',').map((c) => c.trim());
        for (const nova of q.linhas) {
          const atual = linhas.find((l) => chaves.every((c) => igual(l[c], nova[c])));
          if (atual) Object.assign(atual, nova);
          else linhas.push(nova);
        }
        return { data: q.retornar ? copia(q.linhas) : null, error: null };
      }
      if (q.op === 'update') {
        const alvo = linhas.filter(casa);
        for (const linha of alvo) Object.assign(linha, q.patch);
        return { data: q.retornar ? copia(alvo) : null, error: null };
      }

      let achadas = linhas.filter(casa);
      for (const [coluna, asc] of [...q.ordem].reverse()) achadas = achadas.sort((a, b) => (asc ? 1 : -1) * comparar(a[coluna], b[coluna]));
      const [de, ate] = q.faixa ?? [0, Infinity];
      achadas = achadas.slice(de, ate + 1).slice(0, limite);
      if (q.colunas !== '*') {
        const pedidas = q.colunas.split(',').map((c) => c.trim());
        achadas = achadas.map((l) => Object.fromEntries(pedidas.map((c) => [c, l[c]])));
      }
      achadas = copia(achadas);
      if (q.unico) {
        if (achadas.length > 1) return { data: null, error: { code: 'PGRST116', message: 'JSON object requested, multiple (or no) rows returned' } };
        return { data: achadas[0] ?? null, error: null };
      }
      return { data: achadas, error: null };
    };

    const api = {
      select(colunas = '*') { if (q.op === 'select') q.colunas = colunas; else q.retornar = true; return api; },
      eq(coluna, valor) { q.filtros.push(['eq', coluna, valor]); return api; },
      in(coluna, valores) { q.filtros.push(['in', coluna, valores]); return api; },
      order(coluna, { ascending = true } = {}) { q.ordem.push([coluna, ascending]); return api; },
      range(de, ate) { q.faixa = [de, ate]; return api; },
      insert(linhas) { q.op = 'insert'; q.linhas = copia([].concat(linhas)); return api; },
      upsert(linhas, { onConflict = 'id' } = {}) { q.op = 'upsert'; q.linhas = copia([].concat(linhas)); q.conflito = onConflict; return api; },
      update(patch) { q.op = 'update'; q.patch = copia(patch); return api; },
      maybeSingle() { q.unico = true; return api; },
      then(resolver, rejeitar) { return Promise.resolve().then(executar).then(resolver, rejeitar); },
    };
    return api;
  }

  return { from: builder, tabelas };
}

module.exports = { supabaseFalso };
