"use client";
import { useRouter } from "next/navigation";
import { useEffect, useMemo, useRef, useState } from "react";
import { CornerDownLeft, Search } from "lucide-react";
import { cx } from "@/components/ui";
import { deptHome } from "@/lib/agency";
import { iconFor } from "./icons";
import type { RailDept } from "./DeptRail";

type Item = { href: string; label: string; dept: string; accent: string; icon: string; kind: "sala" | "modulo" | "sede" };
const norm = (s: string) => s.normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase();

/**
 * "Ir para…" (Ctrl/⌘ + K): chega a qualquer sala ou módulo sem caminhar pela sede.
 * Mostra só o que a pessoa pode acessar (a lista vem filtrada do servidor).
 */
export function JumpPalette({ depts }: { depts: RailDept[] }) {
  const router = useRouter();
  const dialog = useRef<HTMLDialogElement>(null);
  const input = useRef<HTMLInputElement>(null);
  const [q, setQ] = useState("");
  const [sel, setSel] = useState(0);
  const items = useMemo<Item[]>(() => {
    const all: Item[] = [{ href: "/", label: "Sede (3D)", dept: "Recepção", accent: "#5B7CFF", icon: "building", kind: "sede" }];
    for (const d of depts) {
      if (d.key !== "recepcao") all.push({ href: deptHome(d.key), label: d.name, dept: "Sala", accent: d.accent, icon: d.icon, kind: "sala" });
      for (const m of d.modules) if (m.href !== "/") all.push({ href: m.href, label: m.label, dept: d.name, accent: d.accent, icon: m.icon, kind: "modulo" });
    }
    return all;
  }, [depts]);
  const shown = useMemo(() => {
    const t = norm(q.trim());
    return t ? items.filter((i) => norm(`${i.label} ${i.dept}`).includes(t)) : items;
  }, [items, q]);

  const open = () => { setQ(""); setSel(0); dialog.current?.showModal(); setTimeout(() => input.current?.focus(), 0); };
  const go = (i?: Item) => { if (!i) return; dialog.current?.close(); router.push(i.href); };
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => { if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === "k") { e.preventDefault(); open(); } };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, []);
  useEffect(() => setSel(0), [q]);

  return (
    <>
      <button type="button" onClick={open} className="hidden h-10 shrink-0 items-center gap-2 rounded-full border border-line bg-white/[0.03] px-3.5 text-[13px] text-ink-3 transition-colors hover:border-line-strong hover:text-ink md:inline-flex" aria-label="Ir para uma sala ou módulo">
        <Search size={15} />Ir para…<kbd className="ml-1 rounded-md border border-line bg-white/[0.04] px-1.5 py-px font-sans text-[10.5px]">Ctrl K</kbd>
      </button>
      <dialog ref={dialog} aria-label="Ir para" className="glass-strong mx-auto mt-[12vh] w-[min(92vw,560px)] overflow-hidden rounded-2xl p-0 text-ink shadow-2xl">
        <div className="flex items-center gap-3 border-b border-line px-4">
          <Search size={17} className="text-ink-3" />
          <input ref={input} value={q} onChange={(e) => setQ(e.target.value)} placeholder="Sala, módulo ou função… (ex.: propostas, mídia, financeiro)"
            className="h-14 w-full bg-transparent text-[15px] text-ink placeholder:text-ink-3 focus:outline-none"
            onKeyDown={(e) => {
              if (e.key === "ArrowDown") { e.preventDefault(); setSel((s) => Math.min(shown.length - 1, s + 1)); }
              else if (e.key === "ArrowUp") { e.preventDefault(); setSel((s) => Math.max(0, s - 1)); }
              else if (e.key === "Enter") { e.preventDefault(); go(shown[sel]); }
            }} />
        </div>
        <ul className="max-h-[52vh] overflow-y-auto p-2" role="listbox" aria-label="Destinos">
          {shown.map((i, idx) => {
            const Icon = iconFor(i.icon);
            return (
              <li key={i.href + i.label} role="option" aria-selected={idx === sel}>
                <button type="button" onMouseEnter={() => setSel(idx)} onClick={() => go(i)}
                  className={cx("flex w-full items-center gap-3 rounded-xl px-3 py-2.5 text-left transition-colors", idx === sel ? "bg-white/[0.07]" : "")}>
                  <span className="grid h-8 w-8 shrink-0 place-items-center rounded-lg" style={{ background: `color-mix(in srgb, ${i.accent} 20%, transparent)`, color: i.accent }}><Icon size={15} /></span>
                  <span className="min-w-0 flex-1"><span className="block truncate text-[14px] font-medium text-ink">{i.label}</span><span className="block truncate text-[12px] text-ink-3">{i.kind === "sala" ? "Entrar na sala" : i.kind === "sede" ? "Página inicial" : i.dept}</span></span>
                  {idx === sel && <CornerDownLeft size={14} className="text-ink-3" />}
                </button>
              </li>
            );
          })}
          {!shown.length && <li className="px-3 py-6 text-center text-sm text-ink-3">Nada encontrado.</li>}
        </ul>
      </dialog>
    </>
  );
}
