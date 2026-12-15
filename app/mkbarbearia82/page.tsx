import Image from "next/image";
import { CalendarCheck, MapPin, MessageCircle, Star } from "lucide-react";
import { InstagramIcon } from "@/components/icons";
import { PreviaShell } from "@/components/previa-shell";
import { metadadosPrevia } from "@/lib/previa-meta";
import previa from "./previa.json";

const SLUG = "mkbarbearia82";
const INSTAGRAM = "mkbarbearia82";
// Endereço confirmado pelo dono: o do Google Maps.
const ENDERECO = "Av. JK, 2689 - Vila Rica, Governador Valadares - MG, 35045-250";
const LINK_MAPS = "https://maps.app.goo.gl/uCqtJtAy4HNU9T3G7";
const LEMA = "Fé, foco e atitude!";

export const metadata = metadadosPrevia(previa.nome, SLUG);

const linha =
  "flex min-h-[68px] w-full items-center gap-4 rounded-[20px] bg-ink-3 px-5 py-4 text-left ring-1 ring-paper/10 active:scale-[0.98]";

const trabalhos = [
  { src: `/${SLUG}/post03-1.jpg`, alt: "Corte degradê visto de perfil", classe: "col-span-2 aspect-[4/3]", pos: "object-[50%_35%]" },
  { src: `/${SLUG}/post05-1.jpg`, alt: "Barbeiro finalizando o corte de um cliente", classe: "aspect-square", pos: "object-center" },
  { src: `/${SLUG}/post06-1.jpg`, alt: "Corte e barba de um cliente, de perfil", classe: "aspect-square", pos: "object-[40%_40%]" },
];

export default function Pagina() {
  return (
    <PreviaShell nome={previa.nome} criada={previa.criada}>
      <header className="relative isolate flex min-h-[min(62svh,500px)] flex-col items-center justify-end overflow-hidden px-5 pb-8 text-center">
        <Image
          src={`/${SLUG}/perfil.jpg`}
          alt="Barbeiro da MK Barbearia cortando o cabelo de um cliente"
          fill
          unoptimized
          priority
          className="-z-20 object-cover object-[40%_30%]"
        />
        <div
          aria-hidden="true"
          className="absolute inset-0 -z-10 bg-[radial-gradient(ellipse_at_50%_0%,color-mix(in_srgb,var(--color-gold)_30%,transparent),transparent_70%),linear-gradient(180deg,transparent_30%,var(--color-ink))]"
        />
        <a
          href={`https://www.instagram.com/${INSTAGRAM}/`}
          target="_blank"
          rel="noopener noreferrer"
          className="absolute top-4 right-4 flex items-center gap-2 rounded-full bg-ink/60 px-3.5 py-2 text-[0.78rem] font-semibold ring-1 ring-paper/20 backdrop-blur"
        >
          <InstagramIcon className="size-4" />@{INSTAGRAM}
        </a>
        <h1 className="animate-[hero-rise_0.9s_ease-out_both] font-display text-[2.6rem] leading-[1.05] text-balance motion-reduce:animate-none">
          {previa.nome}
        </h1>
        <p className="mt-2 text-[1.02rem] font-medium text-paper/90">{LEMA}</p>
        <div className="mt-4 flex flex-wrap items-center justify-center gap-2">
          <p className="flex items-center gap-2 rounded-full bg-gold/10 px-4 py-2 text-[0.82rem] font-semibold ring-1 ring-gold/40">
            <Star aria-hidden="true" className="size-4 fill-gold-soft text-gold-soft" />
            5,0 no Google Maps
          </p>
          <p className="flex items-center gap-2 rounded-full bg-gold/10 px-4 py-2 text-[0.82rem] font-semibold ring-1 ring-gold/40">
            <MapPin aria-hidden="true" className="size-4 text-gold-soft" />
            Governador Valadares
          </p>
        </div>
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
          <MessageCircle className="size-5 text-gold-soft" aria-hidden="true" />
          <span className="font-semibold">Falar com a barbearia</span>
        </button>
      </div>

      <section aria-labelledby="trabalhos-t" className="px-5 pt-10">
        <h2 id="trabalhos-t" className="text-[0.68rem] font-semibold tracking-[0.26em] text-gold uppercase">
          Trabalhos
        </h2>
        <ul className="mt-3 grid grid-cols-2 gap-2">
          {trabalhos.map((t) => (
            <li key={t.src} className={`relative overflow-hidden rounded-[20px] ring-1 ring-paper/10 ${t.classe}`}>
              <Image src={t.src} alt={t.alt} fill unoptimized sizes="(max-width: 480px) 100vw, 480px" className={`object-cover ${t.pos}`} />
            </li>
          ))}
        </ul>
      </section>

      <section aria-labelledby="chegar-t" className="grid gap-2 px-5 pt-10">
        <h2 id="chegar-t" className="mb-1 text-[0.68rem] font-semibold tracking-[0.26em] text-gold uppercase">
          Como chegar
        </h2>
        <a href={LINK_MAPS} target="_blank" rel="noopener noreferrer" className={linha}>
          <MapPin className="size-5 shrink-0 text-gold-soft" aria-hidden="true" />
          <span>
            <span className="block font-semibold">Abrir no Google Maps</span>
            <span className="block text-[0.82rem] text-mute">{ENDERECO}</span>
          </span>
        </a>
        <a href={`https://www.instagram.com/${INSTAGRAM}/`} target="_blank" rel="noopener noreferrer" className={linha}>
          <InstagramIcon className="size-5 text-gold-soft" />
          <span className="font-semibold">@{INSTAGRAM}</span>
        </a>
      </section>
    </PreviaShell>
  );
}
