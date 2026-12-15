import type { Metadata } from "next";
import Image from "next/image";
import { notFound } from "next/navigation";
import { CalendarCheck, MapPin } from "lucide-react";
import { InstagramIcon, WhatsappIcon } from "@/components/icons";
import { PreviaShell } from "@/components/previa-shell";
import { metadadosPrevia } from "@/lib/previa-meta";
import { PREVIAS } from "@/lib/previas";

export const dynamicParams = false;

export function generateStaticParams() {
  return PREVIAS.map(({ slug }) => ({ slug }));
}

const buscar = (slug: string) => PREVIAS.find((p) => p.slug === slug);

export async function generateMetadata({ params }: PageProps<"/[slug]">): Promise<Metadata> {
  const p = buscar((await params).slug);
  return p ? metadadosPrevia(p.nome, p.slug) : {};
}

const linha =
  "flex min-h-[68px] w-full items-center gap-4 rounded-[20px] bg-ink-3 px-5 py-4 text-left ring-1 ring-paper/10 active:scale-[0.98]";

export default async function Pagina({ params }: PageProps<"/[slug]">) {
  const p = buscar((await params).slug);
  if (!p) notFound();

  // A cor da marca substitui o dourado; o tom claro é derivado dela.
  const cores = {
    "--color-gold": p.cor,
    "--color-gold-soft": `color-mix(in srgb, ${p.cor} 60%, white)`,
  } as React.CSSProperties;

  return (
    <PreviaShell nome={p.nome} criada={p.criada} cores={cores}>
      <header className="relative isolate flex min-h-[min(56svh,460px)] flex-col items-center justify-end overflow-hidden px-5 pb-8 text-center">
        {p.foto && <Image src={p.foto} alt="" fill unoptimized priority className="-z-20 object-cover" />}
        <div
          aria-hidden="true"
          className="absolute inset-0 -z-10 bg-[radial-gradient(ellipse_at_50%_0%,color-mix(in_srgb,var(--color-gold)_30%,transparent),transparent_70%),linear-gradient(180deg,transparent_30%,var(--color-ink))]"
        />
        <h1 className="animate-[hero-rise_0.9s_ease-out_both] font-display text-[2.6rem] leading-[1.05] text-balance motion-reduce:animate-none">
          {p.nome}
        </h1>
        <p className="mt-3 flex items-center gap-2 rounded-full bg-gold/10 px-4 py-2 text-[0.82rem] font-semibold ring-1 ring-gold/40">
          <MapPin aria-hidden="true" className="size-4 text-gold-soft" />
          {p.cidade}
        </p>
      </header>

      <div className="pole h-3.5" aria-hidden="true" />

      <div className="grid gap-2 px-5 pt-6">
        {/* Os botões de contato ficam travados até a página ser contratada. */}
        <button
          type="button"
          popoverTarget="travado"
          className="flex h-[56px] items-center justify-center gap-2.5 rounded-full bg-gold text-[1rem] font-bold text-ink active:scale-[0.97]"
        >
          <CalendarCheck className="size-5" aria-hidden="true" />
          Agendar horário
        </button>
        <button type="button" popoverTarget="travado" className={linha}>
          <WhatsappIcon className="size-5 text-gold-soft" />
          <span className="font-semibold">Chamar no WhatsApp</span>
        </button>
      </div>

      <section aria-labelledby="servicos-t" className="px-5 pt-10">
        <h2 id="servicos-t" className="text-[0.68rem] font-semibold tracking-[0.26em] text-gold uppercase">
          Serviços e preços
        </h2>
        <ul className="mt-3">
          {p.servicos.map((s) => (
            <li key={s.nome} className="flex items-baseline gap-2 border-b border-paper/10 py-3.5">
              <span className="font-medium">{s.nome}</span>
              <span className="flex-1" />
              {s.preco !== undefined && (
                <span className="font-semibold text-gold-soft">R$ {s.preco.toFixed(2).replace(".", ",")}</span>
              )}
            </li>
          ))}
        </ul>
      </section>

      <div className="grid gap-2 px-5 pt-10">
        {p.endereco && (
          <a
            href={`https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(`${p.endereco}, ${p.cidade}`)}`}
            target="_blank"
            rel="noopener noreferrer"
            className={linha}
          >
            <MapPin className="size-5 text-gold-soft" aria-hidden="true" />
            <span>
              <span className="block font-semibold">Como chegar</span>
              <span className="block text-[0.82rem] text-mute">{p.endereco}</span>
            </span>
          </a>
        )}
        <a href={`https://www.instagram.com/${p.instagram}/`} target="_blank" rel="noopener noreferrer" className={linha}>
          <InstagramIcon className="size-5 text-gold-soft" />
          <span className="font-semibold">@{p.instagram}</span>
        </a>
      </div>
    </PreviaShell>
  );
}
