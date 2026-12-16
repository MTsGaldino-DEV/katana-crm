import { existsSync } from "node:fs";
import path from "node:path";
import type { Metadata } from "next";
import { Mrs_Saint_Delafield } from "next/font/google";
import Image from "next/image";
import { ArrowUpRight, Briefcase, Gavel, Globe, Lock, MapPin, Scale, ScrollText } from "lucide-react";
import { Assinatura } from "@/components/assinatura";
import { Logo } from "@/components/brand";
import { InstagramIcon, WhatsappIcon } from "@/components/icons";
import heroPhoto from "@/public/images/lucas-lustosa-hero.webp";
import heroPoster from "@/public/images/lucas-tribunal-poster.webp";
import hallPhoto from "@/public/images/salao.webp";
import { canPrefillWhatsapp, mapsQuery, site, SITE_URL, whatsappUrl } from "@/lib/site";

/*
  Link da bio do Instagram: só direciona. Coluna de celular (480px), foto curta no topo e, logo abaixo,
  os atendimentos como atalhos para o WhatsApp. Explicações ficam no site.
  Sem GSAP/Lenis: só CSS, para abrir na hora vindo do Instagram.
*/

export const metadata: Metadata = {
  title: "Lucas Lustosa · Links",
  description: "Advogado criminalista em Governador Valadares/MG. Atendimento pelo WhatsApp, presencial em Valadares e online em todo o Brasil.",
  alternates: { canonical: "/links" },
};

/*
  Vídeo do hero: loop de 15,9 s editado no EffectCraft com image/SaveClip...AQNx (demonstração com a arma) e
  image/SaveClip...AQNP (plenário do Júri). Ordem: arma 3,4-7,6 s, Júri 0,3-3,0 s, arma 10,3-15,8 s, Júri 16-19,7 s.
  Recorte vertical sem a legenda gravada, grade escura e quente numa camada de ajuste, vinheta, flash quente
  nas trocas para o Júri, fusão na volta para a arma, entra e sai do preto para o loop não pular.
  Por baixo fica um quadro do próprio vídeo, que aparece na hora.
  Sem o arquivo, volta a foto.
*/
const HERO_VIDEO = "/video/lucas-tribunal.mp4";
const hasHeroVideo = existsSync(path.join(process.cwd(), "public", HERO_VIDEO));

const MSG_BIO = "Olá, Dr. Lucas. Vim pelo Instagram e gostaria de falar sobre um caso.";

// UTM: no Analytics do site, a visita vinda da bio aparece separada.
const SITE = `${SITE_URL}/?utm_source=instagram&utm_medium=bio&utm_campaign=links`;

/*
  A pessoa toca na própria situação e a conversa já começa com contexto, em vez do ciclo
  "clicou, chamou, perguntou o preço e sumiu". Poucas opções, alvos grandes.
*/
const servicos = [
  {
    icon: Lock,
    titulo: "Prisão em flagrante ou preventiva",
    sub: "Audiência de custódia, liberdade, habeas corpus",
    msg: "Olá, Dr. Lucas. Vim pelo Instagram. Eu ou um familiar fomos presos e preciso de orientação urgente.",
  },
  {
    icon: ScrollText,
    titulo: "Intimação para depor",
    sub: "Delegacia ou juízo",
    msg: "Olá, Dr. Lucas. Vim pelo Instagram. Recebi uma intimação e gostaria de orientação antes de comparecer.",
  },
  {
    icon: Gavel,
    titulo: "Investigação ou processo",
    sub: "Inquérito, Júri, recursos",
    msg: "Olá, Dr. Lucas. Vim pelo Instagram. Estou sendo investigado ou respondo a processo e gostaria de falar sobre o caso.",
  },
  {
    icon: Briefcase,
    titulo: "Penal empresarial",
    sub: "Buscas, bloqueio de contas",
    msg: "Olá, Dr. Lucas. Vim pelo Instagram. Sou empresário e preciso de orientação sobre uma questão penal.",
  },
];

const MSG_URGENTE =
  "Olá, Dr. Lucas. Vim pelo Instagram e preciso de orientação urgente sobre uma prisão, intimação ou investigação.";

// Versão de bolso dos direitos da seção "Urgente" do site: título curto e a base legal.
const direitos = [
  { titulo: "Ficar em silêncio", base: "Constituição, art. 5º, LXIII" },
  { titulo: "Falar com um advogado", base: "Constituição, art. 5º, LXIII" },
  { titulo: "Ver um juiz em até 24 horas", base: "Audiência de custódia, CPP, art. 310" },
  { titulo: "Não assinar nada sem ler", base: "Leia antes, de preferência com orientação" },
];

const ext = { target: "_blank", rel: "noopener noreferrer" } as const;
const NEW_TAB = <span className="sr-only"> (abre em nova aba)</span>;

// Assinatura do nome no hero.
const signature = Mrs_Saint_Delafield({ weight: "400", subsets: ["latin"], display: "swap" });

// ponytail: números de EXEMPLO. Trocar pelos confirmados com o Lucas e só então mudar a flag para true.
// Sem "casos ganhos" nem taxa de êxito: a OAB (Provimento 205/2021) veda publicidade de resultados.
const METRICAS_CONFIRMADAS = false;
const metricas = [
  { valor: "8+", rotulo: "anos na área penal" },
  { valor: "60+", rotulo: "sessões no Júri" },
  { valor: "24h", rotulo: "plantão para prisões" },
];

const label = "text-[0.68rem] font-semibold tracking-[0.26em] text-bronze-soft uppercase";
// Uma linha de link: igual para atendimentos e atalhos.
const row =
  "group flex min-h-[72px] items-center gap-4 rounded-[20px] bg-ink-3 px-5 py-4 ring-1 ring-paper/[0.07] transition-[box-shadow,scale] duration-300 hover:ring-bronze/50 active:scale-[0.98]";
const rowIcon =
  "flex size-10 shrink-0 items-center justify-center rounded-full bg-bronze/15 text-bronze-soft ring-1 ring-bronze/30 transition-colors group-hover:bg-bronze group-hover:text-ink";

function Row({
  href,
  titulo,
  sub,
  icon,
  external = true,
}: {
  href: string;
  titulo: string;
  sub: string;
  icon: React.ReactNode;
  external?: boolean;
}) {
  return (
    <a href={href} {...(external ? ext : {})} className={row}>
      <span className="flex-1">
        <span className="block text-[1rem] font-semibold text-paper">{titulo}</span>
        <span className="mt-0.5 block text-[0.82rem] text-mute">{sub}</span>
      </span>
      <span className={rowIcon}>{icon}</span>
      {external && NEW_TAB}
    </a>
  );
}

export default function Links() {
  return (
    <>
      {/* Desktop: o salão escuro atrás do "celular". No mobile não carrega (lazy + display:none). */}
      <div aria-hidden="true" className="fixed inset-0 -z-10 hidden sm:block">
        <Image src={hallPhoto} alt="" fill sizes="100vw" className="object-cover opacity-30 blur-[2px]" />
        <div className="absolute inset-0 bg-[radial-gradient(ellipse_at_50%_30%,transparent,#050505_75%)]" />
      </div>

      <main
        id="conteudo-principal"
        className="mx-auto max-w-[480px] overflow-x-clip bg-ink sm:my-8 sm:overflow-hidden sm:rounded-[32px] sm:ring-1 sm:ring-paper/10"
      >
        {/* Curto de propósito: os atendimentos começam a aparecer na primeira tela. */}
        <header className="relative isolate flex min-h-[min(74svh,620px)] flex-col justify-end px-5 pb-8">
          <div className="absolute inset-0 -z-10 animate-[hero-fade_1.6s_ease-out_both]">
            <Image
              src={hasHeroVideo ? heroPoster : heroPhoto}
              alt={
                hasHeroVideo
                  ? "Lucas Lustosa demonstrando a dinâmica de um disparo durante a defesa em plenário"
                  : "Lucas Lustosa, advogado criminalista, de terno preto e braços cruzados"
              }
              fill
              loading="eager"
              fetchPriority="high"
              sizes="(max-width: 480px) 100vw, 480px"
              className={`object-cover ${hasHeroVideo ? "object-top" : "object-[50%_8%]"}`}
            />
            {hasHeroVideo && (
              // Decorativo e mudo; some com prefers-reduced-motion (fica a foto).
              <video
                autoPlay
                muted
                loop
                playsInline
                preload="auto"
                poster={heroPoster.src}
                aria-hidden="true"
                className="absolute inset-0 size-full object-cover object-top motion-reduce:hidden"
              >
                <source src={HERO_VIDEO} type="video/mp4" />
              </video>
            )}
          </div>
          <div
            aria-hidden="true"
            className="absolute inset-0 -z-10 bg-[linear-gradient(180deg,rgb(5_5_5/0.5)_0%,transparent_20%,transparent_40%,rgb(5_5_5/0.88)_72%,#050505_100%)]"
          />

          <div className="absolute inset-x-5 top-6 flex items-center justify-between">
            <Logo id="logo-links" className="h-9" />
            <a
              href={site.instagram.url}
              {...ext}
              className="flex size-10 items-center justify-center rounded-full bg-ink/40 text-paper ring-1 ring-paper/15 backdrop-blur-md"
            >
              <InstagramIcon className="size-[18px]" />
              <span className="sr-only">Instagram {site.instagram.handle} (abre em nova aba)</span>
            </a>
          </div>

          {/* Nome escrito à mão na abertura: references/assinatura.tsx (TRACOS refeitos para cada nome e fonte). */}
          <h1 className="leading-none">
            <span className="sr-only">Lucas Lustosa</span>
            <Assinatura className={`${signature.className} mx-auto block w-[min(86vw,380px)]`} />
          </h1>
          <p className={`${label} mt-2 text-center animate-[hero-rise_0.9s_ease-out_1.2s_both]`}>
            Advogado criminalista
          </p>
          <p className="mx-auto mt-3 flex animate-[hero-rise_0.9s_ease-out_1.4s_both] items-center gap-2 rounded-full bg-bronze-soft/10 px-4 py-2 text-[0.82rem] font-semibold text-paper ring-1 ring-bronze-soft/40">
            <Globe aria-hidden="true" className="size-4 text-bronze-soft" />
            Atendimento online em todo o Brasil
          </p>
        </header>

        <div className="px-5">
          <dl className="grid grid-cols-3 divide-x divide-paper/10 border-y border-paper/10 py-4 text-center">
            {metricas.map(({ valor, rotulo }) => (
              <div key={rotulo} className="flex flex-col-reverse justify-end gap-1 px-2">
                <dt className="text-[0.68rem] leading-tight text-paper/55">{rotulo}</dt>
                <dd className="text-[1.35rem] leading-none font-semibold text-paper">{valor}</dd>
              </div>
            ))}
          </dl>
          {!METRICAS_CONFIRMADAS && (
            <p className="mt-2 text-center text-[0.62rem] text-paper/40">Números de exemplo, a confirmar.</p>
          )}
        </div>

        {/* Primeiro link: o site do escritório. */}
        <div className="px-5 pt-4">
          <Row
            href={SITE}
            external={false}
            titulo="Site do escritório"
            sub="Áreas de atuação e como funciona"
            icon={<Globe className="size-[18px]" aria-hidden="true" />}
          />
        </div>

        <section aria-labelledby="atendimento-t" className="px-5 pt-10">
          <h2 id="atendimento-t" className={label}>
            Como posso ajudar
          </h2>
          {/* Um card por situação. A prisão (mais urgente) ocupa a linha inteira e vem em bronze. */}
          <ul className="mt-4 grid grid-cols-2 gap-2">
            {servicos.map((sv, i) => {
              const urgente = i === 0;
              const Icon = sv.icon;
              return (
                <li key={sv.titulo} className={urgente ? "col-span-2" : i === servicos.length - 1 && servicos.length % 2 === 0 ? "col-span-2" : ""}>
                  <a
                    href={whatsappUrl(sv.msg)}
                    {...ext}
                    className={`group relative flex h-full flex-col overflow-hidden rounded-[22px] p-4 ring-1 transition-[box-shadow,scale] duration-300 active:scale-[0.98] ${
                      urgente
                        ? "min-h-[190px] bg-[radial-gradient(ellipse_at_100%_0%,rgb(217_168_101/0.35),transparent_60%),linear-gradient(160deg,#2a2016,#141413_70%)] ring-bronze/40 hover:ring-bronze"
                        : "min-h-[200px] bg-[radial-gradient(ellipse_at_100%_0%,rgb(184_137_74/0.14),transparent_60%)] bg-ink-3 ring-paper/[0.07] hover:ring-bronze/50"
                    }`}
                  >
                    <span className="flex items-start justify-between">
                      <span className="flex size-11 items-center justify-center rounded-full bg-bronze/15 text-bronze-soft ring-1 ring-bronze/30">
                        <Icon className="size-5" aria-hidden="true" />
                      </span>
                      {urgente && (
                        <span className="inline-flex items-center gap-2 rounded-full bg-ink/50 px-3 py-1.5 text-[0.62rem] font-bold tracking-[0.2em] text-bronze-soft uppercase ring-1 ring-bronze/40">
                          <span className="relative flex size-1.5" aria-hidden="true">
                            <span className="absolute inline-flex size-full animate-ping rounded-full bg-bronze opacity-70 motion-reduce:animate-none" />
                            <span className="relative inline-flex size-1.5 rounded-full bg-[#d9a865]" />
                          </span>
                          Urgente
                        </span>
                      )}
                    </span>
                    <span className={`mt-auto block pt-6 font-serif leading-[1.05] text-paper ${urgente ? "text-[1.9rem]" : "text-[1.4rem]"}`}>
                      {sv.titulo}
                    </span>
                    <span className="mt-1.5 block text-[0.8rem] leading-snug text-mute">{sv.sub}</span>
                    <span className="mt-4 flex items-center justify-between border-t border-paper/10 pt-3 text-[0.82rem] font-semibold text-paper">
                      <span className="inline-flex items-center gap-2">
                        <WhatsappIcon className="size-4 text-bronze-soft" />
                        Chamar
                      </span>
                      <ArrowUpRight className="size-4 transition-transform duration-300 group-hover:translate-x-0.5 group-hover:-translate-y-0.5" aria-hidden="true" />
                    </span>
                    {NEW_TAB}
                  </a>
                </li>
              );
            })}
          </ul>
          <p className="mt-3 text-[0.78rem] leading-relaxed text-mute">
            {canPrefillWhatsapp ? "A mensagem já vai escrita. É só enviar. " : ""}Sigilo profissional desde o primeiro
            contato.
          </p>
        </section>

        {/*
          Único destaque claro da página: um cartão de bolso recortado como ingresso, com os 4 direitos básicos.
          Vira "objeto" no meio da página escura, em vez de mais um botão.
        */}
        <section aria-labelledby="direitos-t" className="px-5 pt-12">
          <h2 id="direitos-t" className={label}>
            Se aconteceu agora
          </h2>
          <div className="relative mt-4 rounded-[24px] bg-paper text-ink shadow-[0_30px_80px_-30px_rgb(184_137_74/0.45)]">
            <div className="flex items-start justify-between px-6 pt-6">
              <div>
                <p className="text-[0.62rem] font-bold tracking-[0.26em] text-bronze-deep uppercase">Conheça seus direitos</p>
                <p className="mt-2 font-serif text-[2.1rem] leading-none">Em caso de prisão</p>
              </div>
              <Scale className="size-7 text-bronze-deep" aria-hidden="true" />
            </div>

            <ol className="mt-5 px-6">
              {direitos.map((d, i) => (
                <li key={d.titulo} className="grid grid-cols-[1.9rem_1fr] items-baseline border-t border-ink/10 py-3.5">
                  <span className="font-serif text-[1.35rem] leading-none text-bronze-deep" aria-hidden="true">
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
                href={whatsappUrl(MSG_URGENTE)}
                {...ext}
                className="flex h-[52px] w-full items-center justify-center gap-2.5 rounded-full bg-ink text-[0.95rem] font-semibold text-paper transition-[opacity,scale] duration-300 hover:opacity-90 active:scale-[0.97]"
              >
                <WhatsappIcon className="size-[18px]" />
                Falar agora pelo WhatsApp
                {NEW_TAB}
              </a>
              <p className="mt-3 text-center text-[0.75rem] text-ink/55">Tire um print. Pode ser útil para alguém da família.</p>
            </div>
          </div>
          <p className="mt-3 text-[0.75rem] leading-relaxed text-mute/80">
            Conteúdo informativo. Cada situação exige análise individual.
          </p>
        </section>

        <section aria-labelledby="mais-t" className="px-5 pt-12">
          <h2 id="mais-t" className={label}>
            Mais
          </h2>
          <div className="mt-4">
            <Row
              href={`https://www.google.com/maps/search/?api=1&query=${mapsQuery}`}
              titulo="Como chegar"
              sub={`${site.address.street} · ${site.address.district}, ${site.address.city}`}
              icon={<MapPin className="size-[18px]" aria-hidden="true" />}
            />
          </div>
        </section>

        {/* Botão fixo na zona do polegar (globals.css, .thumb-cta): entra depois da primeira tela. */}
        <a href={whatsappUrl(MSG_BIO)} {...ext} className="thumb-cta h-[52px] items-center justify-center gap-2.5 rounded-full bg-paper text-[0.95rem] font-semibold text-ink shadow-[0_12px_40px_-8px_rgb(0_0_0/0.8)] active:scale-[0.97]">
          <WhatsappIcon className="size-[18px]" />
          Falar com o Lucas
          {NEW_TAB}
        </a>

        <footer className="px-5 pt-14 pb-28 text-center">
          <Logo id="logo-links-footer" className="mx-auto h-8 opacity-70" />
          <p className="mt-4 text-[0.72rem] tracking-[0.18em] text-mute uppercase">{site.oab}</p>
          <a
            href="/politica-de-privacidade"
            className="mt-2 inline-block text-[0.72rem] text-mute/70 underline underline-offset-2 hover:text-paper"
          >
            Política de privacidade
          </a>
        </footer>
      </main>
    </>
  );
}
