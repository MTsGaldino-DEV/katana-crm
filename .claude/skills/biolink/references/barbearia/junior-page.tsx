import { existsSync } from "node:fs";
import path from "node:path";
import type { Metadata } from "next";
import { Mrs_Saint_Delafield } from "next/font/google";
import Image from "next/image";
import { ArrowUpRight, CalendarCheck, ChevronRight, Crown, Flame, MapPin, ReceiptText, Scissors, Sparkles, Ticket, X } from "lucide-react";
import { Assinatura } from "@/components/assinatura";
import { HeroVideo } from "@/components/hero-video";
import { InstagramIcon, WhatsappIcon } from "@/components/icons";
import heroPoster from "@/public/images/junior-hero-poster.webp";
import { brl, catalogo, precoDe } from "@/lib/servicos";
import { AGENDA_URL, mapsQuery, site, whatsappUrl } from "@/lib/site";

/*
  Link da bio do Instagram da Barbershop Junior: só direciona. Coluna de celular (480px), o reels da barbearia
  no topo (com a música) e, logo abaixo, a agenda online e os atalhos para conversar.
  Sem GSAP/Lenis: só CSS e o botão de som, para abrir na hora vindo do Instagram.
*/

export const metadata: Metadata = {
  title: "Barbershop Junior · Links",
  description:
    "Barbearia de cortes personalizados em Governador Valadares/MG, desde 2020. Agende seu horário online ou fale com a gente.",
  alternates: { canonical: "/links" },
};

/*
  Vídeo do hero: o próprio reels da barbearia (fachada, poste, tesoura, salão, lampião, degradê), já editado
  no ritmo da música. Só reduzido para 540x960 com o áudio em 96 kbps (original em _work/original.mp4).
  Por baixo fica um quadro da fachada, que aparece na hora. Sem o arquivo, fica só o quadro.
*/
const HERO_VIDEO = "/video/junior-hero.mp4";
const hasHeroVideo = existsSync(path.join(process.cwd(), "public", HERO_VIDEO));

const MSG_BIO = "Fala, Junior! Vim pelo Instagram e quero marcar um horário.";

/*
  A pessoa toca no que quer e a conversa já começa com contexto. Agendar o corte fica no card da agenda,
  acima; aqui o destaque são os planos mensais (cliente fixo), e cada serviço abre o WhatsApp com a mensagem pronta.
*/
const servicos = [
  {
    icon: Ticket,
    titulo: "Planos mensais",
    sub: "Corte sempre em dia, com benefícios exclusivos para assinantes",
    msg: "Fala, Junior! Vim pelo Instagram e quero saber como funcionam os planos mensais.",
    acao: "Quero saber dos planos",
  },
  {
    icon: Scissors,
    titulo: "Corte personalizado",
    sub: "Degradê, social, texturizado",
    msg: "Fala, Junior! Vim pelo Instagram e quero um corte personalizado. Posso mandar uma foto de referência?",
    acao: "Chamar",
  },
  {
    icon: Sparkles,
    titulo: "Barboterapia",
    sub: "O ritual completo da barba",
    msg: "Fala, Junior! Vim pelo Instagram e quero fazer a barboterapia.",
    acao: "Chamar",
  },
  {
    icon: Crown,
    titulo: "Corte + barba",
    sub: "Combo Supremo, o visual completo",
    msg: "Fala, Junior! Vim pelo Instagram e quero fazer corte e barba.",
    acao: "Chamar",
  },
];

// ponytail: dicas gerais de manutenção. Confirmar o intervalo de retoque com o Junior antes de publicar.
const cuidados = [
  { titulo: "Retoque a cada 15 dias", base: "O degradê e o pezinho são os primeiros a crescer" },
  { titulo: "Lave com água morna", base: "Água muito quente resseca o couro cabeludo" },
  { titulo: "Pouca pomada, bem espalhada", base: "Aqueça nas mãos antes de passar" },
  { titulo: "Barba com óleo todo dia", base: "Fios macios e sem coceira" },
];

// O que ajuda a decidir: tempo de casa, agendar a qualquer hora e formação. Fontes: Instagram e agenda Cashbarber.
const METRICAS_CONFIRMADAS = true;
const metricas = [
  { valor: String(site.since), rotulo: "cortando desde" },
  { valor: "24h", rotulo: "agenda online aberta" },
  { valor: "UK · PT", rotulo: "formação internacional" },
];

const ext = { target: "_blank", rel: "noopener noreferrer" } as const;
const NEW_TAB = <span className="sr-only"> (abre em nova aba)</span>;

const signature = Mrs_Saint_Delafield({ weight: "400", subsets: ["latin"], display: "swap" });

const label = "text-[0.68rem] font-semibold tracking-[0.26em] text-gold uppercase";
const row =
  "group flex min-h-[72px] items-center gap-4 rounded-[20px] bg-ink-3 px-5 py-4 ring-1 ring-paper/[0.07] transition-[box-shadow,scale] duration-300 hover:ring-gold/50 active:scale-[0.98]";
const rowIcon =
  "flex size-10 shrink-0 items-center justify-center rounded-full bg-gold/15 text-gold-soft ring-1 ring-gold/30 transition-colors group-hover:bg-gold group-hover:text-ink";

function Row({ href, titulo, sub, icon }: { href: string; titulo: string; sub: string; icon: React.ReactNode }) {
  return (
    <a href={href} {...ext} className={row}>
      <span className="flex-1">
        <span className="block text-[1rem] font-semibold text-paper">{titulo}</span>
        <span className="mt-0.5 block text-[0.82rem] text-mute">{sub}</span>
      </span>
      <span className={rowIcon}>{icon}</span>
      {NEW_TAB}
    </a>
  );
}

// Marca em texto, na letra da fachada. TODO: trocar pelo arquivo do logo (selo redondo dourado) quando chegar.
function Wordmark({ className = "" }: { className?: string }) {
  return (
    <span className={`inline-flex flex-col items-center leading-none ${className}`}>
      <span className="font-display text-[1.2rem] text-gold-soft">Barbershop</span>
      <span className="mt-1 flex w-full items-center gap-1.5 text-[0.5rem] font-bold tracking-[0.42em] text-paper">
        <span className="h-px flex-1 bg-gold/70" aria-hidden="true" />
        JUNIOR
        <span className="h-px flex-1 bg-gold/70" aria-hidden="true" />
      </span>
    </span>
  );
}

// Quadro da fachada: aparece na hora e fica no lugar do vídeo sem o arquivo ou com movimento reduzido.
const heroImg = (
        <Image
          src={heroPoster}
          alt="Fachada da Barbershop Junior com o letreiro preto e o ano de fundação, 2020"
          fill
          loading="eager"
          fetchPriority="high"
          sizes="(max-width: 480px) 100vw, 480px"
          className="object-cover"
        />
);

export default function Links() {
  return (
    <>
      {/* Desktop: a fachada desfocada atrás do "celular". */}
      <div aria-hidden="true" className="fixed inset-0 -z-10 hidden sm:block">
        <Image src={heroPoster} alt="" fill sizes="100vw" className="scale-110 object-cover opacity-25 blur-2xl" />
        <div className="absolute inset-0 bg-[radial-gradient(ellipse_at_50%_30%,transparent,#0b0a09_75%)]" />
      </div>

      <main
        id="conteudo-principal"
        className="mx-auto max-w-[480px] overflow-x-clip bg-ink sm:my-8 sm:overflow-clip sm:rounded-[32px] sm:shadow-[0_40px_120px_-40px_rgb(201_162_77/0.35)] sm:ring-1 sm:ring-paper/10"
      >
        {/* Curto de propósito: a agenda começa a aparecer na primeira tela. */}
        <header className="relative isolate flex min-h-[min(74svh,620px)] flex-col justify-end overflow-hidden px-5 pb-8">
          {hasHeroVideo ? (
            <HeroVideo src={HERO_VIDEO} poster={heroPoster.src}>
              {heroImg}
            </HeroVideo>
          ) : (
            <div className="absolute inset-0 -z-10">{heroImg}</div>
          )}
          <div
            aria-hidden="true"
            className="absolute inset-0 -z-10 bg-[linear-gradient(180deg,rgb(11_10_9/0.7)_0%,transparent_22%,transparent_42%,rgb(11_10_9/0.85)_72%,#0b0a09_100%)]"
          />

          <div className="absolute top-5 left-5">
            <Wordmark className="drop-shadow-[0_2px_10px_rgb(11_10_9/0.8)]" />
          </div>
          <a
            href={site.instagram.url}
            {...ext}
            className="absolute top-5 right-5 flex size-10 items-center justify-center rounded-full bg-ink/45 text-paper ring-1 ring-paper/20 backdrop-blur-md"
          >
            <InstagramIcon className="size-[18px]" />
            <span className="sr-only">Instagram {site.instagram.handle} (abre em nova aba)</span>
          </a>

          <h1 className="leading-none">
            <span className="sr-only">Barbershop Junior</span>
            <Assinatura className={`${signature.className} mx-auto block w-[min(80vw,340px)]`} />
          </h1>
          <p className="mt-1 animate-[hero-rise_0.9s_ease-out_2.4s_both] text-center text-[0.7rem] font-semibold tracking-[0.3em] text-gold-soft uppercase motion-reduce:animate-none">
            Barbearia · cortes personalizados
          </p>
          <p className="mx-auto mt-3 flex animate-[hero-rise_0.9s_ease-out_2.6s_both] items-center gap-2 rounded-full bg-gold/10 px-4 py-2 text-[0.82rem] font-semibold text-paper ring-1 ring-gold/40 backdrop-blur-sm motion-reduce:animate-none">
            <MapPin aria-hidden="true" className="size-4 text-gold-soft" />
            Governador Valadares · desde {site.since}
          </p>
        </header>

        {/* Mastro de barbearia: costura o hero com o resto da página. */}
        <div className="pole h-3.5" aria-hidden="true" />

        <div className="px-5 pt-5">
          <dl className="grid grid-cols-3 divide-x divide-paper/10 border-b border-paper/10 pb-4 text-center">
            {metricas.map(({ valor, rotulo }) => (
              <div key={rotulo} className="flex flex-col-reverse justify-end gap-1.5 px-2">
                <dt className="text-[0.68rem] leading-tight text-mute">{rotulo}</dt>
                <dd className="font-display text-[1.25rem] leading-none text-gold-soft">{valor}</dd>
              </div>
            ))}
          </dl>
          {!METRICAS_CONFIRMADAS && (
            <p className="mt-2 text-center text-[0.62rem] text-paper/40">Números de exemplo, a confirmar.</p>
          )}
        </div>

        {/* Primeiro link e o de maior peso: a agenda online (o funil da Cashbarber). */}
        <div className="px-5 pt-5">
          <a
            href={AGENDA_URL}
            {...ext}
            className="group relative block overflow-hidden rounded-[24px] bg-[radial-gradient(ellipse_at_100%_0%,rgb(229_204_138/0.28),transparent_60%),linear-gradient(160deg,#2a2112,#14120f_70%)] p-5 ring-1 ring-gold/60 shadow-[0_24px_60px_-28px_rgb(201_162_77/0.8)] transition-[box-shadow,scale] duration-300 hover:ring-gold active:scale-[0.98]"
          >
            <span className="flex items-center justify-between gap-4">
              <span>
                <span className="flex items-center gap-2 text-[0.62rem] font-bold tracking-[0.22em] text-gold-soft uppercase">
                  <span className="relative flex size-1.5" aria-hidden="true">
                    <span className="absolute inline-flex size-full animate-ping rounded-full bg-leaf opacity-75 motion-reduce:animate-none" />
                    <span className="relative inline-flex size-1.5 rounded-full bg-leaf" />
                  </span>
                  Agenda aberta
                </span>
                <span className="mt-2 block font-display text-[1.75rem] leading-[1.05] text-paper">Agende seu horário</span>
              </span>
              <span className="flex size-12 shrink-0 items-center justify-center rounded-full bg-gold/15 text-gold-soft ring-1 ring-gold/40">
                <CalendarCheck className="size-6" aria-hidden="true" />
              </span>
            </span>
            <span className="mt-2 block text-[0.88rem] leading-snug text-mute">
              Escolha o serviço, o barbeiro e o horário. Na primeira vez, crie sua conta; depois é só tocar e marcar.
            </span>
            <span className="mt-4 flex h-[52px] items-center justify-center gap-2 rounded-full bg-gold text-[0.95rem] font-bold text-ink transition-colors group-hover:bg-gold-soft">
              Abrir a agenda
              <ArrowUpRight className="size-4" aria-hidden="true" />
            </span>
            {NEW_TAB}
          </a>
        </div>

        {/*
          Catálogo de serviços: o botão abre uma gaveta com os preços da agenda (Popover API nativa, sem JS).
          Fecha pelo X, tocando fora ou no Esc.
        */}
        <div className="px-5 pt-2">
          <button
            type="button"
            popoverTarget="catalogo"
            className={`${row} w-full text-left`}
          >
            <span className="flex-1">
              <span className="block text-[1rem] font-semibold text-paper">Serviços e preços</span>
              <span className="mt-0.5 block text-[0.82rem] text-mute">
                Corte {precoDe("Corte")} · Barba {precoDe("Barba")} · Corte + barba {precoDe("Combo Supremo")}
              </span>
            </span>
            <span className={rowIcon}>
              <ReceiptText className="size-[18px]" aria-hidden="true" />
            </span>
          </button>
        </div>

        <div
          id="catalogo"
          popover="auto"
          aria-labelledby="catalogo-t"
          className="catalogo inset-x-0 top-auto bottom-0 mx-auto mb-0 max-h-[88svh] w-full max-w-[480px] overflow-y-auto overscroll-contain rounded-t-[28px] bg-ink-2 p-0 text-paper ring-1 ring-gold/30 backdrop:bg-ink/75 backdrop:backdrop-blur-sm"
        >
          <div className="sticky top-0 z-10 flex items-center justify-between bg-ink-2/95 px-5 pt-5 pb-4 backdrop-blur-md">
            <div>
              <p className={label}>Catálogo</p>
              <h2 id="catalogo-t" className="mt-1.5 font-display text-[1.6rem] leading-none text-paper">
                Serviços e preços
              </h2>
            </div>
            <button
              type="button"
              popoverTarget="catalogo"
              popoverTargetAction="hide"
              className="flex size-10 items-center justify-center rounded-full bg-paper/10 text-paper ring-1 ring-paper/15"
            >
              <X className="size-5" aria-hidden="true" />
              <span className="sr-only">Fechar</span>
            </button>
          </div>

          <div className="px-5 pb-4">
            {catalogo.map(({ grupo, itens }) => (
              <section key={grupo} className="pt-4">
                <h3 className="flex items-center gap-3 text-[0.66rem] font-bold tracking-[0.24em] text-gold-soft uppercase">
                  {grupo}
                  <span className="h-px flex-1 bg-gold/25" aria-hidden="true" />
                </h3>
                <ul className="mt-1">
                  {itens.map((it) => (
                    <li key={it.nome} className="border-b border-paper/[0.06] py-3 text-[0.95rem]">
                      <div className="flex items-baseline gap-2">
                        <span className="font-medium">{it.nome}</span>
                        {it.emAlta && (
                          <span className="inline-flex items-center gap-1 self-center rounded-full bg-gold/15 px-2 py-0.5 text-[0.6rem] font-bold tracking-[0.12em] text-gold-soft uppercase ring-1 ring-gold/30">
                            <Flame className="size-3" aria-hidden="true" />
                            Em alta
                          </span>
                        )}
                        <span className="flex-1 translate-y-[-0.2em] border-b border-dotted border-paper/15" aria-hidden="true" />
                        <span className="text-right whitespace-nowrap">
                          {it.aPartir && <span className="mr-1 text-[0.72rem] text-mute">a partir de</span>}
                          <span className="font-semibold text-gold-soft">{brl(it.preco)}</span>
                        </span>
                      </div>
                      {it.desc && <p className="mt-0.5 text-[0.78rem] text-mute">{it.desc}</p>}
                    </li>
                  ))}
                </ul>
              </section>
            ))}
            <p className="pt-4 text-[0.75rem] leading-relaxed text-mute">
              Preços da agenda online. Nos serviços &quot;a partir de&quot;, o valor final depende do comprimento e do volume
              do cabelo.
            </p>
          </div>

          <div className="sticky bottom-0 bg-gradient-to-t from-ink-2 from-60% to-transparent px-5 pt-6 pb-[max(1.25rem,env(safe-area-inset-bottom))]">
            <a
              href={AGENDA_URL}
              {...ext}
              className="flex h-[52px] items-center justify-center gap-2.5 rounded-full bg-gold text-[0.95rem] font-bold text-ink transition-colors hover:bg-gold-soft active:scale-[0.97]"
            >
              <CalendarCheck className="size-[18px]" aria-hidden="true" />
              Escolher e agendar
              <ChevronRight className="size-4" aria-hidden="true" />
              {NEW_TAB}
            </a>
          </div>
        </div>

        <section aria-labelledby="servicos-t" className="px-5 pt-10">
          <h2 id="servicos-t" className={`reveal ${label}`}>
            O que você precisa
          </h2>
          {/* Um card por serviço. Os planos ocupam a linha inteira e vêm em dourado; o último ímpar também fecha a linha. */}
          <ul className="mt-4 grid grid-cols-2 gap-2">
            {servicos.map((sv, i) => {
              const destaque = i === 0;
              const fechaLinha = i === servicos.length - 1 && servicos.length % 2 === 0;
              const Icon = sv.icon;
              return (
                <li key={sv.titulo} className={`reveal ${destaque || fechaLinha ? "col-span-2" : ""}`}>
                  <a
                    href={whatsappUrl(sv.msg)}
                    {...ext}
                    className={`group relative flex h-full flex-col overflow-hidden rounded-[22px] p-4 ring-1 transition-[box-shadow,scale] duration-300 active:scale-[0.98] ${
                      destaque
                        ? "min-h-[170px] bg-[linear-gradient(150deg,#e5cc8a,#c9a24d_55%,#8c6a26)] text-ink ring-gold-soft/60"
                        : `${fechaLinha ? "min-h-[150px]" : "min-h-[190px]"} bg-[radial-gradient(ellipse_at_100%_0%,rgb(201_162_77/0.14),transparent_60%)] bg-ink-3 text-paper ring-paper/[0.07] hover:ring-gold/50`
                    }`}
                  >
                    {destaque && (
                      <Ticket
                        aria-hidden="true"
                        className="pointer-events-none absolute -right-6 -bottom-8 size-40 rotate-[-20deg] text-ink/10"
                        strokeWidth={1.25}
                      />
                    )}
                    <span
                      className={`flex size-11 items-center justify-center rounded-full ring-1 ${
                        destaque ? "bg-ink text-gold-soft ring-ink" : "bg-gold/15 text-gold-soft ring-gold/30"
                      }`}
                    >
                      <Icon className="size-5" aria-hidden="true" />
                    </span>
                    <span
                      className={`relative mt-auto block pt-6 font-display leading-[1.05] ${destaque ? "text-[1.75rem]" : "text-[1.2rem]"}`}
                    >
                      {sv.titulo}
                    </span>
                    <span className={`relative mt-1.5 block text-[0.8rem] leading-snug ${destaque ? "text-ink/75" : "text-mute"}`}>
                      {sv.sub}
                    </span>
                    <span
                      className={`relative mt-4 flex items-center justify-between border-t pt-3 text-[0.82rem] font-semibold ${
                        destaque ? "border-ink/15" : "border-paper/10"
                      }`}
                    >
                      <span className="inline-flex items-center gap-2">
                        <WhatsappIcon className={`size-4 ${destaque ? "" : "text-gold-soft"}`} />
                        {sv.acao}
                      </span>
                      <ArrowUpRight
                        className="size-4 transition-transform duration-300 group-hover:translate-x-0.5 group-hover:-translate-y-0.5"
                        aria-hidden="true"
                      />
                    </span>
                    {NEW_TAB}
                  </a>
                </li>
              );
            })}
          </ul>
        </section>

        {/*
          Único objeto claro da página: um cartão de cuidados recortado como ingresso.
          Útil depois do corte, dá vontade de guardar (print) e lembra de voltar.
        */}
        <section aria-labelledby="cuidados-t" className="px-5 pt-12">
          <h2 id="cuidados-t" className={`reveal ${label}`}>
            Depois do corte
          </h2>
          <div className="reveal relative mt-4 rounded-[24px] bg-paper text-ink shadow-[0_30px_80px_-30px_rgb(201_162_77/0.45)]">
            <div className="flex items-start justify-between px-6 pt-6">
              <div>
                <p className="text-[0.62rem] font-bold tracking-[0.26em] text-gold-deep uppercase">Cartão de bolso</p>
                <p className="mt-2 font-display text-[1.75rem] leading-none">Corte sempre em dia</p>
              </div>
              <Scissors className="size-7 text-gold-deep" aria-hidden="true" />
            </div>

            <ol className="mt-5 px-6">
              {cuidados.map((d, i) => (
                <li key={d.titulo} className="grid grid-cols-[1.9rem_1fr] items-baseline border-t border-ink/10 py-3.5">
                  <span className="font-display text-[1.25rem] leading-none text-gold-deep" aria-hidden="true">
                    {i + 1}
                  </span>
                  <span>
                    <span className="block text-[1rem] font-semibold">{d.titulo}</span>
                    <span className="mt-0.5 block text-[0.8rem] text-ink/60">{d.base}</span>
                  </span>
                </li>
              ))}
            </ol>

            {/* Picote do ingresso: linha tracejada com dois recortes nas bordas. */}
            <div className="relative mt-2 border-t-2 border-dashed border-ink/15" aria-hidden="true">
              <span className="absolute -top-3 -left-3 size-6 rounded-full bg-ink" />
              <span className="absolute -top-3 -right-3 size-6 rounded-full bg-ink" />
            </div>

            <div className="px-6 pt-5 pb-6">
              <a
                href={AGENDA_URL}
                {...ext}
                className="flex h-[52px] w-full items-center justify-center gap-2.5 rounded-full bg-ink text-[0.95rem] font-semibold text-paper transition-[opacity,scale] duration-300 hover:opacity-90 active:scale-[0.97]"
              >
                <CalendarCheck className="size-[18px] text-gold-soft" aria-hidden="true" />
                Agendar o retoque
                {NEW_TAB}
              </a>
              <p className="mt-3 text-center text-[0.75rem] text-ink/55">Tire um print e volte daqui a 15 dias.</p>
            </div>
          </div>
        </section>

        <section aria-labelledby="mais-t" className="px-5 pt-12">
          <h2 id="mais-t" className={`reveal ${label}`}>
            Mais
          </h2>
          <div className="reveal mt-4 grid gap-2">
            <Row
              href={`https://www.google.com/maps/search/?api=1&query=${mapsQuery}`}
              titulo="Como chegar"
              sub={`${site.address.street} · ${site.address.district}, ${site.address.city}`}
              icon={<MapPin className="size-[18px]" aria-hidden="true" />}
            />
            <Row
              href={site.instagram.url}
              titulo="Cortes recentes"
              sub={`Antes e depois no ${site.instagram.handle}`}
              icon={<InstagramIcon className="size-[18px]" />}
            />
          </div>
        </section>

        {/* Botão fixo na zona do polegar (globals.css, .thumb-cta): entra depois da primeira tela. */}
        <a
          href={AGENDA_URL}
          {...ext}
          className="thumb-cta h-[52px] items-center justify-center gap-2.5 rounded-full bg-gold text-[0.95rem] font-bold text-ink shadow-[0_12px_40px_-8px_rgb(0_0_0/0.8)] active:scale-[0.97]"
        >
          <CalendarCheck className="size-[18px]" aria-hidden="true" />
          Agendar horário
          {NEW_TAB}
        </a>

        <footer className="px-5 pt-14 pb-28 text-center">
          <Wordmark className="opacity-80" />
          <p className="mt-4 text-[0.7rem] tracking-[0.18em] text-mute uppercase">
            Since {site.since} · {site.address.city}/{site.address.state}
          </p>
          <a
            href={whatsappUrl(MSG_BIO)}
            {...ext}
            className="mt-3 inline-flex items-center gap-1.5 text-[0.75rem] text-mute/80 underline underline-offset-2 hover:text-paper"
          >
            Fale com a gente
            {NEW_TAB}
          </a>
        </footer>
      </main>
    </>
  );
}
