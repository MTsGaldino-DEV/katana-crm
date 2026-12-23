/*
  Catálogo da Hernandes, copiado da agenda online (Booksy). "Equipe" é o preço dos barbeiros; "Hernandes" é o do próprio visagista.
  valor null = "Consultar". aPartir marca preço mínimo.
*/
export type Opcao = { quem?: "Equipe" | "Hernandes"; valor: number | null; tempo: string; aPartir?: boolean };
export type Servico = { nome: string; desc?: string; emAlta?: boolean; opcoes: Opcao[] };
export type Grupo = { grupo: string; nota?: string; itens: Servico[] };

const BRL = new Intl.NumberFormat("pt-BR", { style: "currency", currency: "BRL", minimumFractionDigits: 2 });
export const brl = (v: number | null) => (v === null ? "Consultar" : BRL.format(v));

const PACOTE = "Uso individual, em família ou para presentear. Atendimento de segunda a quinta, válido por 30 dias.";

export const catalogo: Grupo[] = [
  {
    grupo: "Cortes",
    itens: [
      {
        nome: "Corte de cabelo",
        emAlta: true,
        desc: "Disfarçado, social, navalhado ou só de tesoura.",
        opcoes: [
          { quem: "Equipe", valor: 50, tempo: "30 min" },
          { quem: "Hernandes", valor: null, tempo: "40 min" },
        ],
      },
      {
        nome: "Corte simples (máquina, até 2 pentes)",
        desc: "Duas alturas, ex.: pente 2 em cima e pente 1 nos lados. Não vale para disfarçado ou degradê.",
        opcoes: [
          { quem: "Equipe", valor: 30, tempo: "20 min" },
          { quem: "Hernandes", valor: null, tempo: "20 min" },
        ],
      },
      {
        nome: "Acabamento (pezinho)",
        desc: "Quando não precisa cortar o cabelo de novo, só realçar o acabamento.",
        opcoes: [
          { quem: "Equipe", valor: 20, tempo: "15 min" },
          { quem: "Hernandes", valor: 40, tempo: "15 min" },
        ],
      },
      {
        nome: "Corte de cabelo à domicílio",
        desc: "Atendimento no conforto da sua casa. Verifique a disponibilidade ao agendar.",
        opcoes: [{ valor: 100, tempo: "55 min" }],
      },
    ],
  },
  {
    grupo: "Barba",
    itens: [
      {
        nome: "Barboterapia",
        emAlta: true,
        desc: "Protocolo premium: esfoliação da barba e da pele, toalha quente e vaporizador de ozônio, para a saúde da pele e dos fios.",
        opcoes: [
          { quem: "Equipe", valor: 80, tempo: "45 min" },
          { quem: "Hernandes", valor: null, tempo: "45 min" },
        ],
      },
      {
        nome: "Barba toalha quente",
        desc: "Barba modelada, bem desenhada e alinhada.",
        opcoes: [
          { quem: "Equipe", valor: 50, tempo: "40 min" },
          { quem: "Hernandes", valor: null, tempo: "40 min" },
        ],
      },
      {
        nome: "Barba express",
        emAlta: true,
        desc: "Alinhada na máquina de corte ou de acabamento, sem navalha e sem toalha quente.",
        opcoes: [
          { quem: "Equipe", valor: 40, tempo: "25 min" },
          { quem: "Hernandes", valor: null, tempo: "25 min" },
        ],
      },
    ],
  },
  {
    grupo: "Combos",
    itens: [
      {
        nome: "Corte (1 pente) + barba",
        opcoes: [{ valor: 80, tempo: "50 min" }],
      },
      {
        nome: "Corte + barba",
        emAlta: true,
        opcoes: [
          { quem: "Equipe", valor: 100, tempo: "1h" },
          { quem: "Hernandes", valor: null, tempo: "1h 10min" },
        ],
      },
      {
        nome: "Barba + acabamento",
        desc: "Barba e pezinho.",
        opcoes: [
          { quem: "Equipe", valor: 70, tempo: "50 min" },
          { quem: "Hernandes", valor: null, tempo: "50 min" },
        ],
      },
    ],
  },
  {
    grupo: "Visagismo",
    itens: [
      {
        nome: "Consultoria visagista",
        emAlta: true,
        desc: "O serviço mais completo: estilo, beleza e identidade, pensando na imagem pessoal e profissional que você deseja. São 2 encontros, para cabelo, barba e sobrancelha, com entrega de dossiê.",
        opcoes: [{ valor: 1500, tempo: "2h" }],
      },
      {
        nome: "Abordagem visagista",
        desc: "Estilo, beleza e identidade em 1 encontro, aplicados a cabelo, barba e sobrancelha.",
        opcoes: [
          { quem: "Equipe", valor: 300, tempo: "2h" },
          { quem: "Hernandes", valor: 600, tempo: "2h" },
        ],
      },
      {
        nome: "Corte visagista",
        emAlta: true,
        desc: "Respeita a imagem que você deseja, com a explicação dos arquétipos para chegar ao formato certo.",
        opcoes: [
          { quem: "Equipe", valor: 150, tempo: "1h" },
          { quem: "Hernandes", valor: 300, tempo: "1h 10min" },
        ],
      },
      {
        nome: "Barba visagista",
        desc: "Respeita a imagem que você deseja, com a explicação dos arquétipos para entender o formato do rosto.",
        opcoes: [
          { quem: "Equipe", valor: 150, tempo: "1h" },
          { quem: "Hernandes", valor: 300, tempo: "1h 10min" },
        ],
      },
    ],
  },
  {
    grupo: "Terapias",
    itens: [
      {
        nome: "Terapia de barba",
        desc: "Hidratação profunda e relaxante para barbas ressecadas, ásperas ou com frizz: maciez, alinhamento dos fios e pele calma e nutrida.",
        opcoes: [
          { quem: "Equipe", valor: 50, tempo: "15 min" },
          { quem: "Hernandes", valor: 60, tempo: "20 min" },
        ],
      },
      {
        nome: "Terapia capilar",
        desc: "Hidratação profunda e relaxante que repõe nutrientes e devolve maciez, brilho e força a cabelos ressecados, opacos ou sensibilizados.",
        opcoes: [
          { quem: "Equipe", valor: 50, tempo: "15 min" },
          { quem: "Hernandes", valor: 60, tempo: "20 min" },
        ],
      },
    ],
  },
  {
    grupo: "Química",
    itens: [
      {
        nome: "Desondulação | selagem",
        desc: "Deixa o cabelo mais liso, retirando parte das ondulações, num penteado bonito e prático para o dia a dia.",
        opcoes: [
          { quem: "Equipe", valor: 150, tempo: "40 min", aPartir: true },
          { quem: "Hernandes", valor: null, tempo: "40 min" },
        ],
      },
      { nome: "Pigmentação de cabelo", opcoes: [{ valor: 40, tempo: "20 min" }] },
      { nome: "Pigmentação de barba", opcoes: [{ valor: 40, tempo: "20 min" }] },
    ],
  },
  {
    grupo: "Sobrancelha, bigode e higienização",
    itens: [
      {
        nome: "Sobrancelha",
        desc: "Feita na navalha.",
        opcoes: [
          { quem: "Equipe", valor: 20, tempo: "10 min" },
          { quem: "Hernandes", valor: 30, tempo: "10 min" },
        ],
      },
      { nome: "Bigode", desc: "Desenhar e alinhar só o bigode, sem mexer na barba.", opcoes: [{ valor: 15, tempo: "15 min" }] },
      { nome: "Higienização da orelha", desc: "Retirada do excesso de pelos.", opcoes: [{ valor: 30, tempo: "5 min" }] },
      { nome: "Higienização do nariz", desc: "Retirada do excesso de pelos.", opcoes: [{ valor: 30, tempo: "5 min" }] },
    ],
  },
  {
    grupo: "Pacotes de 3 sessões",
    nota: PACOTE,
    itens: [
      { nome: "Pacote 3 cortes", opcoes: [{ valor: 135, tempo: "30 min" }] },
      { nome: "Pacote 3 barbas toalha quente", opcoes: [{ valor: 135, tempo: "40 min" }] },
      { nome: "Pacote 3 cortes + 3 barbas", opcoes: [{ valor: 270, tempo: "1h" }] },
    ],
  },
  {
    grupo: "Pacotes de 5 sessões",
    nota: PACOTE,
    itens: [
      { nome: "Pacote 5 cortes", opcoes: [{ valor: 200, tempo: "30 min" }] },
      { nome: "Pacote 5 barbas express", opcoes: [{ valor: 180, tempo: "30 min" }] },
      { nome: "Pacote 5 barbas toalha quente", opcoes: [{ valor: 200, tempo: "40 min" }] },
      { nome: "Pacote 5 cortes + 5 barbas", opcoes: [{ valor: 400, tempo: "1h" }] },
    ],
  },
];
