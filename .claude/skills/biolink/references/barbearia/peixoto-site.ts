// Dados da barbearia. Fontes: Instagram @barbeariapeixoto1999, agenda AppBarber e Google Maps (13/12/2026).

export const site = {
  name: "Barbearia Peixoto",
  since: 1999,
  owner: "Erivelton Peixoto",
  barbeiros: ["Erivelton", "João", "Roberty"],
  instagram: {
    handle: "@barbeariapeixoto1999",
    url: "https://www.instagram.com/barbeariapeixoto1999/",
  },
  // Agenda online na AppBarber (serviço, barbeiro e horário).
  agenda: "https://sites.appbarber.com.br/barbeariapeixot-4zm3",
  whatsapp: {
    // (33) 99986-8133, só dígitos com 55 e DDD.
    number: "5533999868133",
    display: "(33) 99986-8133",
  },
  google: { nota: "5,0", avaliacoes: 103 },
  maps: "https://maps.app.goo.gl/hN3VQDt9NgdeuyLT6",
  address: {
    street: "Rua Benjamin Constant, 782",
    district: "Centro",
    city: "Governador Valadares",
    state: "MG",
  },
  // Horário do Google Maps. A AppBarber mostra só terça: conferir com a barbearia.
  horario: [
    { dias: "Segunda a sexta", horas: "8h às 19h" },
    { dias: "Sábado", horas: "8h às 17h" },
    { dias: "Domingo", horas: "Fechado" },
  ],
  pagamento: "Pix, cartão de crédito, débito e dinheiro",
} as const;

const utm = "utm_source=instagram&utm_medium=bio&utm_campaign=links";
export const AGENDA_URL = `${site.agenda}?${utm}`;

/** WhatsApp da barbearia com a mensagem já escrita. */
export function whatsappUrl(text: string) {
  return `https://wa.me/${site.whatsapp.number}?text=${encodeURIComponent(text)}`;
}
