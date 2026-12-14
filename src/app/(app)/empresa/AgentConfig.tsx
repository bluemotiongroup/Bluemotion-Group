"use client";
import { useState, useTransition } from "react";
import { Button, Select } from "@/components/ui";
import { setAgentConfigAction } from "./actions";

/** Teto de autonomia e pausa do agente (permissão company.manage). */
export function AgentConfig({ agentKey, ceiling, enabled, planned }: { agentKey: string; ceiling: number; enabled: boolean; planned: boolean }) {
  const [pending, start] = useTransition();
  const [msg, setMsg] = useState<{ ok: boolean; text: string } | null>(null);
  const run = (patch: { autonomyCeiling?: number; enabled?: boolean }) => start(async () => { const r = await setAgentConfigAction(agentKey, patch); setMsg({ ok: !!r?.ok, text: r?.message ?? "" }); });
  return (
    <div className="flex flex-wrap items-end gap-3">
      <label className="block">
        <span className="mb-1.5 block text-[13px] font-semibold text-ink-2">Teto de autonomia</span>
        <Select className="w-72" defaultValue={String(ceiling)} disabled={pending || planned} onChange={(e) => run({ autonomyCeiling: Number(e.target.value) })} aria-label="Teto de autonomia">
          <option value="1">Nível 1 · só execução automática</option>
          <option value="2">Nível 2 · decisões dentro dos limites</option>
          <option value="3">Nível 3 · pede aprovação só no nível 3</option>
        </Select>
      </label>
      <Button type="button" variant={enabled ? "danger" : "primary"} disabled={pending || planned} onClick={() => run({ enabled: !enabled })}>{enabled ? "Pausar agente" : "Reativar agente"}</Button>
      {msg?.text && <span role="status" className={msg.ok ? "text-xs font-medium text-done" : "text-xs font-medium text-rec"}>{msg.text}</span>}
    </div>
  );
}
