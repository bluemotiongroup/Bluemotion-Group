"use client";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import Link from "next/link";
import { Crown, Footprints, Map as MapIcon, Maximize2, Minimize2, PanelLeft, PanelLeftClose, X } from "lucide-react";
import { ZONES, ZONE_BY_KEY, zoneForDepartment, type ZoneKey } from "@/lib/hq-layout";
import type { HeadquartersState } from "@/server/hq/state";
import { Badge } from "@/components/ui";
import { formatDateTime } from "@/lib/format";
import { AGENT_STATE, CAPABILITY, TASK_STATUS, pct, usd } from "../empresa/labels";
import { buildSede, type Mode, type SedeApi } from "./scene";
import { STATE_COLOR } from "./scene/agents";

type Agent = HeadquartersState["agents"][number];
const POLL_MS = 5000;
const INTRO_SEEN = "bm-sede-abertura-vista"; // por sessão do navegador
const INTRO_OFF = "bm-sede-sem-abertura"; // preferência do navegador
/** Ordem do menu rápido: a Diretoria primeiro, depois o caminho natural de quem visita a sede. */
const DOCK: ZoneKey[] = ["diretoria", "recepcao", "comercial", "atendimento", "marketing", "criacao", "estudio", "eventos", "financeiro", "tecnologia", "operacoes", "reunioes", "convivencia"];
const TONE_CLASS = { ok: "text-done", warn: "text-pending", bad: "text-rec", muted: "text-ink-3", brand: "text-motion" } as const;

function readStore(store: "local" | "session", key: string) {
  try { return (store === "local" ? window.localStorage : window.sessionStorage).getItem(key); } catch { return null; }
}
function writeStore(store: "local" | "session", key: string, value: string | null) {
  try { const s = store === "local" ? window.localStorage : window.sessionStorage; if (value === null) s.removeItem(key); else s.setItem(key, value); } catch { /* armazenamento indisponível: só não lembra a escolha */ }
}
const initials = (name: string) => name.replace(/^Agente (de |da |do )?/i, "").split(/\s+/).slice(0, 2).map((w) => w[0]).join("").toUpperCase();

export default function Sede3D({ initial }: { initial: HeadquartersState }) {
  const shell = useRef<HTMLDivElement>(null);
  const mount = useRef<HTMLDivElement>(null);
  const api = useRef<SedeApi | null>(null);
  const [state, setState] = useState(initial);
  const [agentKey, setAgentKey] = useState<string | null>(null);
  const [zoneKey, setZoneKey] = useState<ZoneKey | null>(null);
  const [mode, setModeState] = useState<Mode>("overview");
  const [ready, setReady] = useState(false);
  const [intro, setIntro] = useState(false);
  const [introOff, setIntroOff] = useState(false);
  const [webglError, setWebglError] = useState<string | null>(null);
  const [offline, setOffline] = useState(false);
  const [dockOpen, setDockOpen] = useState(true);
  const [full, setFull] = useState(false);
  const [summaryOpen, setSummaryOpen] = useState(true);

  const areaOf = useMemo(() => new Map(state.departments.map((d) => [d.slug, d.area])), [state.departments]);
  const zoneOf = useCallback((a: Agent) => zoneForDepartment(a.department, areaOf.get(a.department)), [areaOf]);

  useEffect(() => {
    const off = readStore("local", INTRO_OFF) === "1";
    setIntroOff(off);
    const playIntro = !off && !readStore("session", INTRO_SEEN) && !window.matchMedia?.("(prefers-reduced-motion: reduce)").matches;
    if (window.innerWidth < 1024) setDockOpen(false);
    try {
      api.current = buildSede(mount.current!, initial, {
        onSelectAgent: (k) => { setAgentKey(k); if (k) setZoneKey(null); },
        onZone: (k) => { setZoneKey(k); setAgentKey(null); },
        onReady: () => setReady(true),
        onMode: (m) => {
          setModeState(m);
          // Caminhando, a tela fica livre: recolhe o menu e o painel; na visão geral o menu volta.
          if (m === "walk") { setDockOpen(false); setZoneKey(null); setSummaryOpen(false); }
          else setDockOpen(window.innerWidth >= 1024);
        },
        onIntroEnd: () => { setIntro(false); writeStore("session", INTRO_SEEN, "1"); },
      }, { intro: playIntro });
      setIntro(playIntro);
      setSummaryOpen(playIntro); // o resumo abre sozinho só na primeira visita da sessão
    } catch (e) {
      setWebglError((e as Error).message || "WebGL indisponível");
    }
    return () => { api.current?.dispose(); api.current = null; };
  }, [initial]);

  // Estado real a cada 5 s (pausa com a aba escondida).
  useEffect(() => {
    let stop = false;
    const tick = async () => {
      if (document.hidden) return;
      try {
        const r = await fetch("/api/sede/estado", { cache: "no-store" });
        if (!r.ok) throw new Error(String(r.status));
        const s = (await r.json()) as HeadquartersState;
        if (!stop) { setState(s); setOffline(false); }
      } catch { if (!stop) setOffline(true); }
    };
    const id = setInterval(tick, POLL_MS);
    return () => { stop = true; clearInterval(id); };
  }, []);
  useEffect(() => { api.current?.update(state); }, [state]);

  useEffect(() => {
    const onFs = () => setFull(document.fullscreenElement === shell.current);
    const onKey = (e: KeyboardEvent) => {
      if (e.key !== "Escape") return;
      if (api.current && mode === "walk") { api.current.setMode("overview"); return; }
      setAgentKey(null); setZoneKey(null); api.current?.select(null);
    };
    document.addEventListener("fullscreenchange", onFs);
    window.addEventListener("keydown", onKey);
    return () => { document.removeEventListener("fullscreenchange", onFs); window.removeEventListener("keydown", onKey); };
  }, [mode]);

  const chooseAgent = (a: Agent) => { api.current?.focusZone(zoneOf(a)); api.current?.select(a.key); setAgentKey(a.key); setZoneKey(null); };
  const chooseZone = (k: ZoneKey) => { api.current?.focusZone(k); setZoneKey(k); setAgentKey(null); api.current?.select(null); };
  const overview = () => { api.current?.setMode("overview"); api.current?.focusZone(null); setZoneKey(null); setAgentKey(null); api.current?.select(null); };
  const toggleFull = () => { if (document.fullscreenElement) void document.exitFullscreen(); else void shell.current?.requestFullscreen?.(); };
  const toggleIntroOff = (v: boolean) => { setIntroOff(v); writeStore("local", INTRO_OFF, v ? "1" : null); };

  const agent = agentKey ? state.agents.find((a) => a.key === agentKey) : undefined;
  const zone = zoneKey ? ZONE_BY_KEY.get(zoneKey) : undefined;
  const working = state.agents.filter((a) => a.state === "working").length;
  const waiting = state.agents.filter((a) => a.state === "waiting_approval" || a.state === "blocked").length;
  const failing = state.agents.filter((a) => a.state === "error").length;
  const deptName = (slug: string) => state.departments.find((d) => d.slug === slug)?.name ?? slug;

  return (
    <div ref={shell} className={`relative overflow-hidden bg-studio text-white ${full ? "h-dvh" : "h-[calc(100dvh-8rem)] min-h-[560px] rounded-[var(--radius-panel)]"}`}>
      <div ref={mount} data-testid="office-canvas" data-ready={ready ? "true" : "false"} data-agents={state.agents.length} className="absolute inset-0" />

      {webglError && (
        <div className="absolute inset-0 overflow-y-auto bg-studio p-6 text-sm">
          <p className="mb-3 text-white/80">O navegador não conseguiu iniciar o 3D ({webglError}). As salas e os agentes abaixo mostram as mesmas informações.</p>
          <ul className="grid gap-2 sm:grid-cols-2 lg:grid-cols-3">
            {DOCK.map((k) => (
              <li key={k} className="rounded-lg bg-white/5 p-3">
                <p className="font-semibold">{ZONE_BY_KEY.get(k)!.name}</p>
                <ul className="mt-1 text-white/70">{state.agents.filter((a) => zoneOf(a) === k).map((a) => <li key={a.key}>{a.name}: {a.capability === "planned" ? "vaga planejada" : AGENT_STATE[a.state as keyof typeof AGENT_STATE]?.label}</li>)}</ul>
              </li>
            ))}
          </ul>
        </div>
      )}

      {/* Marca, situação real da operação e menu rápido de salas */}
      <div className={`pointer-events-none absolute bottom-16 left-3 top-3 flex w-[236px] flex-col gap-2 transition-opacity duration-700 ${intro ? "opacity-0" : "opacity-100"}`}>
        <div className="pointer-events-auto rounded-xl bg-studio/85 px-4 py-3 shadow-lg ring-1 ring-white/10 backdrop-blur">
          <p className="font-display text-[11px] font-semibold uppercase tracking-[0.18em] text-studio-ink">Bluemotion</p>
          <h1 className="font-display text-lg font-semibold leading-tight text-white">Sede digital</h1>
          <p className="mt-1.5 flex flex-wrap items-center gap-x-3 gap-y-1 text-[12px] text-studio-ink">
            <span className="inline-flex items-center gap-1.5"><Dot color={STATE_COLOR.working} />{working} trabalhando</span>
            {waiting > 0 && <span className="inline-flex items-center gap-1.5"><Dot color={STATE_COLOR.waiting_approval} />{waiting} aguardando</span>}
            {failing > 0 && <span className="inline-flex items-center gap-1.5"><Dot color={STATE_COLOR.error} />{failing} com falha</span>}
            <span className="inline-flex items-center gap-1.5"><Dot color={state.workerOk ? "#22C55E" : "#EF4444"} />{state.workerOk ? "automações rodando" : "worker parado"}</span>
          </p>
          <p className="mt-1 text-[11px] text-white/45">{offline ? "Sem conexão com o servidor agora" : `Dados de ${formatDateTime(state.at)}`}</p>
        </div>

        {!intro && (
        <nav aria-label="Salas da sede" className="pointer-events-auto flex min-h-0 flex-col">
          <button type="button" onClick={() => setDockOpen((v) => !v)} className="mb-2 inline-flex w-fit items-center gap-2 rounded-lg bg-studio/85 px-3 py-1.5 text-[12px] font-semibold ring-1 ring-white/10 backdrop-blur hover:bg-studio-2" aria-expanded={dockOpen}>
            {dockOpen ? <PanelLeftClose size={14} /> : <PanelLeft size={14} />}Salas
          </button>
          {dockOpen && (
            <ul className="min-h-0 flex-1 space-y-1 overflow-y-auto rounded-xl bg-studio/85 p-2 ring-1 ring-white/10 backdrop-blur">
              {DOCK.map((k) => {
                const z = ZONE_BY_KEY.get(k)!;
                const people = state.agents.filter((a) => zoneOf(a) === k);
                const busy = people.filter((a) => a.state === "working").length;
                return (
                  <li key={k} className={`rounded-lg px-2 py-1.5 ${zoneKey === k ? "bg-white/10" : ""}`}>
                    <button type="button" onClick={() => chooseZone(k)} className="flex w-full items-center gap-2 text-left text-[13px] font-semibold hover:text-white">
                      <span aria-hidden className="h-2.5 w-2.5 shrink-0 rounded-sm" style={{ background: z.accent }} />
                      <span className="flex-1 truncate">{z.name}</span>
                      {busy > 0 && <span className="rounded-full bg-[#22C55E]/20 px-1.5 text-[11px] font-medium text-[#86EFAC]">{busy}</span>}
                    </button>
                    {people.length > 0 && (
                      <div className="mt-1 flex flex-wrap gap-1 pl-4">
                        {people.map((a) => {
                          const planned = a.capability === "planned";
                          return (
                            <button key={a.key} type="button" data-agent-item={a.key} title={a.name} onClick={() => chooseAgent(a)}
                              className={`grid h-6 min-w-6 place-items-center rounded-full px-1 text-[10px] font-bold ring-2 transition hover:scale-110 ${agentKey === a.key ? "bg-white text-studio" : "bg-white/10 text-white"}`}
                              style={{ ["--tw-ring-color" as string]: planned ? "rgba(148,163,184,0.5)" : STATE_COLOR[a.state] ?? STATE_COLOR.idle, borderStyle: planned ? "dashed" : undefined }}>
                              {initials(a.name)}
                              <span className="sr-only">{a.name}: {planned ? "vaga planejada" : AGENT_STATE[a.state as keyof typeof AGENT_STATE]?.label}</span>
                            </button>
                          );
                        })}
                      </div>
                    )}
                  </li>
                );
              })}
            </ul>
          )}
        </nav>
        )}
      </div>

      {/* Ficha do agente, detalhe da sala ou resumo da sede */}
      {!intro && !agent && !zone && !summaryOpen && (
        <button type="button" onClick={() => setSummaryOpen(true)} className="absolute right-3 top-3 rounded-lg bg-white/95 px-3 py-1.5 text-[12px] font-semibold text-ink shadow-lg hover:bg-white">Resumo da sede</button>
      )}
      {!intro && (agent || zone || summaryOpen) && (
        <aside aria-live="polite" data-testid="office-panel" className="absolute right-3 top-3 max-h-[calc(100%-5.5rem)] w-[min(330px,calc(100%-1.5rem))] overflow-y-auto rounded-xl bg-white/95 p-4 text-sm text-ink shadow-xl backdrop-blur">
          <button type="button" aria-label="Fechar" onClick={() => { if (!agent && !zone) setSummaryOpen(false); setAgentKey(null); setZoneKey(null); api.current?.select(null); }} className="float-right -mr-1 -mt-1 rounded-full p-1 text-ink-3 hover:bg-canvas hover:text-ink"><X size={16} /></button>
          {agent ? <AgentCard agent={agent} dept={deptName(agent.department)} history={state.history[agent.key] ?? []} onRoom={() => chooseZone(zoneOf(agent))} roomName={ZONE_BY_KEY.get(zoneOf(agent))!.name} />
            : zone ? <ZoneCard zone={zone.key} state={state} agents={state.agents.filter((a) => zoneOf(a) === zone.key)} onAgent={chooseAgent} onWalk={() => api.current?.walkInto(zone.key)} />
            : <Overview state={state} />}
        </aside>
      )}

      {/* Modos de navegação */}
      {!intro && (
        <div className="absolute bottom-3 left-1/2 flex -translate-x-1/2 items-center gap-1 rounded-full bg-studio/90 p-1 shadow-lg ring-1 ring-white/10 backdrop-blur">
          <ModeButton active={mode === "overview"} onClick={overview} icon={<MapIcon size={15} />} label="Visão geral" />
          <ModeButton active={mode === "walk"} onClick={() => api.current?.setMode(mode === "walk" ? "overview" : "walk")} icon={<Footprints size={15} />} label="Caminhar" />
          <ModeButton active={zoneKey === "diretoria" && mode === "overview"} onClick={() => chooseZone("diretoria")} icon={<Crown size={15} />} label="Diretoria" />
          <ModeButton active={full} onClick={toggleFull} icon={full ? <Minimize2 size={15} /> : <Maximize2 size={15} />} label={full ? "Sair da tela cheia" : "Tela cheia"} />
        </div>
      )}
      {!intro && mode === "walk" && (
        <p className="pointer-events-none absolute bottom-16 left-1/2 -translate-x-1/2 rounded-full bg-studio/80 px-4 py-1.5 text-[12px] text-white/85">
          W A S D ou setas para andar · arraste para olhar · Shift para ir mais rápido · Esc volta à visão geral
        </p>
      )}

      {/* Legenda */}
      {!intro && mode !== "walk" && (
        <div className="pointer-events-none absolute bottom-3 right-3 hidden max-w-[330px] flex-wrap gap-x-3 gap-y-1 rounded-lg bg-studio/80 px-3 py-2 text-[11px] text-white/80 xl:flex">
          {(["working", "idle", "waiting_approval", "error", "paused"] as const).map((s) => (
            <span key={s} className="inline-flex items-center gap-1.5"><Dot color={STATE_COLOR[s]} />{AGENT_STATE[s].label}</span>
          ))}
          <span className="inline-flex items-center gap-1.5"><span className="inline-block h-2.5 w-2.5 rounded-full border border-dashed border-white/60" />Vaga planejada</span>
        </div>
      )}

      {/* Abertura */}
      {intro && (
        <div className="absolute inset-0 flex flex-col items-center justify-end bg-gradient-to-t from-studio/80 via-transparent to-transparent pb-16 text-center">
          <p className="animate-[sede-in_1.4s_ease-out_both] font-display text-5xl font-bold tracking-tight sm:text-6xl">bluemotion<span className="text-motion">.</span></p>
          <p className="mt-2 animate-[sede-in_1.4s_ease-out_0.5s_both] text-base text-white/80">Bem-vindo à sede. Tudo o que você vê aqui está acontecendo de verdade.</p>
          <div className="mt-6 flex items-center gap-4 text-[13px]">
            <button type="button" onClick={() => api.current?.skipIntro()} className="rounded-full bg-white px-4 py-1.5 font-semibold text-studio hover:bg-white/90">Pular abertura</button>
            <label className="inline-flex items-center gap-2 text-white/80"><input type="checkbox" checked={introOff} onChange={(e) => toggleIntroOff(e.target.checked)} />Não mostrar de novo</label>
          </div>
        </div>
      )}
    </div>
  );
}

function Dot({ color }: { color: string }) { return <span aria-hidden className="inline-block h-2.5 w-2.5 rounded-full" style={{ background: color }} />; }

function ModeButton({ active, onClick, icon, label }: { active: boolean; onClick: () => void; icon: React.ReactNode; label: string }) {
  return (
    <button type="button" onClick={onClick} aria-pressed={active} className={`inline-flex items-center gap-1.5 rounded-full px-3 py-1.5 text-[12.5px] font-semibold transition ${active ? "bg-white text-studio" : "text-white/85 hover:bg-white/10"}`}>
      {icon}<span className="hidden sm:inline">{label}</span><span className="sr-only sm:hidden">{label}</span>
    </button>
  );
}

function AgentCard({ agent, dept, history, roomName, onRoom }: { agent: Agent; dept: string; history: HeadquartersState["history"][string]; roomName: string; onRoom: () => void }) {
  const planned = agent.capability === "planned";
  const st = AGENT_STATE[agent.state as keyof typeof AGENT_STATE] ?? AGENT_STATE.idle;
  return (
    <div className="space-y-3">
      <div>
        <p className="text-xs text-ink-3">{dept} · <button type="button" className="underline-offset-2 hover:underline" onClick={onRoom}>{roomName}</button></p>
        <p className="text-base font-semibold">{agent.name}</p>
        <p className="text-ink-2">{agent.title}</p>
        <p className="mt-2 flex flex-wrap gap-1.5"><Badge tone={CAPABILITY[agent.capability as keyof typeof CAPABILITY].tone}>{CAPABILITY[agent.capability as keyof typeof CAPABILITY].label}</Badge>{!planned && <Badge tone={st.tone}>{st.label}</Badge>}</p>
      </div>
      {agent.stateReason && <p className="rounded-md bg-canvas px-3 py-2 text-[13px] text-ink-2">{agent.stateReason}</p>}
      <div>
        <p className="text-xs font-semibold text-ink-3">Tarefa atual</p>
        {agent.currentTask ? <Link className="font-medium hover:underline" href={`/empresa/tarefas/${agent.currentTask.id}`}>#{agent.currentTask.number} {agent.currentTask.title}</Link> : <p>Nenhuma</p>}
        {agent.lastActiveAt && <p className="text-[12px] text-ink-3">Última atividade: {formatDateTime(agent.lastActiveAt)}</p>}
      </div>
      <div>
        <p className="text-xs font-semibold text-ink-3">Responsabilidades</p>
        <ul className="list-disc pl-5">{agent.responsibilities.map((r) => <li key={r}>{r}</li>)}</ul>
      </div>
      {planned ? <p className="text-[13px] text-ink-2">Vaga planejada. Depende de: {agent.dependsOn}</p> : (
        <>
          {agent.metrics && (
            <div>
              <p className="text-xs font-semibold text-ink-3">Últimos 30 dias</p>
              <ul className="grid grid-cols-2 gap-1 text-[13px]">
                <li>Concluídas: <b>{agent.metrics.done}</b></li><li>Falhas: <b>{agent.metrics.failed}</b></li>
                <li>Escaladas: <b>{agent.metrics.escalated}</b></li><li>Em aberto: <b>{agent.metrics.open}</b></li>
                <li>Sucesso: <b>{pct(agent.metrics.successRate)}</b></li><li>Custo IA: <b>{usd(agent.metrics.costUsd)}</b></li>
              </ul>
            </div>
          )}
          <div>
            <p className="text-xs font-semibold text-ink-3">Histórico recente</p>
            {history.length ? (
              <ul className="space-y-1 text-[13px]">
                {history.map((h) => (
                  <li key={h.id}><Link className="hover:underline" href={`/empresa/tarefas/${h.id}`}>#{h.number} {h.title}</Link> <span className="text-ink-3">· {TASK_STATUS[h.status as keyof typeof TASK_STATUS]?.label ?? h.status}</span></li>
                ))}
              </ul>
            ) : <p className="text-[13px] text-ink-3">Nenhuma tarefa encerrada ainda.</p>}
          </div>
          <p className="text-[13px] text-ink-2">{agent.tools.length} ferramentas do cargo · teto de autonomia {agent.autonomyCeiling}</p>
          {agent.dependsOn && <p className="text-[13px] text-ink-3">Limitação: {agent.dependsOn}</p>}
        </>
      )}
      <Link className="inline-block font-semibold text-motion hover:underline" href={`/empresa/agentes/${agent.key}`}>Abrir ficha completa</Link>
    </div>
  );
}

function ZoneCard({ zone, state, agents, onAgent, onWalk }: { zone: ZoneKey; state: HeadquartersState; agents: Agent[]; onAgent: (a: Agent) => void; onWalk: () => void }) {
  const z = ZONE_BY_KEY.get(zone)!;
  const p = state.panels[zone];
  return (
    <div className="space-y-3">
      <div>
        <p className="text-xs font-semibold uppercase tracking-wide" style={{ color: z.accent }}>{z.name}</p>
        <p className="text-base font-semibold">{p.title}</p>
      </div>
      <ul className="grid grid-cols-2 gap-2">
        {p.kpis.map((k) => (
          <li key={k.label} className="rounded-lg bg-canvas px-3 py-2">
            <p className="text-[11px] text-ink-3">{k.label}</p>
            <p className={`text-[15px] font-semibold ${k.tone ? TONE_CLASS[k.tone] : ""}`}>{k.value}</p>
            {k.hint && <p className="text-[11px] text-ink-3">{k.hint}</p>}
          </li>
        ))}
      </ul>
      {p.bars && p.bars.length > 0 && (
        <ul className="space-y-1 text-[12px]">
          {p.bars.map((b) => { const max = Math.max(1, ...p.bars!.map((x) => x.value)); return (
            <li key={b.label} className="grid grid-cols-[110px_1fr_28px] items-center gap-2"><span className="truncate text-ink-2">{b.label}</span><span className="h-2 rounded-full bg-canvas"><span className="block h-2 rounded-full" style={{ width: `${(b.value / max) * 100}%`, background: z.accent }} /></span><b className="text-right">{b.value}</b></li>
          ); })}
        </ul>
      )}
      {p.feed && p.feed.length > 0 && <ul className="space-y-1 text-[13px]">{p.feed.map((f, i) => <li key={i} className={f.tone ? TONE_CLASS[f.tone] : "text-ink-2"}>• <span className="text-ink-2">{f.text}</span></li>)}</ul>}
      {p.note && <p className="rounded-md bg-pending-soft px-3 py-2 text-[12.5px] text-ink-2">{p.note}</p>}
      {agents.length > 0 && (
        <div>
          <p className="text-xs font-semibold text-ink-3">Agentes nesta sala</p>
          <ul className="mt-1 space-y-0.5">
            {agents.map((a) => (
              <li key={a.key}><button type="button" onClick={() => onAgent(a)} className="flex w-full items-center gap-2 rounded px-1 py-0.5 text-left text-[13px] hover:bg-canvas">
                <span aria-hidden className="inline-block h-2 w-2 rounded-full" style={{ background: a.capability === "planned" ? "transparent" : STATE_COLOR[a.state] ?? STATE_COLOR.idle, border: a.capability === "planned" ? "1px dashed #94A3B8" : undefined }} />
                <span className="flex-1 truncate">{a.name}</span>
                <span className="text-[11px] text-ink-3">{a.capability === "planned" ? "vaga planejada" : AGENT_STATE[a.state as keyof typeof AGENT_STATE]?.label}</span>
              </button></li>
            ))}
          </ul>
        </div>
      )}
      <div className="flex flex-wrap gap-2 pt-1">
        {p.links.map((l) => <Link key={l.href} href={l.href} className="rounded-full bg-motion px-3 py-1 text-[12.5px] font-semibold text-white hover:opacity-90">{l.label}</Link>)}
        <button type="button" onClick={onWalk} className="rounded-full border border-line px-3 py-1 text-[12.5px] font-semibold hover:bg-canvas">Entrar caminhando</button>
      </div>
    </div>
  );
}

function Overview({ state }: { state: HeadquartersState }) {
  const deps = [
    !state.integrations.ai && "IA: sem chave configurada, os agentes não executam tarefas.",
    !state.integrations.asaas && "Asaas: cobrança da mídia LED ainda não configurada.",
    !state.integrations.whatsapp && "WhatsApp: chave da Zernio pendente.",
    !state.integrations.microsoft && "Microsoft 365: agenda e e-mail aguardando o registro do app.",
  ].filter(Boolean) as string[];
  return (
    <div className="space-y-3">
      <p className="text-base font-semibold">Sede da Bluemotion</p>
      <p className="text-ink-2">Cada pessoa na sede é um agente. A postura, o aro no chão e a tela do computador mostram o estado gravado no sistema agora. Ninguém anda nem digita sem um fato real por trás.</p>
      <ul className="space-y-1 text-[13px]">
        <li>Na fila: <b>{state.queue.queued}</b> · em execução: <b>{state.queue.running}</b></li>
        <li>Aguardando aprovação: <b>{state.queue.waiting_approval}</b></li>
        <li>Autonomia real (30 dias): <b>{pct(state.totals.autonomyRate)}</b></li>
        <li>Mensagens entre agentes (15 min): <b>{state.links.length}</b></li>
      </ul>
      {deps.length > 0 && (
        <div className="rounded-md bg-pending-soft px-3 py-2 text-[12.5px]">
          <p className="font-semibold">Integrações que faltam</p>
          <ul className="mt-1 list-disc pl-4 text-ink-2">{deps.map((d) => <li key={d}>{d}</li>)}</ul>
        </div>
      )}
      <p className="text-[12px] text-ink-3">Clique numa sala, num painel, num computador ou num agente. Linhas no ar: azul = delegação, âmbar = escalonamento, verde = relatório.</p>
    </div>
  );
}
