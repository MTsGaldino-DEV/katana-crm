// Dados do cliente. Tudo que não foi confirmado fica como TODO e aparece marcado no site.

// TODO: definir domínio final (não há site atual). Usado em metadata, sitemap, robots e schema.org.
export const SITE_URL = process.env.NEXT_PUBLIC_SITE_URL ?? "http://localhost:3000";

export const site = {
  name: "Lucas Lustosa",
  role: "Advogado Criminalista",
  // TODO: número de inscrição e seccional (UF) da OAB, obrigatório pelo Provimento 205/2021.
  oab: "OAB/[UF] nº [número]",
  // TODO: e-mail profissional.
  email: null as string | null,
  // TODO: telefone fixo do escritório.
  phone: null as string | null,
  instagram: {
    handle: "@criminalistalustosa",
    url: "https://www.instagram.com/criminalistalustosa/",
  },
  whatsapp: {
    // Link de mensagem do WhatsApp Business (não aceita texto pré-preenchido).
    messageLink: "https://wa.me/message/ZPEXY2ENYJXUJ1",
    // TODO: número do WhatsApp em formato internacional só com dígitos (ex.: 5533999999999).
    // Com ele preenchido, todos os botões passam a abrir a conversa com a mensagem já escrita.
    number: "",
  },
  address: {
    street: "R. Pedro Lessa, 115, sala 202",
    district: "Lourdes",
    city: "Governador Valadares",
    state: "MG",
    zip: "35030-440",
    country: "BR",
  },
} as const;

export const addressLine = `${site.address.street}, ${site.address.district}, ${site.address.city}/${site.address.state}, CEP ${site.address.zip}`;

export const mapsQuery = encodeURIComponent(
  `R. Pedro Lessa, 115, ${site.address.district}, ${site.address.city} - ${site.address.state}, ${site.address.zip}`,
);

export const DEFAULT_WA_MESSAGE = "Olá, Dr. Lucas. Vim pelo site e gostaria de falar sobre um caso.";

/** Link do WhatsApp. Com número configurado, abre com a mensagem pronta; sem ele, usa o link de mensagem. */
export function whatsappUrl(text: string = DEFAULT_WA_MESSAGE) {
  return site.whatsapp.number
    ? `https://wa.me/${site.whatsapp.number}?text=${encodeURIComponent(text)}`
    : site.whatsapp.messageLink;
}

export const canPrefillWhatsapp = site.whatsapp.number !== "";

export const nav = [
  { href: "#urgente", label: "Urgente" },
  { href: "#areas", label: "Áreas de atuação" },
  { href: "#sobre", label: "Sobre" },
  { href: "#atendimento", label: "Atendimento" },
  { href: "#conteudo", label: "Vídeos" },
  { href: "#contato", label: "Contato" },
];
