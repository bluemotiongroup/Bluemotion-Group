"use client";
import dynamic from "next/dynamic";
import type { CompanyState } from "@/server/agents/state";

/** O Three.js só roda no navegador: o escritório é carregado sem renderização no servidor. */
const Office3D = dynamic(() => import("./Office3D"), {
  ssr: false,
  loading: () => <div className="grid h-[72vh] place-items-center rounded-[var(--radius-panel)] border border-line bg-panel text-sm text-ink-2">Montando o escritório…</div>,
});

export function OfficeView({ initial }: { initial: CompanyState }) {
  return <Office3D initial={initial} />;
}
