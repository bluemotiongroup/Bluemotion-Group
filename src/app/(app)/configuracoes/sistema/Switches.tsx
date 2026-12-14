"use client";
import { useState, useTransition } from "react";
import { setSwitchAction } from "../actions";

function Switch({ label, description, value, onChange, disabled, tone = "rec" }: { label: string; description: string; value: boolean; onChange: (v: boolean) => void; disabled?: boolean; tone?: "rec" | "motion" }) {
  return (
    <label className="flex cursor-pointer items-start justify-between gap-4 rounded-[var(--radius-control)] border border-line p-4">
      <span><span className="block text-sm font-semibold">{label}</span><span className="text-[13px] text-ink-2">{description}</span></span>
      <span className="relative mt-1 inline-flex h-5 w-9 shrink-0 items-center">
        <input type="checkbox" role="switch" checked={value} disabled={disabled} onChange={(e) => onChange(e.target.checked)} className="peer sr-only" />
        <span className={`absolute inset-0 rounded-full bg-line-strong transition-colors ${tone === "motion" ? "peer-checked:bg-motion" : "peer-checked:bg-rec"} peer-focus-visible:ring-2 peer-focus-visible:ring-motion`} />
        <span className="absolute left-0.5 h-4 w-4 rounded-full bg-white shadow transition-transform peer-checked:translate-x-4" />
      </span>
    </label>
  );
}

export function Switches({ aiPaused, automationsPaused, agentsPaused, webSearch, envLocked }: { aiPaused: boolean; automationsPaused: boolean; agentsPaused: boolean; webSearch: boolean; envLocked: boolean }) {
  const [ai, setAi] = useState(aiPaused);
  const [web, setWeb] = useState(webSearch);
  const [auto, setAuto] = useState(automationsPaused);
  const [agents, setAgents] = useState(agentsPaused);
  const [error, setError] = useState<string | null>(null);
  const [pending, start] = useTransition();
  const flip = (key: "ai" | "automations" | "agents" | "webSearch", v: boolean, set: (v: boolean) => void) => {
    set(v); setError(null);
    start(async () => { const r = await setSwitchAction(key, v); if (r && !r.ok) { set(!v); setError(r.message ?? "Falhou"); } });
  };
  return (
    <div className="grid gap-3 md:grid-cols-2">
      <Switch label="Pausar o Jarvis" description="Bloqueia novas conversas e execuções de agentes para todos." value={ai} disabled={pending} onChange={(v) => flip("ai", v, setAi)} />
      <Switch label="Pausar automações" description={envLocked ? "Pausadas pela variável AUTOMATIONS_PAUSED no servidor." : "Nenhuma automação agendada ou manual será executada."} value={auto} disabled={pending || envLocked} onChange={(v) => flip("automations", v, setAuto)} />
      <Switch label="Pausar agentes autônomos" description="O worker para de executar tarefas de agentes; elas ficam na fila. A conversa com o Jarvis continua." value={agents} disabled={pending} onChange={(v) => flip("agents", v, setAgents)} />
      <Switch tone="motion" label="Pesquisa web dos agentes" description="Liga a pesquisa na internet para o Agente Comercial e o de Inteligência de Mercado (prospecção). Custa US$ 10 por 1.000 buscas, dentro do limite mensal de IA, e precisa estar habilitada no Console da Anthropic." value={web} disabled={pending} onChange={(v) => flip("webSearch", v, setWeb)} />
      {error && <p role="alert" className="text-sm font-medium text-rec">{error}</p>}
    </div>
  );
}
