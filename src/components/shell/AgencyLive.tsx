"use client";
import { createContext, useContext, useEffect, useMemo, useState } from "react";
import { zoneForDepartment, type ZoneKey } from "@/lib/hq-layout";
import type { AgentPresence } from "@/server/agents/state";

type Agent = AgentPresence["agents"][number] & { zone: ZoneKey };
type Live = { agents: Agent[]; workerOk: boolean | null; waitingApproval: number; at: string | null; enabled: boolean };

const Ctx = createContext<Live>({ agents: [], workerOk: null, waitingApproval: 0, at: null, enabled: false });
const POLL_MS = 8000;

/**
 * Presença real dos agentes compartilhada pelo menu e pela faixa da sala (uma única consulta para a tela inteira).
 * Sem a permissão de ver a empresa, nada é consultado e a interface simplesmente não mostra agentes.
 */
export function AgencyLiveProvider({ enabled, children }: { enabled: boolean; children: React.ReactNode }) {
  const [data, setData] = useState<AgentPresence | null>(null);
  useEffect(() => {
    if (!enabled) return;
    let stop = false;
    const tick = async () => {
      if (document.hidden) return;
      try {
        const r = await fetch("/api/sede/agentes", { cache: "no-store" });
        if (r.ok && !stop) setData(await r.json());
      } catch { /* sem conexão agora: mantém o último estado conhecido */ }
    };
    void tick();
    const id = setInterval(tick, POLL_MS);
    return () => { stop = true; clearInterval(id); };
  }, [enabled]);
  const value = useMemo<Live>(() => ({
    enabled,
    at: data?.at ?? null,
    workerOk: data ? data.workerOk : null,
    waitingApproval: data?.waitingApproval ?? 0,
    agents: (data?.agents ?? []).map((a) => ({ ...a, zone: zoneForDepartment(a.department, a.area) })),
  }), [data, enabled]);
  return <Ctx.Provider value={value}>{children}</Ctx.Provider>;
}

export const useAgencyLive = () => useContext(Ctx);

export const STATE_DOT: Record<string, string> = {
  working: "#22C55E", waiting_approval: "#F59E0B", blocked: "#F59E0B", error: "#EF4444", paused: "#9CA3AF", idle: "#94A3B8",
};
export const STATE_LABEL: Record<string, string> = {
  working: "Trabalhando", waiting_approval: "Aguardando aprovação", blocked: "Bloqueado", error: "Última execução falhou", paused: "Pausado", idle: "Disponível",
};
