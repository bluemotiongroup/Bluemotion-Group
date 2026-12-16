"use client";
import Link from "next/link";
import { useAgencyLive, STATE_DOT, STATE_LABEL } from "@/components/shell/AgencyLive";
import type { ZoneKey } from "@/lib/hq-layout";

type Seed = { key: string; name: string; title: string; capability: string; state: string; stateReason: string | null; currentTask: { id: string; number: number; title: string | null } | null };

/** Equipe de IA da sala, com o estado real atualizado a cada poucos segundos (o servidor entrega o primeiro retrato). */
export function RoomCrew({ zone, seed }: { zone: ZoneKey; seed: Seed[] }) {
  const live = useAgencyLive();
  const people: Seed[] = live.at ? live.agents.filter((a) => a.zone === zone) : seed;
  if (!people.length) return <p className="text-sm text-ink-3">Nenhum agente trabalha nesta sala.</p>;
  return (
    <ul className="grid gap-3">
      {people.map((a) => {
        const planned = a.capability === "planned";
        const color = planned ? "rgb(148 163 214 / 0.4)" : STATE_DOT[a.state] ?? STATE_DOT.idle;
        return (
          <li key={a.key}>
            <Link href={`/empresa/agentes/${a.key}`} className="glass group flex h-full gap-3 rounded-2xl p-4 transition-colors hover:border-line-strong hover:bg-raised/70">
              <span className="relative grid h-11 w-11 shrink-0 place-items-center rounded-full border-2 bg-white/[0.04] font-display text-[13px] font-bold text-white" style={{ borderColor: color, borderStyle: planned ? "dashed" : "solid" }}>
                {a.name.replace(/^Agente (de |da |do )?/i, "").split(/\s+/).slice(0, 2).map((w) => w[0]).join("").toUpperCase()}
                {a.state === "working" && !planned && <span aria-hidden className="bm-live absolute -right-0.5 -top-0.5 h-2.5 w-2.5 rounded-full ring-2 ring-canvas" style={{ background: color }} />}
              </span>
              <span className="min-w-0 flex-1">
                <span className="block truncate font-semibold text-ink group-hover:text-white">{a.name}</span>
                <span className="block truncate text-[12.5px] text-ink-3">{a.title}</span>
                <span className="mt-1.5 inline-flex items-center gap-1.5 text-[12px] font-medium" style={{ color: planned ? undefined : color }}>
                  <span aria-hidden className="h-1.5 w-1.5 rounded-full" style={{ background: color }} />
                  {planned ? <span className="text-ink-3">Vaga planejada</span> : STATE_LABEL[a.state] ?? a.state}
                </span>
                {a.currentTask && <span className="mt-1 block truncate text-[12.5px] text-ink-2">#{a.currentTask.number} {a.currentTask.title}</span>}
                {!a.currentTask && a.stateReason && <span className="mt-1 block truncate text-[12.5px] text-ink-3">{a.stateReason}</span>}
              </span>
            </Link>
          </li>
        );
      })}
    </ul>
  );
}
