"use client";

import { useState } from "react";
import { InstagramIcon } from "@/components/icons";

/* Copia a frase e abre o seu direct (o link do Instagram não aceita texto pronto). */
export function BotaoInteresse({ usuario, frase, rotulo = frase }: { usuario: string; frase: string; rotulo?: string }) {
  const [copiou, setCopiou] = useState(false);
  return (
    <>
      <a
        href={`https://ig.me/m/${usuario}`}
        target="_blank"
        rel="noopener noreferrer"
        onClick={() => navigator.clipboard?.writeText(frase).then(() => setCopiou(true), () => {})}
        className="flex min-h-[54px] items-center justify-center gap-2.5 rounded-full bg-gold px-5 text-center text-[0.95rem] font-bold text-ink shadow-[0_12px_40px_-8px_rgb(0_0_0/0.8)] active:scale-[0.97]"
      >
        <InstagramIcon className="size-[18px] shrink-0" />
        {rotulo}
      </a>
      <p role="status" className="mt-2 text-center text-[0.72rem] text-mute">
        {copiou ? "Frase copiada. É só colar no direct e enviar." : "Abre o direct do Instagram."}
      </p>
    </>
  );
}
