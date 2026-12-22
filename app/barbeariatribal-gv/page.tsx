import Image from "next/image";
import { ArrowUpRight, Baby, CalendarCheck, MapPin, Palette, Scissors, Sparkles } from "lucide-react";
import { InstagramIcon } from "@/components/icons";
import { PreviaShell } from "@/components/previa-shell";
import { metadadosPrevia } from "@/lib/previa-meta";
import previa from "./previa.json";

/*
  Prévia da Barbearia Tribal (Centro, Governador Valadares/MG). Dados do Instagram (bio, legendas e fotos) e do
  endereço confirmado pelo link do Google Maps no briefing. Contato fica travado (popover "travado") até a página
  ir ao ar.
*/

const SLUG = "barbeariatribal-gv";
const INSTAGRAM = "barbeariatribal.gv";
const LINK_INSTAGRAM = `https://www.instagram.com/${INSTAGRAM}/`;
// Endereço confirmado pelo link do Google Maps do briefing. A bio do Instagram cita um número e bairro
// ligeiramente diferentes (1328, Nossa Sr. das Graças) e uma segunda unidade: não incluídos por não bater
// com o endereço confirmado pelo Maps.
const LINK_MAPS =
  "https://www.google.com/maps/place/Barbearia+Tribal/data=!4m7!3m6!1s0xb1a70551238bb3:0x86d777ce413e4c9c!8m2!3d-18.8488534!4d-41.9497017!16s%2Fg%2F11fx9zyjnn!19sChIJs4sjUQWnsQARnEw-Qc5314Y?hl=pt-BR";
const RUA = "Av. Minas Gerais, 1326";
const BAIRRO = "Centro, Governador Valadares/MG";

export const metadata = metadadosPrevia(previa.nome, SLUG);

const img = (n: string) => `/${SLUG}/${n}`;
const label = "text-[0.68rem] font-semibold tracking-[0.26em] text-gold uppercase";
const row =
  "group flex min-h-[72px] w-full items-center gap-4 rounded-[20px] bg-ink-3 px-5 py-4 text-left ring-1 ring-paper/[0.07] transition-[box-shadow,scale] duration-300 hover:ring-gold/50 active:scale-[0.98]";
const rowIcon =
  "flex size-10 shrink-0 items-center justify-center rounded-full bg-gold/15 text-gold-soft ring-1 ring-gold/30 transition-colors group-hover:bg-gold group-hover:text-ink";
const ext = { target: "_blank", rel: "noopener noreferrer" } as const;
const NEW_TAB = <span className="sr-only"> (abre em nova aba)</span>;

// Cada situação vem de um serviço confirmado pela bio ou pelas legendas do Instagram: corte e barba (maioria
// dos posts), desenho navalhado (post de hairline art), corte infantil (posts com crianças) e cabelo/cor
// feminino (posts com clientes mulheres).
const situacoes = [
  {
    icon: Scissors,
    titulo: "Corte e barba",
    sub: "O clássico bem feito, na régua e na navalha.",
  },
  {
    icon: Sparkles,
    titulo: "Desenho navalhado",
    sub: "Riscos e desenhos na tesoura e na navalha, pro visual sair do comum.",
  },
  {
    icon: Baby,
    titulo: "Corte infantil",
    sub: "Paciência e capricho com os pequenos também.",
  },
  {
    icon: Palette,
    titulo: "Cabelo e cor",
    sub: "Corte, alisamento e coloração também para elas.",
  },
];

// Fontes: "Desde 2005" no próprio logo e na legenda do post de aniversário; "duas unidades" é texto da bio.
const metricas = [
  { valor: "2005", rotulo: "na tesoura desde" },
  { valor: "2", rotulo: "unidades" },
];

function Selo({ size, className = "" }: { size: number; className?: string }) {
  return (
    <Image
      src={img("perfil.jpg")}
      alt="Logo da Barbearia Tribal"
      width={size}
      height={size}
      unoptimized
      className={`rounded-full ring-2 ${className}`}
    />
  );
}

export default function Pagina() {
  return (
    <PreviaShell nome={previa.nome} criada={previa.criada}>
      <header className="relative isolate flex min-h-[min(74svh,620px)] flex-col justify-end overflow-hidden px-5 pb-8">
        <Image
          src={img("post14.jpg")}
          alt="Cliente com corte degradê recém-feito na Barbearia Tribal"
          fill
          unoptimized
          priority
          sizes="(max-width: 480px) 100vw, 480px"
          className="-z-20 object-cover object-[65%_38%]"
        />
        <div
          aria-hidden="true"
          className="absolute inset-0 -z-10 bg-[linear-gradient(180deg,rgb(11_10_9/0.7)_0%,transparent_22%,transparent_40%,rgb(11_10_9/0.85)_70%,#0b0a09_100%)]"
        />

        <div className="absolute top-4 left-5">
          <Selo size={52} className="shadow-[0_4px_18px_rgb(11_10_9/0.7)] ring-gold/70" />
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
          <span className="block animate-[hero-rise_0.9s_ease-out_0.2s_both] font-display text-[0.95rem] font-black tracking-[0.42em] text-gold-soft uppercase motion-reduce:animate-none">
            Barbearia
          </span>
          <span className="block animate-[hero-rise_0.9s_ease-out_0.4s_both] font-script text-[3.6rem] leading-[1.05] text-paper motion-reduce:animate-none">
            Tribal
          </span>
        </h1>
        <p className="mt-1 animate-[hero-rise_0.9s_ease-out_0.6s_both] text-center text-[0.7rem] font-semibold tracking-[0.3em] text-paper/80 uppercase motion-reduce:animate-none">
          Corte · barba · desenhos
        </p>
        <p className="mx-auto mt-3 flex animate-[hero-rise_0.9s_ease-out_0.8s_both] items-center gap-2 rounded-full bg-gold/10 px-4 py-2 text-[0.82rem] font-semibold text-paper ring-1 ring-gold/40 backdrop-blur-sm motion-reduce:animate-none">
          <MapPin aria-hidden="true" className="size-4 text-gold-soft" />
          {BAIRRO}
        </p>
      </header>

      {/* Mastro de barbearia: costura o hero com o resto da página. */}
      <div className="pole h-3.5" aria-hidden="true" />

      <div className="px-5 pt-5">
        <dl className="grid grid-cols-2 divide-x divide-paper/10 border-b border-paper/10 pb-4 text-center">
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
          className="group relative block w-full overflow-hidden rounded-[24px] bg-[radial-gradient(ellipse_at_100%_0%,rgb(201_162_77/0.28),transparent_60%),linear-gradient(160deg,#2a2112,#14120f_70%)] p-5 text-left ring-1 ring-gold/60 shadow-[0_24px_60px_-28px_rgb(201_162_77/0.8)] transition-[box-shadow,scale] duration-300 hover:ring-gold active:scale-[0.98]"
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
            Escolha o serviço e o horário, sem fila e sem esperar resposta.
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
                      ? "min-h-[180px] bg-[linear-gradient(150deg,#e5cc8a,#c9a24d_55%,#8c6a26)] text-ink ring-gold-soft/60"
                      : `${fechaLinha ? "min-h-[150px]" : "min-h-[190px]"} bg-[radial-gradient(ellipse_at_100%_0%,rgb(201_162_77/0.14),transparent_60%)] bg-ink-3 text-paper ring-paper/[0.07] hover:ring-gold/50`
                  }`}
                >
                  <span
                    className={`flex size-11 items-center justify-center rounded-full ring-1 ${
                      destaque ? "bg-ink text-gold-soft ring-ink" : "bg-gold/15 text-gold-soft ring-gold/30"
                    }`}
                  >
                    <Icon className="size-5" aria-hidden="true" />
                  </span>
                  <span
                    className={`relative mt-auto block pt-6 font-display leading-[1.05] font-black ${destaque ? "text-[1.75rem]" : "text-[1.2rem]"}`}
                  >
                    {s.titulo}
                  </span>
                  <span className={`relative mt-1.5 block text-[0.8rem] leading-snug ${destaque ? "text-ink/75" : "text-mute"}`}>
                    {s.sub}
                  </span>
                  <span
                    className={`relative mt-4 flex items-center justify-between border-t pt-3 text-[0.82rem] font-semibold ${
                      destaque ? "border-ink/15" : "border-paper/10"
                    }`}
                  >
                    <span className="inline-flex items-center gap-2">
                      <CalendarCheck className={`size-4 ${destaque ? "" : "text-gold-soft"}`} aria-hidden="true" />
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

      {/*
        Único objeto claro da página: o cartão da casa, recortado como ingresso. Só com o que foi confirmado:
        endereço (link do Maps) e as especialidades citadas na própria bio.
      */}
      <section aria-labelledby="cartao-t" className="px-5 pt-12">
        <h2 id="cartao-t" className={`reveal ${label}`}>
          Cartão da casa
        </h2>
        <div className="reveal relative mt-4 rounded-[24px] bg-paper text-ink shadow-[0_30px_80px_-30px_rgb(201_162_77/0.45)]">
          <div className="flex items-center justify-between gap-3 px-6 pt-6">
            <div>
              <p className="text-[0.62rem] font-bold tracking-[0.26em] text-gold-deep uppercase">Desde 2005</p>
              <p className="mt-1 font-script text-[3rem] leading-none">Barbearia Tribal</p>
            </div>
            <Selo size={56} className="ring-ink/80" />
          </div>

          <dl className="mt-5 px-6">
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
                <span className="block text-[0.95rem] font-semibold">Cortes, barba e desenhos</span>
                <span className="mt-0.5 block text-[0.8rem] text-ink/60">Alisamento e coloração também</span>
              </dd>
            </div>
          </dl>

          {/* Picote do ingresso: linha tracejada com dois recortes nas bordas. */}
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
                {RUA} · {BAIRRO}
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
          Desde 2005 · Governador Valadares/MG
        </p>
      </footer>
    </PreviaShell>
  );
}
