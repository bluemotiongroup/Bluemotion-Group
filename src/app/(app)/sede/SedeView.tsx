"use client";
import dynamic from "next/dynamic";
import type { HeadquartersState } from "@/server/hq/state";
import type { ZoneKey } from "@/lib/hq-layout";

/** O Three.js só roda no navegador: a sede é carregada sem renderização no servidor, em um pacote separado. */
const Sede3D = dynamic(() => import("./Sede3D"), {
  ssr: false,
  loading: () => (
    <div className="grid h-full min-h-[560px] place-items-center bg-canvas">
      <div className="text-center">
        <p className="font-display text-3xl font-semibold tracking-tight text-white">bluemotion<span className="text-motion-dark">.</span></p>
        <p className="mt-3 text-sm text-ink-3">Abrindo a sede…</p>
        <div className="mx-auto mt-5 h-px w-40 overflow-hidden bg-line"><div className="skeleton h-px w-full" /></div>
      </div>
    </div>
  ),
});

export function SedeView({ initial, greeting, focus, walk }: { initial: HeadquartersState; greeting: string; focus: ZoneKey | null; walk: boolean }) {
  return <Sede3D initial={initial} greeting={greeting} focus={focus} walk={walk} />;
}
