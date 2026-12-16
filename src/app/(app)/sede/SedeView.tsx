"use client";
import dynamic from "next/dynamic";
import type { HeadquartersState } from "@/server/hq/state";

/** O Three.js só roda no navegador: a sede é carregada sem renderização no servidor, em um pacote separado. */
const Sede3D = dynamic(() => import("./Sede3D"), {
  ssr: false,
  loading: () => (
    <div className="grid h-[calc(100dvh-8rem)] min-h-[560px] place-items-center rounded-[var(--radius-panel)] bg-studio text-sm text-white/70">
      Abrindo a sede da Bluemotion…
    </div>
  ),
});

export function SedeView({ initial }: { initial: HeadquartersState }) {
  return <Sede3D initial={initial} />;
}
