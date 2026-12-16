"use client";

import { type ReactNode, useEffect, useRef, useState } from "react";
import { Volume2, VolumeX } from "lucide-react";

/*
  Vídeo do hero com a música do reels. Sempre começa mudo (é o único jeito de o navegador tocar sozinho);
  o botão liga e desliga o som. Se a pessoa sai da aba (foi agendar, por exemplo), o som desliga.
*/
export function HeroVideo({ src, poster, children }: { src: string; poster: string; children: ReactNode }) {
  const ref = useRef<HTMLVideoElement>(null);
  const [som, setSom] = useState(false);

  useEffect(() => {
    const mute = () => {
      if (document.hidden && ref.current) {
        ref.current.muted = true;
        setSom(false);
      }
    };
    document.addEventListener("visibilitychange", mute);
    return () => document.removeEventListener("visibilitychange", mute);
  }, []);

  function toggle() {
    const v = ref.current;
    if (!v) return;
    v.muted = som;
    if (!som) v.play().catch(() => {});
    setSom(!som);
  }

  return (
    <>
      {/* Fundo: o quadro (children) aparece na hora e o vídeo entra por cima. */}
      <div className="absolute inset-0 -z-10 animate-[hero-fade_1.6s_ease-out_both] motion-reduce:animate-none">
        {children}
        <video
        ref={ref}
        autoPlay
        muted
        loop
        playsInline
        preload="auto"
        poster={poster}
        aria-hidden="true"
          className="absolute inset-0 size-full object-cover motion-reduce:hidden"
        >
          <source src={src} type="video/mp4" />
        </video>
      </div>
      <button
        type="button"
        onClick={toggle}
        aria-pressed={som}
        className="absolute top-5 right-[4.25rem] flex h-10 items-center gap-2 rounded-full bg-ink/45 px-3.5 text-[0.75rem] font-semibold text-paper ring-1 ring-paper/20 backdrop-blur-md transition-[background-color,box-shadow] duration-300 hover:ring-gold-soft/60 aria-pressed:bg-gold aria-pressed:text-ink aria-pressed:ring-gold"
      >
        {som ? (
          <>
            <span className="eq" aria-hidden="true">
              <i />
              <i />
              <i />
            </span>
            Som ligado
            <Volume2 className="size-4" aria-hidden="true" />
          </>
        ) : (
          <>
            <VolumeX className="size-4" aria-hidden="true" />
            Ativar som
          </>
        )}
      </button>
    </>
  );
}
