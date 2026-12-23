import type { CSSProperties } from "react";
import Image from "next/image";
import { ArrowUpRight, CalendarCheck, ChevronRight, Clock, Flame, MapPin, ReceiptText, Scissors, Sparkles, UsersRound, X } from "lucide-react";
import { HeroVideo } from "@/components/hero-video";
import { InstagramIcon } from "@/components/icons";
import { PreviaShell } from "@/components/previa-shell";
import { metadadosPrevia } from "@/lib/previa-meta";
import previa from "./previa.json";
import { brl, catalogo } from "./servicos";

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

// Identidade "Virelle" enviada pelo usuário: verde-floresta bem escuro, dourado antigo, creme quente e verde-sálvia.
const cores = {
  "--color-ink": "#0b241b",
  "--color-ink-2": "#103125",
  "--color-ink-3": "#16402f",
  "--color-paper": "#efe7d8",
  "--color-mute": "#9db8a5",
  "--color-gold": "#b99d58",
  "--color-gold-soft": "#d9c58f",
  "--color-gold-deep": "#7f6529",
} as CSSProperties;

const img = (n: string) => `/${SLUG}/${n}`;
const label = "text-[0.68rem] font-semibold tracking-[0.26em] text-gold uppercase";
const row =
  "group flex min-h-[72px] w-full items-center gap-4 rounded-[20px] bg-ink-3 px-5 py-4 text-left ring-1 ring-paper/[0.07] transition-[box-shadow,scale] duration-300 hover:ring-gold/50 active:scale-[0.98]";
const rowIcon =
  "flex size-10 shrink-0 items-center justify-center rounded-full bg-gold/15 text-gold-soft ring-1 ring-gold/30 transition-colors group-hover:bg-gold group-hover:text-ink";
const ext = { target: "_blank", rel: "noopener noreferrer" } as const;
const NEW_TAB = <span className="sr-only"> (abre em nova aba)</span>;

// Cada card vem de uma legenda do Instagram do Hernandes. O de vaga vem do que o usuário viu no perfil (detalhes por confirmar).
const situacoes = [
  {
    icon: Sparkles,
    titulo: "Visagismo",
    sub: "Antes da tesoura, ele observa seus traços e escuta como você vive. O corte vem depois.",
    passos: ["Observa seus traços", "Escuta sua rotina", "Então corta"],
    acao: "Agendar",
  },
  {
    icon: Scissors,
    titulo: "Cabelo",
    sub: "Acabamento no navalhete, com definição na medida certa.",
    acao: "Agendar",
  },
  {
    icon: UsersRound,
    titulo: "Faça parte da equipe",
    sub: "Estamos contratando barbeiros.",
    acao: "Quero me candidatar",
    vaga: true,
  },
  {
    icon: Flame,
    titulo: "Barba e terapia",
    sub: "O desenho pensado para valorizar o rosto, com vapor e toalha: mais maciez e brilho, num momento para desacelerar.",
    acao: "Agendar",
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

const TRACOS: number[][] = [
  // H: laço de cima, haste descendo, laço do pé e volta subindo
  [78.8, 43.3, 76.8, 40.3, 73.8, 38.5, 57.8, 34.3, 51, 31.5, 48, 28.8, 48.3, 23.8, 51.3, 20, 56.3, 17.5, 65.5, 15.8, 74.8, 15.3,
   82.8, 15.5, 89, 16.8, 92.5, 18.5, 95.5, 22, 96.5, 27.8, 95, 34.3, 90, 45.5, 78.8, 63.8, 77.5, 67.3, 67.8, 78.3, 66.8, 81,
   58.5, 91.3, 45.3, 105.3, 41.3, 108.3, 36.8, 109.5, 35.8, 108.5, 36.5, 104.8, 42, 97, 50.5, 89, 64.5, 78.3, 68.3, 77.5],
  // H: travessão, da haste da esquerda até o meio
  [70.3, 76, 73.5, 71.8, 75, 69.5, 77.8, 67, 80.8, 67.3, 101.5, 53.5, 105.5, 53.8],
  // H: segunda haste, começa onde o travessão termina, sobe ao topo e desce
  [105.5, 53.8, 113, 44.5, 117.5, 40.3, 118.5, 37.5, 123.8, 31.5, 138.8, 17, 143.5, 14.3, 147.3, 14, 147.3, 17.5, 144.3, 22,
   139.3, 27, 126, 37.3, 120.5, 41, 117.5, 40.5, 113, 44.8, 105.5, 53.5, 104.8, 56.3, 93.8, 73.8, 89.5, 82.5, 87.8, 89.5,
   88.3, 93.5, 89.8, 95.3, 94, 95.5, 100.5, 92.5, 107.8, 86.5],
  // e: laço e saída subindo para o r
  [118.8, 86.3, 122, 86, 129.3, 80.8, 133.8, 76, 135, 72.5, 134.5, 71, 129, 72, 124, 76.5, 120.3, 81.5, 118, 87.8, 118, 92.5,
   120, 94.3, 126.5, 93.8, 130.8, 92.3, 139.8, 86.5, 155.3, 74.3, 156, 73.5, 156, 71, 160.3, 65.8],
  // r e primeira perna do n, até o alto da segunda
  [160.3, 65.8, 156, 71, 156.5, 74, 158, 78.5, 157.5, 80.3, 150.3, 87.8, 149.3, 91, 149.8, 93.3, 155.3, 92.3, 179.5, 74.5,
   182.8, 74.5, 185.3, 72.5, 182.5, 74.8, 181, 78.8, 174.5, 87.3, 172.8, 92, 170.5, 94.3, 173, 91.8, 176.8, 90.8, 196.3, 76.5,
   198.5, 76, 199.8, 77],
  // n descendo e a
  [199.5, 77.3, 199, 79.5, 191.5, 89.5, 190.8, 92.8, 191.3, 94, 196.3, 93.3, 206.3, 86.5, 208.3, 86.5, 219, 77.3, 226.5, 72.8,
   231.5, 71.8, 234.8, 73, 233.8, 77, 230.3, 80.3, 226.8, 83.5, 222.5, 88],
  // bojo do a e arco do segundo n
  [210.5, 85.5, 209.3, 88, 209.3, 93, 213.3, 92.8, 218.5, 89.3, 221, 88.8, 221.5, 94.3, 226, 94.5, 238.3, 87.3, 254.5, 74.8,
   258.3, 74.3, 260.3, 72.8, 258, 74.5, 256.5, 78.5, 249.5, 87.8, 248.3, 91.8, 245.8, 94.3],
  // ligação e bojo do d
  [247, 93.3, 248.5, 91.8, 251.8, 91, 271.3, 76.8, 275.3, 76.8, 277.5, 75, 276, 76.3, 267, 89.3, 266, 93, 266.5, 94, 271, 93.5,
   278, 89, 279.5, 88.8, 281.8, 89.8, 281.8, 92.5, 281, 93.3, 287.5, 92, 296.5, 85.3, 299.8, 85.3, 305.8, 74, 304.5, 73, 302.3, 72.8,
   294.3, 76.8, 282.8, 87.5, 281.8, 89.5],
  // haste do d
  [306, 74, 337.3, 31, 332.3, 37.8],
  // e, ligado ao alto do s
  [301, 83.3, 299.8, 85.5, 299, 92, 303.8, 91.8, 308.8, 89, 317, 82.8, 320, 82.5, 327.8, 73.5, 331, 71.5, 334.3, 70.8, 335.8, 71.5,
   335.3, 74.8, 330.8, 80.3, 322.3, 86.3, 319.8, 86, 319, 86.8, 318.5, 91, 320, 93.8, 327.5, 93.8, 335.8, 89.8, 350.3, 78.8,
   353.5, 78.8, 356.3, 73.5],
  // s descendo
  [353.5, 78.8, 352, 88, 351.8, 91.3, 348, 95, 344.3, 95.3, 341.8, 93.3],
  // rabisco final
  [341.8, 93.3, 343.5, 95, 348.8, 94.3, 351.8, 91.5, 355, 91.3, 359.8, 88.3, 374.8, 76.8],
];

const INICIO = 0.3; // s
const VELOCIDADE = 480; // unidades do viewBox por segundo, caneta no papel
const NO_AR = 2; // caneta no ar anda esse tanto mais rápido
const LEVANTA = 0.05; // s mínimos de cada levantada
const LARGURA = 10; // largura da caneta no viewBox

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
        {/* Edit do vídeo da barbearia cortada na batida (135 BPM), montada no EffectCraft. O quadro parado cobre o carregamento. */}
        <HeroVideo src={img("hero.mp4")} poster={img("hero-poster.webp")}>
          <Image
            src={img("hero-poster.webp")}
            alt="Barbeiro da Hernandes trabalhando no corte de um cliente"
            fill
            unoptimized
            priority
            sizes="(max-width: 480px) 100vw, 480px"
            className="object-cover object-[50%_30%]"
          />
        </HeroVideo>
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
        <p className="mx-auto -mt-1 max-w-[19rem] animate-[hero-rise_0.9s_ease-out_0.7s_both] text-balance text-center font-display text-[1.2rem] leading-snug text-paper italic motion-reduce:animate-none">
          “O corte certo muda a forma como você é visto.”
        </p>
      </header>

      <div aria-hidden="true" className="h-px bg-gradient-to-r from-transparent via-gold/70 to-transparent" />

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
          className="group relative block w-full overflow-hidden rounded-[24px] shadow-[inset_0_1px_0_color-mix(in_srgb,var(--color-paper)_14%,transparent)] bg-[radial-gradient(ellipse_at_100%_0%,color-mix(in_srgb,var(--color-gold)_26%,transparent),transparent_60%),linear-gradient(160deg,var(--color-ink-3),var(--color-ink-2)_70%)] p-5 text-left ring-1 ring-gold/60 shadow-[0_24px_60px_-28px_color-mix(in_srgb,var(--color-gold)_80%,transparent)] transition-[box-shadow,scale] duration-300 hover:ring-gold active:scale-[0.98]"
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
                Reserve seu horário
              </span>
            </span>
            <span className="flex size-12 shrink-0 items-center justify-center rounded-full bg-gold/15 text-gold-soft ring-1 ring-gold/40">
              <CalendarCheck className="size-6" aria-hidden="true" />
            </span>
          </span>
          <span className="mt-2 block text-[0.88rem] leading-snug text-mute">
            Do primeiro olhar ao acabamento: visagismo, corte e cuidado num só atendimento. Escolha o dia e o horário, sem esperar resposta.
          </span>
          <span className="mt-4 flex h-[52px] items-center justify-center gap-2 rounded-full bg-gold text-[0.95rem] font-bold text-ink transition-colors group-hover:bg-gold-soft">
            Abrir a agenda
            <ArrowUpRight className="size-4" aria-hidden="true" />
          </span>
        </button>
      </div>

      {/* Catálogo: o botão abre uma gaveta com os preços da agenda (Popover API nativa, sem JS). Fecha pelo X, tocando fora ou no Esc. */}
      <div className="px-5 pt-2">
        <button type="button" popoverTarget="catalogo" className={`${row} w-full`}>
          <span className="flex-1">
            <span className="block text-[1rem] font-semibold text-paper">Serviços e preços</span>
            <span className="mt-0.5 block text-[0.82rem] text-mute">
              Corte {brl(50)} · Barba {brl(40)} · Corte + barba {brl(100)}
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
          {catalogo.map(({ grupo, nota, itens }) => (
            <section key={grupo} className="pt-5">
              <h3 className="flex items-center gap-3 text-[0.66rem] font-bold tracking-[0.24em] text-gold-soft uppercase">
                {grupo}
                <span className="h-px flex-1 bg-gold/25" aria-hidden="true" />
              </h3>
              {nota && <p className="mt-2 text-[0.76rem] leading-snug text-mute">{nota}</p>}
              <ul className="mt-1">
                {itens.map((it) => {
                  const [unica, ...resto] = it.opcoes;
                  const simples = resto.length === 0 && !unica.quem;
                  return (
                    <li key={it.nome} className="border-b border-paper/[0.06] py-3 text-[0.95rem]">
                      <div className="flex items-baseline gap-2">
                        <span className="font-medium">{it.nome}</span>
                        {it.emAlta && (
                          <span className="inline-flex items-center gap-1 self-center rounded-full bg-gold/15 px-2 py-0.5 text-[0.6rem] font-bold tracking-[0.12em] text-gold-soft uppercase ring-1 ring-gold/30">
                            <Flame className="size-3" aria-hidden="true" />
                            Em alta
                          </span>
                        )}
                        {simples && (
                          <>
                            <span className="flex-1 translate-y-[-0.2em] border-b border-dotted border-paper/15" aria-hidden="true" />
                            <span className="font-semibold whitespace-nowrap text-gold-soft">{brl(unica.valor)}</span>
                          </>
                        )}
                      </div>
                      {it.desc && <p className="mt-0.5 text-[0.78rem] leading-snug text-mute">{it.desc}</p>}
                      {simples ? (
                        <p className="mt-0.5 text-[0.74rem] text-mute/80">{unica.tempo}</p>
                      ) : (
                        <ul className="mt-2 grid gap-1.5">
                          {it.opcoes.map((o) => (
                            <li key={o.quem} className="flex items-baseline gap-2 text-[0.86rem]">
                              <span className="text-paper/90">{o.quem}</span>
                              <span className="text-[0.74rem] text-mute/80">{o.tempo}</span>
                              <span className="flex-1 translate-y-[-0.2em] border-b border-dotted border-paper/15" aria-hidden="true" />
                              <span className="whitespace-nowrap">
                                {o.aPartir && <span className="mr-1 text-[0.72rem] text-mute">a partir de</span>}
                                <span className={`font-semibold ${o.valor === null ? "text-mute" : "text-gold-soft"}`}>{brl(o.valor)}</span>
                              </span>
                            </li>
                          ))}
                        </ul>
                      )}
                    </li>
                  );
                })}
              </ul>
            </section>
          ))}
          <p className="pt-5 text-[0.75rem] leading-relaxed text-mute">
            Preços da agenda online. &quot;Equipe&quot; é o atendimento dos barbeiros; &quot;Hernandes&quot; é com o próprio visagista. Faltou sem avisar: multa de 70% do serviço agendado.
          </p>
        </div>

        <div className="sticky bottom-0 bg-gradient-to-t from-ink-2 from-60% to-transparent px-5 pt-6 pb-[max(1.25rem,env(safe-area-inset-bottom))]">
          <button
            type="button"
            popoverTarget="travado"
            className="flex h-[52px] w-full items-center justify-center gap-2.5 rounded-full bg-gold text-[0.95rem] font-bold text-ink transition-colors hover:bg-gold-soft active:scale-[0.97]"
          >
            <CalendarCheck className="size-[18px]" aria-hidden="true" />
            Escolher e agendar
            <ChevronRight className="size-4" aria-hidden="true" />
          </button>
        </div>
      </div>

      <section aria-labelledby="procura-t" className="px-5 pt-10">
        <h2 id="procura-t" className={`reveal ${label}`}>
          A experiência
        </h2>
        <p className="reveal mt-2 font-display text-[1.5rem] leading-tight font-black text-paper">
          Não é só um corte. É sair daqui parecendo você.
        </p>
        <ul className="mt-5 grid grid-cols-2 gap-2">
          {situacoes.map((s, i) => {
            const destaque = i === 0;
            const fechaLinha = i === situacoes.length - 1 && situacoes.length % 2 === 0;
            const Icon = s.icon;
            // O card de visagismo é o único dourado maciço: é a diferença da casa, então ele não pode parecer os outros.
            const t = destaque
              ? {
                  caixa:
                    "bg-[linear-gradient(150deg,var(--color-gold-soft),var(--color-gold)_62%)] text-ink ring-gold-soft shadow-[0_26px_60px_-28px_color-mix(in_srgb,var(--color-gold)_90%,transparent)]",
                  marca: "text-ink/[0.11]",
                  icone: "bg-ink text-gold-soft ring-ink",
                  sub: "text-ink/80",
                  passo: "bg-ink/10 text-ink ring-ink/25",
                  num: "text-ink",
                  rodape: "border-ink/25 text-ink",
                  seta: "",
                }
              : s.vaga
                ? {
                    caixa: "border-2 border-dashed border-gold/60 bg-gold/10 ring-transparent hover:border-gold",
                    marca: "text-gold/[0.12]",
                    icone: "bg-gold/15 text-gold-soft ring-gold/40",
                    sub: "text-paper/80",
                    passo: "",
                    num: "",
                    rodape: "border-paper/20 text-paper",
                    seta: "text-gold-soft",
                  }
                : {
                    caixa:
                      "bg-[radial-gradient(ellipse_at_0%_100%,color-mix(in_srgb,var(--color-gold)_12%,transparent),transparent_60%),linear-gradient(160deg,var(--color-ink-3),var(--color-ink-2))] ring-paper/10 hover:ring-gold/50",
                    marca: "text-gold/[0.09]",
                    icone: "bg-gold/15 text-gold-soft ring-gold/40",
                    sub: "text-paper/80",
                    passo: "",
                    num: "",
                    rodape: "border-paper/20 text-paper",
                    seta: "",
                  };
            return (
              <li key={s.titulo} className={`reveal ${destaque || fechaLinha ? "col-span-2" : ""}`}>
                <button
                  type="button"
                  popoverTarget="travado"
                  className={`group relative flex min-h-[200px] h-full w-full flex-col overflow-hidden rounded-[22px] p-4 text-left ring-1 shadow-[inset_0_1px_0_color-mix(in_srgb,var(--color-paper)_14%,transparent)] transition-[box-shadow,scale] duration-300 active:scale-[0.98] ${t.caixa}`}
                >
                  {/* Marca d'água: o mesmo ícone do card, grande e quase invisível. */}
                  <Icon
                    className={`pointer-events-none absolute -right-5 -bottom-6 size-36 -rotate-12 ${t.marca}`}
                    strokeWidth={1}
                    aria-hidden="true"
                  />
                  <span className={`flex size-11 items-center justify-center rounded-full ring-1 ${t.icone}`}>
                    <Icon className="size-5" aria-hidden="true" />
                  </span>
                  <span
                    className={`mt-auto block pt-8 font-display leading-[1.05] font-black ${destaque ? "text-[1.75rem] text-ink" : "text-[1.2rem] text-paper"}`}
                  >
                    {s.titulo}
                  </span>
                  <span className={`mt-1.5 block text-[0.8rem] leading-snug ${t.sub}`}>{s.sub}</span>
                  {s.passos && (
                    <span className="mt-3 flex flex-wrap gap-1.5">
                      {s.passos.map((p, n) => (
                        <span
                          key={p}
                          className={`inline-flex items-center gap-1.5 rounded-full px-2.5 py-1 text-[0.7rem] font-semibold ring-1 ${t.passo}`}
                        >
                          <span className={`font-display text-[0.8rem] ${t.num}`}>{n + 1}</span>
                          {p}
                        </span>
                      ))}
                    </span>
                  )}
                  <span className={`mt-4 flex items-center justify-between border-t pt-3 text-[0.82rem] font-semibold ${t.rodape}`}>
                    <span className="inline-flex items-center gap-2">
                      {!s.vaga && <CalendarCheck className={`size-4 ${destaque ? "text-ink" : "text-gold-soft"}`} aria-hidden="true" />}
                      {s.acao}
                    </span>
                    <ArrowUpRight
                      className={`size-4 transition-transform duration-300 group-hover:translate-x-0.5 group-hover:-translate-y-0.5 ${t.seta}`}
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
