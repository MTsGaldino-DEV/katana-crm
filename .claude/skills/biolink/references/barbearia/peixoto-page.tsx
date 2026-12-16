import { existsSync } from "node:fs";
import path from "node:path";
import type { Metadata } from "next";
import Image from "next/image";
import {
  ArrowUpRight,
  CalendarCheck,
  ChevronRight,
  Clock,
  Coffee,
  Flame,
  MapPin,
  ReceiptText,
  Scissors,
  Sparkles,
  Star,
  UserRound,
  X,
} from "lucide-react";
import { Assinatura } from "@/components/assinatura";
import { HeroVideo } from "@/components/hero-video";
import { InstagramIcon, WhatsappIcon } from "@/components/icons";
import heroPoster from "@/public/images/peixoto-hero-poster.webp";
import logo from "@/public/images/peixoto-logo.webp";
import { brl, catalogo, precoDe } from "@/lib/servicos";
import { AGENDA_URL, site, whatsappUrl } from "@/lib/site";

/*
  Link da bio do Instagram da Barbearia Peixoto: só direciona. Coluna de celular (480px), o reels da barbearia
  no topo (com a música, começando mudo) e, logo abaixo, a agenda online e os atalhos para o WhatsApp.
  Sem GSAP/Lenis: só CSS e o botão de som, para abrir na hora vindo do Instagram.
*/

export const metadata: Metadata = {
  title: "Barbearia Peixoto · Links",
  description:
    "Barbearia no Centro de Governador Valadares/MG desde 1999. Corte, barba e barboterapia, nota 5,0 no Google. Agende seu horário online.",
  alternates: { canonical: "/links" },
};

/*
  Vídeo do hero: o reels de apresentação do salão (fachada, poltronas Chesterfield, placa "desde 1999", café,
  toalha quente, poste). Só reduzido para 540x960 com o áudio em 96 kbps (original em _work/original.mp4).
  Por baixo fica o quadro da fachada, que aparece na hora. Sem o arquivo, fica só o quadro.
*/
const HERO_VIDEO = "/video/peixoto-hero.mp4";
const hasHeroVideo = existsSync(path.join(process.cwd(), "public", HERO_VIDEO));

const MSG_BIO = "Olá, Barbearia Peixoto! Vim pelo Instagram e quero marcar um horário.";

/*
  A pessoa toca no que quer e a conversa já começa com contexto. Agendar fica no card da agenda, acima;
  aqui o destaque é a barboterapia (o "não é terapia, mas é terapêutico" dos reels).
*/
const servicos = [
  {
    icon: Sparkles,
    titulo: "Barboterapia",
    sub: "Não é terapia, mas é terapêutico. Toalha quente, vapor e a barba no capricho.",
    preco: `a partir de ${precoDe("Barba + Terapia")}`,
    msg: "Olá! Vim pelo Instagram e quero fazer a barboterapia. Tem horário essa semana?",
    acao: "Quero a barboterapia",
  },
  {
    icon: Scissors,
    titulo: "Corte + barba",
    sub: "O visual completo, numa cadeira só",
    preco: precoDe("Corte + Barba"),
    msg: "Olá! Vim pelo Instagram e quero fazer corte e barba.",
    acao: "Chamar",
  },
  {
    icon: UserRound,
    titulo: "Primeira vez aqui",
    sub: "Conte o estilo e a gente indica o barbeiro",
    msg: "Olá! Vim pelo Instagram, é minha primeira vez aí. Queria uma indicação de corte. Posso mandar uma foto de referência?",
    acao: "Chamar",
  },
  {
    icon: Clock,
    titulo: "Tem horário hoje?",
    sub: "Pergunte pelo encaixe do dia",
    msg: "Olá! Vim pelo Instagram. Tem algum horário livre hoje?",
    acao: "Perguntar agora",
  },
];

// Fontes: placa "desde 1999" do salão, equipe da agenda AppBarber e horário do Google Maps (13/12/2026).
// A nota do Google já está no selo do hero.
const METRICAS_CONFIRMADAS = true;
const metricas = [
  { valor: String(site.since), rotulo: "na tesoura desde" },
  { valor: String(site.barbeiros.length), rotulo: "barbeiros" },
  { valor: "Seg–Sáb", rotulo: "aberto de" },
];

const ext = { target: "_blank", rel: "noopener noreferrer" } as const;
const NEW_TAB = <span className="sr-only"> (abre em nova aba)</span>;

const label = "text-[0.68rem] font-semibold tracking-[0.26em] text-blue-soft uppercase";
const row =
  "group flex min-h-[72px] items-center gap-4 rounded-[20px] bg-ink-3 px-5 py-4 ring-1 ring-paper/[0.07] transition-[box-shadow,scale] duration-300 hover:ring-red/50 active:scale-[0.98]";
const rowIcon =
  "flex size-10 shrink-0 items-center justify-center rounded-full bg-red/15 text-red-soft ring-1 ring-red/30 transition-colors group-hover:bg-red group-hover:text-paper";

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

// Selo do logo (navalha e "Peixoto" cursivo, o mesmo do perfil do Instagram).
function Selo({ size, className = "" }: { size: number; className?: string }) {
  return (
    <Image
      src={logo}
      alt="Barbearia Peixoto"
      width={size}
      height={size}
      className={`rounded-full ring-2 ${className}`}
    />
  );
}

// Quadro da fachada: aparece na hora e fica no lugar do vídeo sem o arquivo ou com movimento reduzido.
const heroImg = (
  <Image
    src={heroPoster}
    alt="Fachada da Barbearia Peixoto, com o letreiro e o poste listrado na porta"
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
        <div className="absolute inset-0 bg-[radial-gradient(ellipse_at_50%_30%,transparent,#0b0b0c_75%)]" />
      </div>

      <main
        id="conteudo-principal"
        className="mx-auto max-w-[480px] overflow-x-clip bg-ink sm:my-8 sm:overflow-clip sm:rounded-[32px] sm:shadow-[0_40px_120px_-40px_rgb(208_52_44/0.35)] sm:ring-1 sm:ring-paper/10"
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
            className="absolute inset-0 -z-10 bg-[linear-gradient(180deg,rgb(11_11_12/0.7)_0%,transparent_22%,transparent_40%,rgb(11_11_12/0.85)_70%,#0b0b0c_100%)]"
          />

          <div className="absolute top-4 left-5">
            <Selo size={52} className="shadow-[0_4px_18px_rgb(11_11_12/0.7)] ring-paper/80" />
          </div>
          <a
            href={site.instagram.url}
            {...ext}
            className="absolute top-5 right-5 flex size-10 items-center justify-center rounded-full bg-ink/45 text-paper ring-1 ring-paper/20 backdrop-blur-md"
          >
            <InstagramIcon className="size-[18px]" />
            <span className="sr-only">Instagram {site.instagram.handle} (abre em nova aba)</span>
          </a>

          <h1 className="text-center">
            <span className="block animate-[hero-rise_0.9s_ease-out_0.2s_both] font-display text-[0.95rem] font-black tracking-[0.42em] text-red-soft uppercase motion-reduce:animate-none">
              Barbearia
            </span>
            <span className="sr-only">Peixoto</span>
            <Assinatura className="mx-auto block w-[min(82vw,360px)]" />
          </h1>
          <p className="mt-1 animate-[hero-rise_0.9s_ease-out_2.4s_both] text-center text-[0.7rem] font-semibold tracking-[0.3em] text-paper/80 uppercase motion-reduce:animate-none">
            Corte · barba · barboterapia
          </p>
          <a
            href={site.maps}
            {...ext}
            className="mx-auto mt-3 flex animate-[hero-rise_0.9s_ease-out_2.6s_both] items-center gap-2 rounded-full bg-red/10 px-4 py-2 text-[0.82rem] font-semibold text-paper ring-1 ring-red/40 backdrop-blur-sm motion-reduce:animate-none"
          >
            <Star aria-hidden="true" className="size-4 fill-red-soft text-red-soft" />
            {site.google.nota} no Google · {site.google.avaliacoes} avaliações
            {NEW_TAB}
          </a>
        </header>

        {/* Mastro de barbearia: costura o hero com o resto da página. */}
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
          {!METRICAS_CONFIRMADAS && (
            <p className="mt-2 text-center text-[0.62rem] text-paper/40">Números de exemplo, a confirmar.</p>
          )}
        </div>

        {/* Primeiro link e o de maior peso: a agenda online (AppBarber). */}
        <div className="px-5 pt-5">
          <a
            href={AGENDA_URL}
            {...ext}
            className="group relative block overflow-hidden rounded-[24px] bg-[radial-gradient(ellipse_at_100%_0%,rgb(242_123_112/0.28),transparent_60%),linear-gradient(160deg,#2b1113,#131316_70%)] p-5 ring-1 ring-red/60 shadow-[0_24px_60px_-28px_rgb(208_52_44/0.8)] transition-[box-shadow,scale] duration-300 hover:ring-red active:scale-[0.98]"
          >
            <span className="flex items-center justify-between gap-4">
              <span>
                <span className="flex items-center gap-2 text-[0.62rem] font-bold tracking-[0.22em] text-red-soft uppercase">
                  <span className="relative flex size-1.5" aria-hidden="true">
                    <span className="absolute inline-flex size-full animate-ping rounded-full bg-leaf opacity-75 motion-reduce:animate-none" />
                    <span className="relative inline-flex size-1.5 rounded-full bg-leaf" />
                  </span>
                  Agenda aberta
                </span>
                <span className="mt-2 block font-display text-[1.75rem] leading-[1.05] font-black text-paper">
                  Agende seu horário
                </span>
              </span>
              <span className="flex size-12 shrink-0 items-center justify-center rounded-full bg-red/15 text-red-soft ring-1 ring-red/40">
                <CalendarCheck className="size-6" aria-hidden="true" />
              </span>
            </span>
            <span className="mt-2 block text-[0.88rem] leading-snug text-mute">
              Escolha o serviço, o barbeiro ({new Intl.ListFormat("pt-BR", { type: "disjunction" }).format(site.barbeiros)}) e o horário.
              Sem fila, sem esperar resposta.
            </span>
            <span className="mt-4 flex h-[52px] items-center justify-center gap-2 rounded-full bg-red text-[0.95rem] font-bold text-paper transition-colors group-hover:bg-red-deep">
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
          <button type="button" popoverTarget="catalogo" className={`${row} w-full text-left`}>
            <span className="flex-1">
              <span className="block text-[1rem] font-semibold text-paper">Serviços e preços</span>
              <span className="mt-0.5 block text-[0.82rem] text-mute">
                Corte {precoDe("Corte")} · Barba {precoDe("Barba")} · Corte + barba {precoDe("Corte + Barba")}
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
          className="catalogo inset-x-0 top-auto bottom-0 mx-auto mb-0 max-h-[88svh] w-full max-w-[480px] overflow-y-auto overscroll-contain rounded-t-[28px] bg-ink-2 p-0 text-paper ring-1 ring-red/30 backdrop:bg-ink/75 backdrop:backdrop-blur-sm"
        >
          <div className="sticky top-0 z-10 flex items-center justify-between bg-ink-2/95 px-5 pt-5 pb-4 backdrop-blur-md">
            <div>
              <p className={label}>Catálogo</p>
              <h2 id="catalogo-t" className="mt-1.5 font-display text-[1.6rem] leading-none font-black text-paper">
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
                <h3 className="flex items-center gap-3 text-[0.66rem] font-bold tracking-[0.24em] text-blue-soft uppercase">
                  {grupo}
                  <span className="h-px flex-1 bg-blue/40" aria-hidden="true" />
                </h3>
                <ul className="mt-1">
                  {itens.map((it) => (
                    <li key={it.nome} className="border-b border-paper/[0.06] py-3 text-[0.95rem]">
                      <div className="flex items-baseline gap-2">
                        <span className="font-medium">{it.nome}</span>
                        {it.emAlta && (
                          <span className="inline-flex items-center gap-1 self-center rounded-full bg-red/15 px-2 py-0.5 text-[0.6rem] font-bold tracking-[0.12em] text-red-soft uppercase ring-1 ring-red/30">
                            <Flame className="size-3" aria-hidden="true" />
                            Mais pedido
                          </span>
                        )}
                        <span className="flex-1 translate-y-[-0.2em] border-b border-dotted border-paper/15" aria-hidden="true" />
                        <span className="font-semibold whitespace-nowrap text-red-soft">{brl(it.preco)}</span>
                      </div>
                      <p className="mt-0.5 text-[0.78rem] text-mute">
                        {it.desc ? `${it.desc} · ` : ""}
                        {it.min} min
                      </p>
                    </li>
                  ))}
                </ul>
              </section>
            ))}
            <p className="pt-4 text-[0.75rem] leading-relaxed text-mute">
              Preços da agenda online. Aceita {site.pagamento}.
            </p>
          </div>

          <div className="sticky bottom-0 bg-gradient-to-t from-ink-2 from-60% to-transparent px-5 pt-6 pb-[max(1.25rem,env(safe-area-inset-bottom))]">
            <a
              href={AGENDA_URL}
              {...ext}
              className="flex h-[52px] items-center justify-center gap-2.5 rounded-full bg-red text-[0.95rem] font-bold text-paper transition-colors hover:bg-red-deep active:scale-[0.97]"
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
            O que você procura
          </h2>
          {/* Um card por situação. A barboterapia ocupa a linha inteira; o último também fecha a linha. */}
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
                        ? "min-h-[180px] bg-[linear-gradient(150deg,#3a6fd0,#2457b3_50%,#15326e)] text-paper ring-blue-soft/50"
                        : `${fechaLinha ? "min-h-[150px]" : "min-h-[190px]"} bg-[radial-gradient(ellipse_at_100%_0%,rgb(208_52_44/0.14),transparent_60%)] bg-ink-3 text-paper ring-paper/[0.07] hover:ring-red/50`
                    }`}
                  >
                    {destaque && (
                      <Sparkles
                        aria-hidden="true"
                        className="pointer-events-none absolute -right-6 -bottom-8 size-40 rotate-[-12deg] text-paper/10"
                        strokeWidth={1.25}
                      />
                    )}
                    <span className="flex items-start justify-between gap-2">
                      <span
                        className={`flex size-11 items-center justify-center rounded-full ring-1 ${
                          destaque ? "bg-paper text-blue ring-paper" : "bg-red/15 text-red-soft ring-red/30"
                        }`}
                      >
                        <Icon className="size-5" aria-hidden="true" />
                      </span>
                      {sv.preco && (
                        <span
                          className={`relative rounded-full px-2.5 py-1 text-[0.72rem] font-bold ${
                            destaque ? "bg-paper/15 text-paper" : "bg-paper/[0.06] text-red-soft"
                          }`}
                        >
                          {sv.preco}
                        </span>
                      )}
                    </span>
                    <span
                      className={`relative mt-auto block pt-6 font-display leading-[1.05] font-black ${destaque ? "text-[1.75rem]" : "text-[1.2rem]"}`}
                    >
                      {sv.titulo}
                    </span>
                    <span className={`relative mt-1.5 block text-[0.8rem] leading-snug ${destaque ? "text-paper/80" : "text-mute"}`}>
                      {sv.sub}
                    </span>
                    <span
                      className={`relative mt-4 flex items-center justify-between border-t pt-3 text-[0.82rem] font-semibold ${
                        destaque ? "border-paper/20" : "border-paper/10"
                      }`}
                    >
                      <span className="inline-flex items-center gap-2">
                        <WhatsappIcon className={`size-4 ${destaque ? "" : "text-red-soft"}`} />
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
          Único objeto claro da página: o cartão da casa, recortado como ingresso (creme, como o fundo do logo).
          Horário, endereço e pagamento num lugar só: dá vontade de tirar print.
        */}
        <section aria-labelledby="cartao-t" className="px-5 pt-12">
          <h2 id="cartao-t" className={`reveal ${label}`}>
            Cartão da casa
          </h2>
          <div className="reveal relative mt-4 rounded-[24px] bg-paper text-ink shadow-[0_30px_80px_-30px_rgb(208_52_44/0.45)]">
            <div className="flex items-center justify-between gap-3 px-6 pt-6">
              <div>
                <p className="text-[0.62rem] font-bold tracking-[0.26em] text-red-deep uppercase">Desde {site.since}</p>
                <p className="mt-1 font-script text-[3.4rem] leading-none">Barbearia Peixoto</p>
              </div>
              <Selo size={56} className="ring-ink/80" />
            </div>

            <dl className="mt-5 px-6">
              <div className="grid grid-cols-[1.9rem_1fr] items-baseline border-t border-ink/10 py-3.5">
                <dt>
                  <Clock className="size-[18px] translate-y-0.5 text-red-deep" aria-hidden="true" />
                  <span className="sr-only">Horário</span>
                </dt>
                <dd className="grid gap-1">
                  {site.horario.map((h) => (
                    <span key={h.dias} className="flex justify-between gap-3 text-[0.95rem]">
                      <span className="font-semibold">{h.dias}</span>
                      <span className={h.horas === "Fechado" ? "text-ink/45" : ""}>{h.horas}</span>
                    </span>
                  ))}
                </dd>
              </div>
              <div className="grid grid-cols-[1.9rem_1fr] items-baseline border-t border-ink/10 py-3.5">
                <dt>
                  <MapPin className="size-[18px] translate-y-0.5 text-red-deep" aria-hidden="true" />
                  <span className="sr-only">Endereço</span>
                </dt>
                <dd>
                  <span className="block text-[0.95rem] font-semibold">{site.address.street}</span>
                  <span className="mt-0.5 block text-[0.8rem] text-ink/60">
                    {site.address.district}, {site.address.city}/{site.address.state}
                  </span>
                </dd>
              </div>
              <div className="grid grid-cols-[1.9rem_1fr] items-baseline border-t border-ink/10 py-3.5">
                <dt>
                  <Coffee className="size-[18px] translate-y-0.5 text-red-deep" aria-hidden="true" />
                  <span className="sr-only">Na casa</span>
                </dt>
                <dd>
                  <span className="block text-[0.95rem] font-semibold">Cafezinho enquanto espera</span>
                  <span className="mt-0.5 block text-[0.8rem] text-ink/60">{site.pagamento}</span>
                </dd>
              </div>
            </dl>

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
                <CalendarCheck className="size-[18px] text-red-soft" aria-hidden="true" />
                Garantir meu horário
                {NEW_TAB}
              </a>
              <p className="mt-3 text-center text-[0.75rem] text-ink/55">Tire um print e tenha sempre à mão.</p>
            </div>
          </div>
        </section>

        <section aria-labelledby="mais-t" className="px-5 pt-12">
          <h2 id="mais-t" className={`reveal ${label}`}>
            Mais
          </h2>
          <div className="reveal mt-4 grid gap-2">
            <Row
              href={site.maps}
              titulo="Como chegar"
              sub={`${site.address.street} · ${site.address.district}`}
              icon={<MapPin className="size-[18px]" aria-hidden="true" />}
            />
            <Row
              href={site.instagram.url}
              titulo="Cortes recentes"
              sub={`Bastidores e resenha no ${site.instagram.handle}`}
              icon={<InstagramIcon className="size-[18px]" />}
            />
            <Row
              href={whatsappUrl(MSG_BIO)}
              titulo="Falar no WhatsApp"
              sub={site.whatsapp.display}
              icon={<WhatsappIcon className="size-[18px]" />}
            />
          </div>
        </section>

        {/* Botão fixo na zona do polegar (globals.css, .thumb-cta): entra depois da primeira tela. */}
        <a
          href={AGENDA_URL}
          {...ext}
          className="thumb-cta h-[52px] items-center justify-center gap-2.5 rounded-full bg-red text-[0.95rem] font-bold text-paper shadow-[0_12px_40px_-8px_rgb(0_0_0/0.8)] active:scale-[0.97]"
        >
          <CalendarCheck className="size-[18px]" aria-hidden="true" />
          Agendar horário
          {NEW_TAB}
        </a>

        <footer className="px-5 pt-14 pb-28 text-center">
          <Selo size={64} className="mx-auto block opacity-90 ring-paper/60" />
          <p className="mt-4 text-[0.7rem] tracking-[0.18em] text-mute uppercase">
            Desde {site.since} · {site.address.city}/{site.address.state}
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
