"use client";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { useEffect, useState } from "react";
import { ChevronsLeft, ChevronsRight, Menu, X } from "lucide-react";
import { cx, BrandLogo, BrandSymbol } from "@/components/ui";
import { locate, deptHome, type DeptKey } from "@/lib/agency";
import { iconFor } from "./icons";
import { useAgencyLive } from "./AgencyLive";

export type RailDept = { key: DeptKey; name: string; accent: string; icon: string; zone: string; modules: { href: string; label: string; icon: string }[] };

const RAIL_KEY = "bm-trilho-recolhido";

/**
 * Trilho de departamentos: a navegação do sistema é a planta da agência. Cada departamento é uma sala da sede,
 * com a cor dela e o número de agentes trabalhando agora; o departamento atual se abre com os módulos dele.
 */
export function DeptRail({ depts, pendingApprovals }: { depts: RailDept[]; pendingApprovals: number }) {
  const path = usePathname();
  const live = useAgencyLive();
  const here = locate(path);
  const [open, setOpen] = useState(false);
  const [collapsed, setCollapsed] = useState(false);
  useEffect(() => setOpen(false), [path]);
  useEffect(() => { try { setCollapsed(localStorage.getItem(RAIL_KEY) === "1"); } catch { /* sem armazenamento */ } }, []);
  useEffect(() => {
    document.documentElement.style.setProperty("--rail", collapsed ? "78px" : "264px");
    try { localStorage.setItem(RAIL_KEY, collapsed ? "1" : "0"); } catch { /* sem armazenamento */ }
  }, [collapsed]);

  const working = (zone: string) => live.agents.filter((a) => a.zone === zone && a.state === "working").length;
  const attention = (zone: string) => live.agents.filter((a) => a.zone === zone && (a.state === "error" || a.state === "waiting_approval" || a.state === "blocked")).length;

  const list = (compact: boolean) => (
    <nav aria-label="Departamentos da agência" className="flex h-full flex-col">
      <Link href="/" className={cx("group flex items-center px-6 pb-6 pt-6", compact && "justify-center px-0")} aria-label="Bluemotion: voltar à sede">
        {compact ? (
          <BrandSymbol size={38} className="drop-shadow-[0_0_14px_rgb(46_46_224/0.55)] transition-transform duration-500 group-hover:rotate-[8deg]" />
        ) : (
          <span className="block">
            <BrandLogo width={192} priority className="drop-shadow-[0_0_18px_rgb(46_46_224/0.35)]" />
            <span className="mt-3 flex items-center gap-2 font-display text-[9.5px] font-semibold uppercase tracking-[0.26em] text-ink-3">
              <span aria-hidden className="h-px w-5 bg-gradient-to-r from-transparent to-motion-dark/70" />Sistema operacional
            </span>
          </span>
        )}
      </Link>

      <div className="min-h-0 flex-1 overflow-y-auto px-3 pb-3">
        {!compact && <p className="eyebrow px-3 pb-2">Departamentos</p>}
        <ul className="space-y-0.5">
          {depts.map((d) => {
            const Icon = iconFor(d.icon);
            const on = here.dept.key === d.key;
            const busy = working(d.zone);
            const warn = attention(d.zone);
            return (
              <li key={d.key} style={{ ["--dept" as string]: d.accent }}>
                <Link href={deptHome(d.key)} aria-current={on && !here.module ? "page" : undefined} title={compact ? d.name : undefined}
                  className={cx("group relative flex items-center gap-3 rounded-xl px-3 py-[7px] text-[13.5px] font-medium transition-[background-color,color,box-shadow] duration-300",
                    compact && "justify-center px-0",
                    on ? "text-white shadow-[inset_0_1px_0_rgb(255_255_255/0.06),inset_0_0_0_1px_rgb(168_174_232/0.10)]" : "text-ink-2 hover:bg-white/[0.04] hover:text-white")}
                  style={on ? { background: `linear-gradient(90deg, color-mix(in srgb, ${d.accent} 20%, transparent), rgb(255 255 255 / 0.03) 70%)` } : undefined}>
                  {on && <span aria-hidden className="absolute inset-y-1.5 left-0 w-[3px] rounded-full" style={{ background: d.accent, boxShadow: `0 0 14px ${d.accent}, 0 0 4px ${d.accent}` }} />}
                  <span className={cx("grid h-7 w-7 shrink-0 place-items-center rounded-lg transition-[background-color,box-shadow] duration-300", !on && "bg-white/[0.04] group-hover:bg-white/[0.08]")}
                    style={on ? { background: `linear-gradient(160deg, color-mix(in srgb, ${d.accent} 50%, transparent), color-mix(in srgb, ${d.accent} 16%, transparent))`, boxShadow: `inset 0 1px 0 rgb(255 255 255 / 0.18), 0 0 16px -6px ${d.accent}` } : undefined}>
                    <Icon size={15} strokeWidth={1.9} className={on ? "text-white" : ""} />
                  </span>
                  {compact ? <span className="sr-only">{d.name}</span> : <span className="min-w-0 flex-1 truncate">{d.name}</span>}
                  {!compact && warn > 0 && <span aria-hidden className="rounded-full bg-pending/20 px-1.5 text-[10.5px] font-bold text-pending tabular" title="Agentes que precisam de atenção">{warn}</span>}
                  {!compact && busy > 0 && <span aria-hidden className="rounded-full bg-done/15 px-1.5 text-[10.5px] font-bold text-done tabular" title="Agentes trabalhando agora">{busy}</span>}
                  {compact && busy > 0 && <span aria-hidden className="bm-live absolute right-3 top-1.5 h-1.5 w-1.5 rounded-full bg-done" />}
                </Link>
                {on && !compact && d.modules.length > 0 && (
                  <ul className="bm-enter mb-1.5 ml-[26px] mt-0.5 space-y-px border-l border-line pl-3">
                    {d.modules.map((m) => {
                      const active = here.module?.href === m.href;
                      return (
                        <li key={m.href}>
                          <Link href={m.href} aria-current={active ? "page" : undefined}
                            className={cx("relative flex items-center gap-2 rounded-lg px-2.5 py-[5px] text-[12.5px] transition-colors", active ? "bg-white/[0.06] font-semibold text-white before:absolute before:-left-[13px] before:top-1/2 before:h-1.5 before:w-1.5 before:-translate-y-1/2 before:rounded-full before:bg-[var(--dept)] before:shadow-[0_0_8px_var(--dept)]" : "text-ink-3 hover:text-ink")}>
                            <span className="min-w-0 flex-1 truncate">{m.label}</span>
                            {m.href === "/aprovacoes" && pendingApprovals > 0 && <span aria-hidden className="rounded-full bg-rec px-1.5 text-[10.5px] font-bold text-white tabular">{pendingApprovals}</span>}
                          </Link>
                        </li>
                      );
                    })}
                  </ul>
                )}
              </li>
            );
          })}
        </ul>
      </div>

      <div className={cx("border-t border-line px-4 py-3", compact && "px-0")}>
        {live.enabled && live.workerOk !== null && (
          <p className={cx("mb-2 flex items-center gap-2 text-[11.5px] text-ink-3", compact && "justify-center")} title={live.workerOk ? "Worker ativo: automações e agentes rodando" : "Worker parado: automações e agentes não estão rodando"}>
            <span aria-hidden className={cx("h-2 w-2 rounded-full", live.workerOk ? "bg-done bm-live" : "bg-rec")} />
            {!compact && (live.workerOk ? "Operação automática rodando" : "Operação automática parada")}
          </p>
        )}
        <button type="button" onClick={() => setCollapsed((v) => !v)} className={cx("hidden items-center gap-2 rounded-lg px-1 py-1 text-[12px] text-ink-3 hover:text-ink lg:flex", compact && "mx-auto")} aria-label={collapsed ? "Expandir menu" : "Recolher menu"}>
          {collapsed ? <ChevronsRight size={15} /> : <><ChevronsLeft size={15} />Recolher</>}
        </button>
      </div>
    </nav>
  );

  return (
    <>
      <button type="button" onClick={() => setOpen(true)} className="bm-chrome fixed left-3 top-3.5 z-40 rounded-xl border border-line-strong bg-[rgb(10_12_32/0.85)] p-2 text-ink shadow-[inset_0_1px_0_rgb(255_255_255/0.08)] backdrop-blur transition-colors hover:border-motion-dark lg:hidden" aria-label="Abrir menu">
        <Menu size={20} />
      </button>
      <aside className="bm-chrome fixed inset-y-0 left-0 z-30 hidden border-r border-line bg-[linear-gradient(180deg,rgb(10_12_34/0.86),rgb(5_6_18/0.9))] shadow-[inset_-1px_0_0_rgb(190_196_255/0.05),20px_0_60px_-40px_rgb(0_0_0/0.9)] backdrop-blur-xl transition-[width] duration-300 lg:block" style={{ width: "var(--rail)" }}>
        {list(collapsed)}
      </aside>
      {open && (
        <div className="fixed inset-0 z-50 lg:hidden" role="dialog" aria-modal="true" aria-label="Menu">
          <div className="absolute inset-0 bg-[rgb(2_3_8/0.7)] backdrop-blur-sm animate-[bm-fade_.25s_ease_both]" onClick={() => setOpen(false)} />
          <aside className="absolute inset-y-0 left-0 w-[290px] border-r border-line-strong bg-[linear-gradient(180deg,#0A0C22,#04050E)] shadow-[30px_0_80px_-30px_rgb(0_0_0/0.95)] animate-[bm-drawer_.42s_var(--ease-out-expo)_both]">
            <button type="button" onClick={() => setOpen(false)} className="absolute right-3 top-5 text-ink-3" aria-label="Fechar menu"><X size={20} /></button>
            {list(false)}
          </aside>
        </div>
      )}
    </>
  );
}
