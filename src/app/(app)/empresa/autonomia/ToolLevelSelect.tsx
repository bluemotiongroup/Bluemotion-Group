"use client";
import { useState, useTransition } from "react";
import { Select } from "@/components/ui";
import { setToolLevelAction } from "../actions";

export function ToolLevelSelect({ tool, value, defaultLevel, sensitive }: { tool: string; value: number | null; defaultLevel: number; sensitive: boolean }) {
  const [pending, start] = useTransition();
  const [msg, setMsg] = useState<{ ok: boolean; text: string } | null>(null);
  return (
    <span className="inline-flex items-center gap-2">
      <Select className="w-52" aria-label={`Nível de ${tool}`} defaultValue={value === null ? "" : String(value)} disabled={pending}
        onChange={(e) => start(async () => { const r = await setToolLevelAction(tool, e.target.value); setMsg({ ok: !!r?.ok, text: r?.ok ? "Salvo" : r?.message ?? "Falhou" }); })}>
        <option value="">Padrão (nível {defaultLevel})</option>
        {[1, 2, 3, 4].filter((l) => !sensitive || l >= 3).map((l) => <option key={l} value={l}>Nível {l}</option>)}
      </Select>
      {msg && <span role="status" className={msg.ok ? "text-xs text-done" : "text-xs text-rec"}>{msg.text}</span>}
    </span>
  );
}
