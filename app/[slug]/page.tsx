import type { Metadata } from "next";
import Image from "next/image";
import { notFound } from "next/navigation";
import { CalendarCheck, Lock, MapPin, X } from "lucide-react";
import { BotaoInteresse } from "@/components/botao-interesse";
import { Expira } from "@/components/expira";
import { InstagramIcon, WhatsappIcon } from "@/components/icons";
import { diaMes, expiraEm } from "@/lib/previa";
import { FRASE_INTERESSE, MEU_INSTAGRAM, PREVIAS, VALIDADE_DIAS } from "@/lib/previas";

export const dynamicParams = false;

export function generateStaticParams() {
  return PREVIAS.map(({ slug }) => ({ slug }));
}

const buscar = (slug: string) => PREVIAS.find((p) => p.slug === slug);

export async function generateMetadata({ params }: PageProps<"/[slug]">): Promise<Metadata> {
  const p = buscar((await params).slug);
  if (!p) return {};
  const title = `Prévia para ${p.nome}`;
  const description = "Toque para ver como ficaria o link da bio de vocês.";
  return {
    title,
    description,
    openGraph: { title, description, images: [{ url: `/${p.slug}/card.png`, width: 1200, height: 630 }] },
  };
}

const linha =
  "flex min-h-[68px] w-full items-center gap-4 rounded-[20px] bg-ink-3 px-5 py-4 text-left ring-1 ring-paper/10 active:scale-[0.98]";

export default async function Pagina({ params }: PageProps<"/[slug]">) {
  const p = buscar((await params).slug);
  if (!p) notFound();

  const fim = expiraEm(p.criada, VALIDADE_DIAS);
  // A cor da marca substitui o dourado; o tom claro é derivado dela.
  const cores = {
    "--color-gold": p.cor,
    "--color-gold-soft": `color-mix(in srgb, ${p.cor} 60%, white)`,
  } as React.CSSProperties;

  const expirada = (
    <main style={cores} className="mx-auto flex min-h-svh max-w-[480px] flex-col justify-center px-6 text-center">
      <p className="font-display text-[1.8rem] leading-tight">Essa prévia saiu do ar</p>
      <p className="mt-3 mb-6 text-mute">A prévia de {p.nome} ficou disponível até {diaMes(fim)}.</p>
      <BotaoInteresse usuario={MEU_INSTAGRAM} frase="Quero ver a prévia de novo" />
    </main>
  );

  return (
    <Expira fim={fim} aviso={expirada}>
      <div style={cores}>
        <main className="mx-auto max-w-[480px] overflow-x-clip bg-ink pb-40">
          <p className="bg-gold px-4 py-2 text-center text-[0.72rem] font-bold text-ink">
            Prévia feita para {p.nome} · disponível até {diaMes(fim)}
          </p>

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
        </main>

        {/* O botão do funil: fixo, na zona do polegar. */}
        <div className="fixed inset-x-0 bottom-0 z-10 mx-auto max-w-[480px] bg-gradient-to-t from-ink from-65% to-transparent px-5 pt-8 pb-[max(1rem,env(safe-area-inset-bottom))]">
          <BotaoInteresse usuario={MEU_INSTAGRAM} frase={FRASE_INTERESSE} />
        </div>

        <div
          id="travado"
          popover="auto"
          className="m-auto w-[min(88vw,360px)] rounded-[24px] bg-ink-2 p-6 text-center text-paper ring-1 ring-gold/40 backdrop:bg-ink/75"
        >
          <Lock className="mx-auto size-7 text-gold-soft" aria-hidden="true" />
          <p className="mt-3 font-display text-[1.4rem]">Isto é uma prévia</p>
          <p className="mt-2 text-[0.9rem] text-mute">
            Este botão começa a funcionar quando a página vai para o ar, ligado na agenda ou no WhatsApp de vocês.
          </p>
          <button
            type="button"
            popoverTarget="travado"
            popoverTargetAction="hide"
            className="mx-auto mt-4 flex items-center gap-2 rounded-full bg-paper/10 px-5 py-2.5 text-[0.85rem] font-semibold"
          >
            <X className="size-4" aria-hidden="true" />
            Fechar
          </button>
        </div>
      </div>
    </Expira>
  );
}
