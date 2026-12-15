// Metadados e cartão do link, iguais para toda prévia.
import type { Metadata } from "next";
import { ImageResponse } from "next/og";
import { createElement as h } from "react";

export function metadadosPrevia(nome: string, slug: string): Metadata {
  const title = `Prévia para ${nome}`;
  const description = "Toque para ver como ficaria o link da bio de vocês.";
  return {
    title,
    description,
    openGraph: { title, description, images: [{ url: `/${slug}/card.png`, width: 1200, height: 630 }] },
  };
}

/** O cartão que o direct mostra junto do link. */
export function cartaoPrevia(nome: string, cor: string) {
  return new ImageResponse(
    h(
      "div",
      {
        style: {
          width: "100%",
          height: "100%",
          display: "flex",
          flexDirection: "column",
          alignItems: "center",
          justifyContent: "center",
          background: "#0b0a09",
          color: "#f3ede2",
          border: `16px solid ${cor}`,
          textAlign: "center",
          padding: 60,
        },
      },
      h("div", { style: { fontSize: 34, color: cor, letterSpacing: 8 } }, "PRÉVIA FEITA PARA"),
      h("div", { style: { fontSize: 96, marginTop: 24, lineHeight: 1.1 } }, nome),
      h(
        "div",
        {
          style: { display: "flex", marginTop: 48, padding: "24px 56px", borderRadius: 999, background: cor, color: "#0b0a09", fontSize: 40 },
        },
        "Toque para ver",
      ),
    ),
    { width: 1200, height: 630 },
  );
}
