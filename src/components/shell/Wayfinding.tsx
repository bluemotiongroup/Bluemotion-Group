"use client";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { Box, ChevronRight } from "lucide-react";
import { cx } from "@/components/ui";
import { locate, deptHome } from "@/lib/agency";
import { iconFor } from "./icons";
import { useAgencyLive, STATE_DOT, STATE_LABEL } from "./AgencyLive";

/** "Sede › Departamento › Módulo": onde você está dentro da agência, sempre visível no topo. */
export function Breadcrumb() {
  const path = usePathname();
  const { dept, module } = locate(path);
  if (path === "/") return <p className="hidden min-w-0 truncate text-[13px] font-semibold text-ink sm:block">Sede</p>;
  return (
    <nav aria-label="Você está em" className="hidden min-w-0 items-center gap-1.5 text-[13px] sm:flex">
      <Link href="/" className="font-medium text-ink-3 hover:text-ink">Sede</Link>
      <ChevronRight size={13} className="shrink-0 text-ink-3/60" />
      <Link href={deptHome(dept.key)} className={cx("inline-flex min-w-0 items-center gap-1.5 truncate font-medium", module ? "text-ink-3 hover:text-ink" : "text-ink")}>
        <span aria-hidden className="h-2 w-2 shrink-0 rounded-full" style={{ background: dept.accent }} />{dept.name}
      </Link>
      {module && module.href !== "/" && (<><ChevronRight size={13} className="shrink-0 text-ink-3/60" /><span className="truncate font-semibold text-ink">{module.label}</span></>)}
    </nav>
  );
}

/**
 * Faixa da sala no topo de cada tela: o departamento onde você está, os agentes que trabalham nessa sala
 * (estado real, clique abre a ficha) e o atalho para ver a sala na sede 3D.
 */
export function RoomStrip() {
  const path = usePathname();
  const live = useAgencyLive();
  const { dept } = locate(path);
  if (path === "/" || path.startsWith("/departamentos/") || path === "/sede") return null;
  const Icon = iconFor(dept.icon);
  const people = live.agents.filter((a) => a.zone === dept.zone);
  const busy = people.filter((a) => a.state === "working").length;
  return (
    <div className="glass dept-line bm-enter mb-7 flex flex-wrap items-center gap-x-4 gap-y-2 rounded-2xl px-4 py-2.5" style={{ ["--dept" as string]: dept.accent }}>
      <Link href={deptHome(dept.key)} className="flex min-w-0 items-center gap-2.5">
        <span className="grid h-8 w-8 shrink-0 place-items-center rounded-lg shadow-[inset_0_1px_0_rgb(255_255_255/0.15)]" style={{ background: `linear-gradient(160deg, color-mix(in srgb, ${dept.accent} 45%, transparent), color-mix(in srgb, ${dept.accent} 14%, transparent))`, boxShadow: `0 0 18px -6px ${dept.accent}` }}><Icon size={16} className="text-white" /></span>
        <span className="min-w-0">
          <span className="block text-[11px] font-semibold uppercase tracking-[0.14em] text-ink-3">Sala</span>
          <span className="block truncate font-display text-[14px] font-semibold leading-tight text-ink">{dept.name}</span>
        </span>
      </Link>
      {people.length > 0 && (
        <div className="flex min-w-0 flex-1 items-center gap-2">
          <span className="hidden h-6 w-px bg-line sm:block" />
          <div className="flex -space-x-1.5">
            {people.map((a) => (
              <Link key={a.key} href={`/empresa/agentes/${a.key}`} title={`${a.name}: ${a.capability === "planned" ? "vaga planejada" : STATE_LABEL[a.state] ?? a.state}${a.currentTask ? ` · #${a.currentTask.number} ${a.currentTask.title}` : ""}`}
                className="relative grid h-7 w-7 place-items-center rounded-full border-2 bg-raised text-[9.5px] font-bold text-ink transition-transform hover:z-10 hover:scale-110"
                style={{ borderColor: a.capability === "planned" ? "rgb(148 163 214 / 0.3)" : STATE_DOT[a.state] ?? STATE_DOT.idle, borderStyle: a.capability === "planned" ? "dashed" : "solid" }}>
                {a.name.replace(/^Agente (de |da |do )?/i, "").split(/\s+/).slice(0, 2).map((w) => w[0]).join("").toUpperCase()}
                <span className="sr-only">{a.name}: {a.capability === "planned" ? "vaga planejada" : STATE_LABEL[a.state]}</span>
              </Link>
            ))}
          </div>
          <span className="truncate text-[12.5px] text-ink-3">
            {busy > 0 ? `${busy} ${busy === 1 ? "agente trabalhando" : "agentes trabalhando"} agora` : "Nenhum agente trabalhando agora"}
          </span>
        </div>
      )}
      <Link href={`/?sala=${dept.zone}`} className="ml-auto inline-flex items-center gap-1.5 rounded-full border border-line-strong bg-white/[0.03] px-3 py-1.5 text-[12.5px] font-semibold text-ink-2 transition-[color,border-color,box-shadow] hover:border-[var(--dept)] hover:text-white hover:shadow-[0_0_20px_-8px_var(--dept)]">
        <Box size={14} />Ver a sala em 3D
      </Link>
    </div>
  );
}

/** Área principal: a sede ocupa a tela inteira; as demais telas usam a coluna de leitura, na cor do departamento. */
export function MainArea({ children }: { children: React.ReactNode }) {
  const path = usePathname();
  const { dept } = locate(path);
  const full = path === "/" || path === "/sede";
  return (
    <main style={{ ["--dept" as string]: dept.accent }} className={full ? "relative h-[calc(100dvh-4rem)]" : "mx-auto max-w-[1360px] px-4 py-6 sm:px-6 lg:px-10 lg:py-9"}>
      {!full && <RoomStrip />}
      {children}
    </main>
  );
}
