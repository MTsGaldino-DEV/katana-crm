import type { CSSProperties, ReactNode } from "react";
import { Lock, X } from "lucide-react";
import { BotaoInteresse } from "@/components/botao-interesse";
import { Expira } from "@/components/expira";
import { diaMes, expiraEm } from "@/lib/previa";
import { FRASE_INTERESSE, MEU_INSTAGRAM, VALIDADE_DIAS } from "@/lib/previas";

/*
  A parte comum de toda prévia: aviso, prazo, botão de interesse e o popover dos botões travados.
  Botão de contato dentro de children usa popoverTarget="travado".
*/
export function PreviaShell({
  nome,
  criada,
  cores,
  children,
}: {
  nome: string;
  /** AAAA-MM-DD. */
  criada: string;
  cores?: CSSProperties;
  children: ReactNode;
}) {
  const fim = expiraEm(criada, VALIDADE_DIAS);

  const expirada = (
    <main style={cores} className="mx-auto flex min-h-svh max-w-[480px] flex-col justify-center px-6 text-center">
      <p className="font-display text-[1.8rem] leading-tight">Essa prévia saiu do ar</p>
      <p className="mt-3 mb-6 text-mute">A prévia de {nome} ficou disponível até {diaMes(fim)}.</p>
      <BotaoInteresse usuario={MEU_INSTAGRAM} frase="Quero ver a prévia de novo" />
    </main>
  );

  return (
    <Expira fim={fim} aviso={expirada}>
      <div style={cores}>
        <main className="mx-auto max-w-[480px] overflow-x-clip bg-ink pb-40">
          <p className="bg-gold px-4 py-2 text-center text-[0.72rem] font-bold text-ink">
            Prévia feita para {nome} · disponível até {diaMes(fim)}
          </p>

          {children}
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
