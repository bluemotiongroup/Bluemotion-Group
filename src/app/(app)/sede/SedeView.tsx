"use client";
import dynamic from "next/dynamic";
import type { HeadquartersState } from "@/server/hq/state";
import type { ZoneKey } from "@/lib/hq-layout";
import { BrandLogo, Orbit } from "@/components/ui";

/** O Three.js só roda no navegador: a sede é carregada sem renderização no servidor, em um pacote separado. */
const Sede3D = dynamic(() => import("./Sede3D"), {
  ssr: false,
  loading: () => (
    <div className="grid h-full min-h-[560px] place-items-center">
      <div className="flex flex-col items-center text-center">
        <BrandLogo width={220} priority className="animate-[sede-in_1s_var(--ease-out-expo)_both]" />
        <Orbit label="Abrindo a sede" className="mt-10" />
        <p className="mt-5 text-sm text-ink-3">Abrindo a sede…</p>
      </div>
    </div>
  ),
});

export function SedeView(props: { initial: HeadquartersState; greeting: string; focus: ZoneKey | null; walk: boolean; allowed: string[]; experience: boolean }) {
  return <Sede3D {...props} />;
}
