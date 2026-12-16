import type { CSSProperties } from "react";
import Image from "next/image";
import { ArrowUpRight, CalendarCheck, Clock, Flame, MapPin, Scissors, Sparkles, Star, UserRound } from "lucide-react";
import { InstagramIcon } from "@/components/icons";
import { PreviaShell } from "@/components/previa-shell";
import { metadadosPrevia } from "@/lib/previa-meta";
import previa from "./previa.json";

/*
  Prévia da Hernandes Barbearia & Visagismo (Governador Valadares/MG). Só dados do Instagram e do Google Maps:
  bio, legendas, endereço, nota 5,0 e fotos do perfil. Contato fica travado (popover "travado") até a página ir ao ar.
*/

const SLUG = "hernandes-visagismo";
const INSTAGRAM = "hernandes.visagismo";
const LINK_INSTAGRAM = `https://www.instagram.com/${INSTAGRAM}/`;
const LINK_MAPS =
  "https://www.google.com/maps/place/HERNANDES+BARBEARIA+%26+VISAGISMO/data=!4m7!3m6!1s0xb1a74abf3a2a37:0xdfc7968aaa5e7c09!8m2!3d-18.8874603!4d-41.9771402!16s%2Fg%2F11qrvdjp3w!19sChIJNyo6v0qnsQARCXxeqoqWx98?hl=pt-BR";
const RUA = "Av. Pecuarista Carlos Machado Rangel, 519";
const BAIRRO = "Castanheiras, Governador Valadares/MG";
// Bio do Instagram.
const HORARIO = [
  { dias: "Seg–Sex", horas: "8h30 às 20h" },
  { dias: "Sábado", horas: "8h às 18h" },
];

export const metadata = metadadosPrevia(previa.nome, SLUG);

// Verde-garrafa e dourado do logo (perfil do Instagram).
const cores = {
  "--color-ink": "#06130b",
  "--color-ink-2": "#0b1f13",
  "--color-ink-3": "#11291a",
  "--color-gold": "#c9a24d",
  "--color-gold-soft": "#e5cc8a",
  "--color-gold-deep": "#a07d2e",
} as CSSProperties;

const img = (n: string) => `/${SLUG}/${n}`;
const label = "text-[0.68rem] font-semibold tracking-[0.26em] text-gold uppercase";
const row =
  "group flex min-h-[72px] w-full items-center gap-4 rounded-[20px] bg-ink-3 px-5 py-4 text-left ring-1 ring-paper/[0.07] transition-[box-shadow,scale] duration-300 hover:ring-gold/50 active:scale-[0.98]";
const rowIcon =
  "flex size-10 shrink-0 items-center justify-center rounded-full bg-gold/15 text-gold-soft ring-1 ring-gold/30 transition-colors group-hover:bg-gold group-hover:text-ink";
const ext = { target: "_blank", rel: "noopener noreferrer" } as const;
const NEW_TAB = <span className="sr-only"> (abre em nova aba)</span>;

// Cada card vem de uma legenda do Instagram do Hernandes.
const situacoes = [
  {
    icon: Sparkles,
    titulo: "Visagismo",
    sub: "Antes da tesoura, ele observa seus traços e escuta como você vive. O corte vem depois.",
  },
  {
    icon: Scissors,
    titulo: "Cabelo",
    sub: "Acabamento no navalhete, com definição na medida certa.",
  },
  {
    icon: UserRound,
    titulo: "Barba",
    sub: "O desenho pensado para valorizar o rosto.",
  },
  {
    icon: Flame,
    titulo: "Terapia de barba",
    sub: "Vapor e toalha, com nutrientes nos fios: mais maciez e brilho, num momento para desacelerar.",
  },
];

// Só o que dá para provar: ano de abertura (post do aniversário), nota do Google e horário da bio.
const metricas = [
  { valor: "2020", rotulo: "aberta desde" },
  { valor: "5,0", rotulo: "nota no Google" },
  { valor: "Seg–Sáb", rotulo: "aberto de" },
];

/*
  "Hernandes" escrito à mão na abertura. A caneta é uma máscara: traços grossos que seguem o miolo das letras da
  Mrs Saint Delafield (viewBox 0 0 400 130, texto em x=200, y=95, 110px) e revelam a tinta por onde passam.
  Trocou fonte, tamanho ou posição do texto: os pontos de TRACOS precisam ser refeitos.
*/
const NOME = "Hernandes";

const TRACOS: number[][] = [[60, 60, 340, 60]];

const INICIO = 0.3; // s
const VELOCIDADE = 420; // unidades do viewBox por segundo, caneta no papel
const NO_AR = 2; // caneta no ar anda esse tanto mais rápido
const LEVANTA = 0.05; // s mínimos de cada levantada
const LARGURA = 9; // largura da caneta no viewBox

const comprimento = (p: number[]) => {
  let s = 0;
  for (let i = 2; i < p.length; i += 2) s += Math.hypot(p[i] - p[i - 2], p[i + 1] - p[i - 1]);
  return s;
};

let relogio = INICIO;
const tracos = TRACOS.map((p, i) => {
  if (i) {
    const a = TRACOS[i - 1];
    relogio += LEVANTA + Math.hypot(p[0] - a[a.length - 2], p[1] - a[a.length - 1]) / (VELOCIDADE * NO_AR);
  }
  const dur = Math.max(comprimento(p) / VELOCIDADE, 0.08);
  const t = { d: "M" + p.join(" "), delay: relogio, dur };
  relogio += dur;
  return t;
});
/** Quando a caneta termina: a tinta inteira entra por cima para cobrir qualquer fresta da máscara. */
const FIM_DA_ASSINATURA = relogio;

const CSS_ASSINATURA = `
.signature{filter:drop-shadow(0 2px 14px rgb(5 5 5/.75))}
.signature text{fill:var(--color-paper)}
.signature .pena path{stroke-dasharray:1 2;stroke-dashoffset:0}
@media (prefers-reduced-motion:no-preference){
.signature .pena path{stroke-dashoffset:1;animation-name:pena;animation-timing-function:linear;animation-fill-mode:forwards}
.signature .tinta-final{opacity:0;animation:tinta-final .3s ease-out forwards}
}
@keyframes pena{to{stroke-dashoffset:0}}
@keyframes tinta-final{to{opacity:1}}
`;

function Assinatura({ className = "" }: { className?: string }) {
  const texto = (
    <text x="200" y="95" textAnchor="middle" fontSize="110">
      {NOME}
    </text>
  );
  return (
    <>
      <style>{CSS_ASSINATURA}</style>
      <svg aria-hidden="true" viewBox="0 0 400 130" className={`signature overflow-visible font-script ${className}`}>
        <defs>
          <mask id="tinta-hernandes" maskUnits="userSpaceOnUse" x="0" y="0" width="400" height="130">
            <g className="pena" fill="none" stroke="#fff" strokeWidth={LARGURA} strokeLinecap="round" strokeLinejoin="round">
              {tracos.map((t) => (
                <path
                  key={t.d}
                  d={t.d}
                  pathLength={1}
                  style={{ animationDelay: `${t.delay.toFixed(2)}s`, animationDuration: `${t.dur.toFixed(2)}s` }}
                />
              ))}
            </g>
          </mask>
        </defs>
        <g mask="url(#tinta-hernandes)">{texto}</g>
        <g className="tinta-final" style={{ animationDelay: `${FIM_DA_ASSINATURA.toFixed(2)}s` }}>
          {texto}
        </g>
      </svg>
    </>
  );
}

function Selo({ size, className = "" }: { size: number; className?: string }) {
  return (
    <Image
      src={img("perfil.jpg")}
      alt="Logo da Hernandes Barbearia & Visagismo"
      width={size}
      height={size}
      unoptimized
      className={`rounded-full ring-2 ${className}`}
    />
  );
}

export default function Pagina() {
  return (
    <PreviaShell nome={previa.nome} criada={previa.criada} cores={cores}>
      <header className="relative isolate flex min-h-[min(74svh,620px)] flex-col justify-end overflow-hidden px-5 pb-8">
        <Image
          src={img("post01.jpg")}
          alt="Hernandes ajustando o cabelo de um cliente durante o corte"
          fill
          unoptimized
          priority
          sizes="(max-width: 480px) 100vw, 480px"
          className="-z-20 object-cover object-[60%_35%]"
        />
        <div
          aria-hidden="true"
          className="absolute inset-0 -z-10 bg-[linear-gradient(180deg,color-mix(in_srgb,var(--color-ink)_75%,transparent)_0%,transparent_22%,transparent_38%,color-mix(in_srgb,var(--color-ink)_85%,transparent)_70%,var(--color-ink)_100%)]"
        />

        <div className="absolute top-4 left-5">
          <Selo size={52} className="shadow-[0_4px_18px_rgb(0_0_0/0.6)] ring-gold/70" />
        </div>
        <a
          href={LINK_INSTAGRAM}
          {...ext}
          className="absolute top-5 right-5 flex size-10 items-center justify-center rounded-full bg-ink/45 text-paper ring-1 ring-paper/20 backdrop-blur-md"
        >
          <InstagramIcon className="size-[18px]" />
          <span className="sr-only">Instagram @{INSTAGRAM} (abre em nova aba)</span>
        </a>

        <h1 className="text-center">
          <span className="block animate-[hero-rise_0.9s_ease-out_0.2s_both] font-display text-[0.8rem] font-black tracking-[0.34em] text-gold-soft uppercase motion-reduce:animate-none">
            Barbearia &amp; Visagismo
          </span>
          <Assinatura className="mx-auto mt-1 block w-full max-w-[370px]" />
          <span className="sr-only">Hernandes Barbearia e Visagismo</span>
        </h1>
        <p className="mt-2 animate-[hero-rise_0.9s_ease-out_0.7s_both] text-center text-[0.64rem] font-semibold tracking-[0.14em] text-paper/80 uppercase motion-reduce:animate-none">
          Cabelo · Barba · Tratamentos · Visagismo
        </p>
        <a
          href={LINK_MAPS}
          {...ext}
          className="mx-auto mt-3 flex animate-[hero-rise_0.9s_ease-out_0.9s_both] items-center gap-2 rounded-full bg-gold/10 px-4 py-2 text-[0.82rem] font-semibold text-paper ring-1 ring-gold/40 backdrop-blur-sm motion-reduce:animate-none"
        >
          <Star aria-hidden="true" className="size-4 fill-gold-soft text-gold-soft" />
          5,0 no Google Maps
          {NEW_TAB}
        </a>
      </header>

      <div className="pole h-3.5" aria-hidden="true" />

      <div className="px-5 pt-5">
        <dl className="grid grid-cols-3 divide-x divide-paper/10 border-b border-paper/10 pb-4 text-center">
          {metricas.map(({ valor, rotulo }) => (
            <div key={rotulo} className="flex flex-col gap-1.5 px-2">
              <dt className="text-[0.68rem] leading-tight text-mute">{rotulo}</dt>
              <dd className="font-display text-[1.4rem] leading-none font-black text-paper">{valor}</dd>
            </div>
          ))}
        </dl>
      </div>

      {/* Agenda: o botão fica travado na prévia. */}
      <div className="px-5 pt-5">
        <button
          type="button"
          popoverTarget="travado"
          className="group relative block w-full overflow-hidden rounded-[24px] bg-[radial-gradient(ellipse_at_100%_0%,color-mix(in_srgb,var(--color-gold)_26%,transparent),transparent_60%),linear-gradient(160deg,#17301f,var(--color-ink-2)_70%)] p-5 text-left ring-1 ring-gold/60 shadow-[0_24px_60px_-28px_color-mix(in_srgb,var(--color-gold)_80%,transparent)] transition-[box-shadow,scale] duration-300 hover:ring-gold active:scale-[0.98]"
        >
          <span className="flex items-center justify-between gap-4">
            <span>
              <span className="flex items-center gap-2 text-[0.62rem] font-bold tracking-[0.22em] text-gold-soft uppercase">
                <span className="relative flex size-1.5" aria-hidden="true">
                  <span className="absolute inline-flex size-full animate-ping rounded-full bg-leaf opacity-75 motion-reduce:animate-none" />
                  <span className="relative inline-flex size-1.5 rounded-full bg-leaf" />
                </span>
                Agendamento online
              </span>
              <span className="mt-2 block font-display text-[1.75rem] leading-[1.05] font-black text-paper">
                Agende seu horário
              </span>
            </span>
            <span className="flex size-12 shrink-0 items-center justify-center rounded-full bg-gold/15 text-gold-soft ring-1 ring-gold/40">
              <CalendarCheck className="size-6" aria-hidden="true" />
            </span>
          </span>
          <span className="mt-2 block text-[0.88rem] leading-snug text-mute">
            Escolha o dia e o horário que cabem na sua rotina, sem esperar resposta.
          </span>
          <span className="mt-4 flex h-[52px] items-center justify-center gap-2 rounded-full bg-gold text-[0.95rem] font-bold text-ink transition-colors group-hover:bg-gold-soft">
            Abrir a agenda
            <ArrowUpRight className="size-4" aria-hidden="true" />
          </span>
        </button>
      </div>

      <section aria-labelledby="procura-t" className="px-5 pt-10">
        <h2 id="procura-t" className={`reveal ${label}`}>
          O que você procura
        </h2>
        <ul className="mt-4 grid grid-cols-2 gap-2">
          {situacoes.map((s, i) => {
            const destaque = i === 0;
            const fechaLinha = i === situacoes.length - 1 && situacoes.length % 2 === 0;
            const Icon = s.icon;
            return (
              <li key={s.titulo} className={`reveal ${destaque || fechaLinha ? "col-span-2" : ""}`}>
                <button
                  type="button"
                  popoverTarget="travado"
                  className={`group relative flex h-full w-full flex-col overflow-hidden rounded-[22px] p-4 text-left ring-1 transition-[box-shadow,scale] duration-300 active:scale-[0.98] ${
                    destaque
                      ? "min-h-[200px] bg-[radial-gradient(ellipse_at_100%_0%,color-mix(in_srgb,var(--color-gold)_22%,transparent),transparent_60%),linear-gradient(160deg,#17301f,var(--color-ink-2)_70%)] ring-gold/60"
                      : "min-h-[200px] bg-ink-3 ring-paper/10 hover:ring-gold/50"
                  }`}
                >
                  <span className="flex size-11 items-center justify-center rounded-full bg-gold/15 text-gold-soft ring-1 ring-gold/40">
                    <Icon className="size-5" aria-hidden="true" />
                  </span>
                  <span
                    className={`mt-auto block pt-8 font-display leading-[1.05] font-black text-paper ${destaque ? "text-[1.75rem]" : "text-[1.2rem]"}`}
                  >
                    {s.titulo}
                  </span>
                  <span className="mt-1.5 block text-[0.8rem] leading-snug text-paper/80">{s.sub}</span>
                  <span className="mt-4 flex items-center justify-between border-t border-paper/20 pt-3 text-[0.82rem] font-semibold text-paper">
                    <span className="inline-flex items-center gap-2">
                      <CalendarCheck className="size-4 text-gold-soft" aria-hidden="true" />
                      Agendar
                    </span>
                    <ArrowUpRight
                      className="size-4 transition-transform duration-300 group-hover:translate-x-0.5 group-hover:-translate-y-0.5"
                      aria-hidden="true"
                    />
                  </span>
                </button>
              </li>
            );
          })}
        </ul>
      </section>

      {/* Único objeto claro da página: horário, endereço e especialidades num cartão para guardar. */}
      <section aria-labelledby="cartao-t" className="px-5 pt-12">
        <h2 id="cartao-t" className={`reveal ${label}`}>
          Cartão da casa
        </h2>
        <div className="reveal relative mt-4 rounded-[24px] bg-paper text-ink shadow-[0_30px_80px_-30px_color-mix(in_srgb,var(--color-gold)_45%,transparent)]">
          <div className="flex items-center justify-between gap-3 px-6 pt-6">
            <div>
              <p className="text-[0.62rem] font-bold tracking-[0.26em] text-gold-deep uppercase">Desde dezembro de 2020</p>
              <p className="mt-1 font-script text-[3.4rem] leading-none">Hernandes</p>
              <p className="text-[0.62rem] font-bold tracking-[0.26em] text-ink/60 uppercase">Barbearia &amp; Visagismo</p>
            </div>
            <Selo size={56} className="ring-ink/80" />
          </div>

          <dl className="mt-5 px-6">
            <div className="grid grid-cols-[1.9rem_1fr] items-baseline border-t border-ink/10 py-3.5">
              <dt>
                <Clock className="size-[18px] translate-y-0.5 text-gold-deep" aria-hidden="true" />
                <span className="sr-only">Horário</span>
              </dt>
              <dd className="grid gap-1">
                {HORARIO.map((h) => (
                  <span key={h.dias} className="flex justify-between gap-3 text-[0.95rem]">
                    <span className="font-semibold">{h.dias}</span>
                    <span>{h.horas}</span>
                  </span>
                ))}
              </dd>
            </div>
            <div className="grid grid-cols-[1.9rem_1fr] items-baseline border-t border-ink/10 py-3.5">
              <dt>
                <MapPin className="size-[18px] translate-y-0.5 text-gold-deep" aria-hidden="true" />
                <span className="sr-only">Endereço</span>
              </dt>
              <dd>
                <span className="block text-[0.95rem] font-semibold">{RUA}</span>
                <span className="mt-0.5 block text-[0.8rem] text-ink/60">{BAIRRO}</span>
              </dd>
            </div>
            <div className="grid grid-cols-[1.9rem_1fr] items-baseline border-t border-ink/10 py-3.5">
              <dt>
                <Scissors className="size-[18px] translate-y-0.5 text-gold-deep" aria-hidden="true" />
                <span className="sr-only">Especialidades</span>
              </dt>
              <dd>
                <span className="block text-[0.95rem] font-semibold">Cabelo · Barba · Tratamentos</span>
                <span className="mt-0.5 block text-[0.8rem] text-ink/60">E visagismo, para o corte combinar com você</span>
              </dd>
            </div>
          </dl>

          {/* Picote do ingresso. */}
          <div className="relative mt-2 border-t-2 border-dashed border-ink/15" aria-hidden="true">
            <span className="absolute -top-3 -left-3 size-6 rounded-full bg-ink" />
            <span className="absolute -top-3 -right-3 size-6 rounded-full bg-ink" />
          </div>

          <div className="px-6 pt-5 pb-6">
            <button
              type="button"
              popoverTarget="travado"
              className="flex h-[52px] w-full items-center justify-center gap-2.5 rounded-full bg-ink text-[0.95rem] font-semibold text-paper transition-[opacity,scale] duration-300 hover:opacity-90 active:scale-[0.97]"
            >
              <CalendarCheck className="size-[18px] text-gold-soft" aria-hidden="true" />
              Garantir meu horário
            </button>
            <p className="mt-3 text-center text-[0.75rem] text-ink/55">Tire um print e tenha sempre à mão.</p>
          </div>
        </div>
      </section>

      <section aria-labelledby="mais-t" className="px-5 pt-12">
        <h2 id="mais-t" className={`reveal ${label}`}>
          Mais
        </h2>
        <div className="reveal mt-4 grid gap-2">
          <a href={LINK_MAPS} {...ext} className={row}>
            <span className="flex-1">
              <span className="block text-[1rem] font-semibold text-paper">Como chegar</span>
              <span className="mt-0.5 block text-[0.82rem] text-mute">
                {RUA} · Castanheiras
              </span>
            </span>
            <span className={rowIcon}>
              <MapPin className="size-[18px]" aria-hidden="true" />
            </span>
            {NEW_TAB}
          </a>
          <a href={LINK_INSTAGRAM} {...ext} className={row}>
            <span className="flex-1">
              <span className="block text-[1rem] font-semibold text-paper">Cortes e bastidores</span>
              <span className="mt-0.5 block text-[0.82rem] text-mute">@{INSTAGRAM}</span>
            </span>
            <span className={rowIcon}>
              <InstagramIcon className="size-[18px]" />
            </span>
            {NEW_TAB}
          </a>
        </div>
      </section>

      {/* Botão fixo na zona do polegar (globals.css, .thumb-cta). */}
      <button
        type="button"
        popoverTarget="travado"
        className="thumb-cta h-[52px] items-center justify-center gap-2.5 rounded-full bg-gold text-[0.95rem] font-bold text-ink shadow-[0_12px_40px_-8px_rgb(0_0_0/0.8)] active:scale-[0.97]"
      >
        <CalendarCheck className="size-[18px]" aria-hidden="true" />
        Agendar horário
      </button>

      <footer className="px-5 pt-14 pb-28 text-center">
        <Selo size={64} className="mx-auto block opacity-90 ring-gold/60" />
        <p className="mt-4 text-[0.7rem] tracking-[0.18em] text-mute uppercase">
          Desde 2020 · Governador Valadares/MG
        </p>
      </footer>
    </PreviaShell>
  );
}
