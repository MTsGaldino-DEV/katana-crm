/** Instante em que a prévia sai do ar: fim do último dia de validade, no horário de Brasília. */
export function expiraEm(criada: string, dias: number) {
  const inicio = Date.parse(`${criada}T00:00:00-03:00`);
  if (Number.isNaN(inicio)) throw new Error(`Data inválida na prévia: ${criada} (use AAAA-MM-DD)`);
  return inicio + (dias + 1) * 86_400_000 - 1;
}

export const diaMes = (ms: number) =>
  new Intl.DateTimeFormat("pt-BR", { day: "2-digit", month: "2-digit", timeZone: "America/Sao_Paulo" }).format(ms);
