import { ImageResponse } from "next/og";
import { PREVIAS } from "@/lib/previas";

// O cartão que o direct mostra junto do link.
export const dynamic = "force-static";
export const dynamicParams = false;

export function generateStaticParams() {
  return PREVIAS.map(({ slug }) => ({ slug }));
}

export async function GET(_: Request, { params }: RouteContext<"/[slug]/card.png">) {
  const { slug } = await params;
  const p = PREVIAS.find((x) => x.slug === slug)!;
  return new ImageResponse(
    (
      <div
        style={{
          width: "100%",
          height: "100%",
          display: "flex",
          flexDirection: "column",
          alignItems: "center",
          justifyContent: "center",
          background: "#0b0a09",
          color: "#f3ede2",
          border: `16px solid ${p.cor}`,
          textAlign: "center",
          padding: 60,
        }}
      >
        <div style={{ fontSize: 34, color: p.cor, letterSpacing: 8 }}>PRÉVIA FEITA PARA</div>
        <div style={{ fontSize: 96, marginTop: 24, lineHeight: 1.1 }}>{p.nome}</div>
        <div
          style={{ display: "flex", marginTop: 48, padding: "24px 56px", borderRadius: 999, background: p.cor, color: "#0b0a09", fontSize: 40 }}
        >
          Toque para ver
        </div>
      </div>
    ),
    { width: 1200, height: 630 },
  );
}
