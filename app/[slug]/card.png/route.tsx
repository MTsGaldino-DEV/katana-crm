import { cartaoPrevia } from "@/lib/previa-meta";
import { PREVIAS } from "@/lib/previas";

export const dynamic = "force-static";
export const dynamicParams = false;

export function generateStaticParams() {
  return PREVIAS.map(({ slug }) => ({ slug }));
}

export async function GET(_: Request, { params }: RouteContext<"/[slug]/card.png">) {
  const { slug } = await params;
  const p = PREVIAS.find((x) => x.slug === slug)!;
  return cartaoPrevia(p.nome, p.cor);
}
