/*
  É AQUI que se mexe. Uma prévia nova = um item novo na lista PREVIAS.
  O endereço da prévia é /<slug>: use o @ da barbearia.
*/

/** Seu @ no Instagram, sem o "@". O botão "quanto me custaria?" abre o seu direct. */
export const MEU_INSTAGRAM = process.env.NEXT_PUBLIC_MEU_INSTAGRAM || "SEU_ARROBA";
export const FRASE_INTERESSE = "Curti, quanto me custaria?";
export const VALIDADE_DIAS = 7;

export type Previa = {
  slug: string;
  nome: string;
  cidade: string;
  /** Dia em que você criou (AAAA-MM-DD). A prévia sai do ar VALIDADE_DIAS depois. */
  criada: string;
  /** Cor principal da marca, em hex. */
  cor: string;
  /** @ deles, sem o "@". */
  instagram: string;
  /** Opcional: endereço para o "Como chegar". */
  endereco?: string;
  /** Opcional: foto em public/fotos/, ex.: "/fotos/exemplo.jpg". */
  foto?: string;
  /** Sem preço público? Deixe só o nome. */
  servicos: { nome: string; preco?: number }[];
};

export const PREVIAS: Previa[] = [
  {
    slug: "exemplo",
    nome: "Barbearia Exemplo",
    cidade: "Governador Valadares",
    criada: "2026-12-14",
    cor: "#c9a24d",
    instagram: "instagram",
    endereco: "Rua Exemplo, 100",
    servicos: [
      { nome: "Corte", preco: 40 },
      { nome: "Barba", preco: 35 },
      { nome: "Corte + barba", preco: 60 },
      { nome: "Pezinho", preco: 15 },
    ],
  },
];
