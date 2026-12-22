// Preços, contas do dono e modelos de mensagem, numa linha só de crm_config (ver banco.cjs).

const fail = (status, message) => Object.assign(new Error(message), { status });
const objeto = (v) => Boolean(v) && typeof v === 'object' && !Array.isArray(v);

// Texto de PROSPECCAO.md, seção 3.
const MENSAGENS_PADRAO = {
  abertura: 'Opa, {nome}! Tudo bem?',
  apresentacao: 'Que bom! Faço páginas de link da bio para barbearias. Curti o trabalho de vocês e criei uma prévia com serviços, preços e botão para o cliente agendar direto.\n\nDá uma olhada: {link_previa}',
  antesPreco: 'Que bom que curtiu, mano! Isso é só uma prévia, depois a gente alinha o que você quiser mudar.',
  preco: 'Fica R$ {entrada} + R$ {mensalidade} por mês, e te entrego pronta pra colocar na bio em até 24h. Bora fechar?',
  fechamento: 'Fechou! Me chama aqui no WhatsApp ou me passa o seu para alinhar os detalhes e o pagamento?\n\n{link_whatsapp}',
  follow2: 'Conseguiu dar uma olhada?',
  follow5: 'Quer que eu mude alguma coisa na prévia?',
  follow7: 'Vou tirar a prévia do ar hoje. Se quiser manter, é só me chamar.',
};
const PADRAO = {
  entradaCents: 19700, mensalidadeCents: 2990,
  instagram: '', whatsapp: '', projetoPages: '', enderecoPublicado: '',
  mensagens: MENSAGENS_PADRAO,
};
const PRECOS = ['entradaCents', 'mensalidadeCents'];
const TEXTOS = ['instagram', 'whatsapp', 'projetoPages', 'enderecoPublicado'];
const textoOk = (v) => typeof v === 'string' && v.length <= 5000;

function validar(patch) {
  if (!objeto(patch)) throw fail(400, 'Configuração inválida.');
  for (const [campo, valor] of Object.entries(patch)) {
    if (PRECOS.includes(campo)) {
      if (!Number.isInteger(valor) || valor <= 0) throw fail(400, 'Os preços devem ser números inteiros positivos, em centavos.');
    } else if (TEXTOS.includes(campo)) {
      if (!textoOk(valor)) throw fail(400, `Valor inválido em ${campo}.`);
    } else if (campo === 'mensagens') {
      if (!objeto(valor)) throw fail(400, 'Mensagens inválidas.');
      for (const [nome, texto] of Object.entries(valor)) {
        if (!(nome in MENSAGENS_PADRAO)) throw fail(400, `Mensagem desconhecida: ${nome}.`);
        if (!textoOk(texto)) throw fail(400, `Texto inválido em ${nome}.`);
      }
    } else throw fail(400, `Campo desconhecido: ${campo}.`);
  }
}

function createConfig(banco) {
  let fila = Promise.resolve();

  async function ler() {
    const salvo = await banco.lerConfig();
    if (salvo == null) return structuredClone(PADRAO);
    if (!objeto(salvo)) throw fail(500, 'A configuração gravada no banco está corrompida. Ela foi preservada: corrija a linha de crm_config.');
    return { ...PADRAO, ...salvo, mensagens: { ...MENSAGENS_PADRAO, ...(objeto(salvo.mensagens) ? salvo.mensagens : {}) } };
  }

  return {
    read: ler,
    // ponytail: as gravações deste processo vão em fila; dois PCs salvando no mesmo instante
    // ficam com a última. Pôr compare-and-swap como nos leads se isso acontecer de verdade.
    write(patch) {
      const gravar = fila.then(async () => {
        validar(patch);
        const atual = await ler();
        const novo = { ...atual, ...patch, mensagens: { ...atual.mensagens, ...(patch.mensagens ?? {}) } };
        await banco.gravarConfig(novo);
        return novo;
      });
      fila = gravar.catch(() => {});
      return gravar;
    },
  };
}

module.exports = { createConfig, MENSAGENS_PADRAO };
