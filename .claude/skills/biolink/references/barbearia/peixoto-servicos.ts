// Catálogo da agenda AppBarber (13/12/2026). Preço muda lá: revisar aqui quando mudar.

export type Servico = { nome: string; preco: number; min: number; desc?: string; emAlta?: boolean };

export const catalogo: { grupo: string; itens: Servico[] }[] = [
  {
    grupo: "Cabelo",
    itens: [
      { nome: "Corte", preco: 50, min: 30, emAlta: true },
      { nome: "Corte + Barba", preco: 90, min: 30, desc: "O visual completo", emAlta: true },
      { nome: "Corte + Barboterapia", preco: 100, min: 30, desc: "Corte e o ritual da barba com toalha quente" },
      { nome: "Pezinho", preco: 20, min: 15 },
    ],
  },
  {
    grupo: "Barba e rosto",
    itens: [
      { nome: "Barba", preco: 45, min: 30, emAlta: true },
      { nome: "Barba + Terapia", preco: 55, min: 30, desc: "Barboterapia: toalha quente, vapor e massagem" },
      { nome: "Bigode", preco: 15, min: 30 },
      { nome: "Sobrancelha", preco: 20, min: 15 },
    ],
  },
];

export const brl = (v: number) => `R$ ${v.toFixed(2).replace(".", ",")}`;

/** Preço curto de um serviço do catálogo (ex.: "R$ 50"), para legendas. */
export function precoDe(nome: string) {
  const it = catalogo.flatMap((g) => g.itens).find((i) => i.nome === nome);
  if (!it) throw new Error(`Serviço fora do catálogo: ${nome}`);
  return `R$ ${it.preco}`;
}
