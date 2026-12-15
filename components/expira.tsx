"use client";

import { type ReactNode, useSyncExternalStore } from "react";

const assinar = () => () => {};

/*
  Troca a página pelo aviso depois do prazo. A página é estática, então quem confere a data é o navegador.
  ponytail: dá para burlar mudando o relógio; se alguém abusar, apagar o item de PREVIAS e publicar de novo.
*/
export function Expira({ fim, aviso, children }: { fim: number; aviso: ReactNode; children: ReactNode }) {
  const expirou = useSyncExternalStore(assinar, () => Date.now() > fim, () => false);
  return expirou ? aviso : children;
}
