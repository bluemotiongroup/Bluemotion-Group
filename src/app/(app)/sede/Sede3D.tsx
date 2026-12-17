"use client";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { ArrowRight, Crown, Footprints, Map as MapIcon, Maximize2, Minimize2, Moon, PanelLeft, PanelLeftClose, Play, Sun, X } from "lucide-react";
import { ZONE_BY_KEY, zoneForDepartment, type ZoneKey } from "@/lib/hq-layout";
import { ZONE_DESTINATION } from "@/lib/agency";
import type { HeadquartersState } from "@/server/hq/state";
import { Badge } from "@/components/ui";
import { formatDateTime } from "@/lib/format";
import { AGENT_STATE, CAPABILITY, TASK_STATUS, pct, usd } from "../empresa/labels";
import { buildSede, type Mode, type SedeApi } from "./scene";
import { STATE_COLOR } from "./scene/agents";
import { Experience } from "./experience/Experience";
import { TIME_LABEL, type TimePreset } from "./scene/sky";

type Agent = HeadquartersState["agents"][number];
const POLL_MS = 5000;
const INTRO_SEEN = "bm-sede-abertura-vista"; // por sessão do navegador
const INTRO_OFF = "bm-sede-sem-abertura"; // preferência do navegador
/** Ordem do menu de salas: o caminho natural de quem visita a sede, com a Diretoria no topo. */
const DOCK: ZoneKey[] = ["diretoria", "recepcao", "comercial", "atendimento", "marketing", "criacao", "estudio", "eventos", "financeiro", "tecnologia", "operacoes", "reunioes", "convivencia"];
const TONE_CLASS = { ok: "text-done", warn: "text-pending", bad: "text-rec", muted: "text-ink-3", brand: "text-[#A9BDFF]" } as const;
const DOOR_LABELS = Object.fromEntries(Object.entries(ZONE_DESTINATION).map(([k, v]) => [k, v!.label])) as Partial<Record<ZoneKey, string>>;

function readStore(store: "local" | "session", key: string) {
  try { return (store === "local" ? window.localStorage : window.sessionStorage).getItem(key); } catch { return null; }
}
function writeStore(store: "local" | "session", key: string, value: string | null) {
  try { const s = store === "local" ? window.localStorage : window.sessionStorage; if (value === null) s.removeItem(key); else s.setItem(key, value); } catch { /* armazenamento indisponível: só não lembra a escolha */ }
}
const initials = (name: string) => name.replace(/^Agente (de |da |do )?/i, "").split(/\s+/).slice(0, 2).map((w) => w[0]).join("").toUpperCase();

export default function Sede3D({ initial, greeting, focus, walk, allowed, experience }: { initial: HeadquartersState; greeting: string; focus: ZoneKey | null; walk: boolean; allowed: string[]; experience: boolean }) {
  const router = useRouter();
  const shell = useRef<HTMLDivElement>(null);
  const mount = useRef<HTMLDivElement>(null);
  const api = useRef<SedeApi | null>(null);
  const [state, setState] = useState(initial);
  const [agentKey, setAgentKey] = useState<string | null>(null);
  const [zoneKey, setZoneKey] = useState<ZoneKey | null>(focus);
  const [mode, setModeState] = useState<Mode>("overview");
  const [ready, setReady] = useState(false);
  // Hora do dia na sede (o sol segue o relógio de São Paulo em "Agora"); a escolha fica salva neste navegador
  const [hora, setHora] = useState<TimePreset>(() => { try { const v = localStorage.getItem("bm-sede-hora"); return v && v in TIME_LABEL ? (v as TimePreset) : "agora"; } catch { return "agora"; } });
  useEffect(() => { if (!ready) return; api.current?.setTime(hora); try { localStorage.setItem("bm-sede-hora", hora); } catch { /* sem armazenamento */ } }, [hora, ready]);
  const [intro, setIntro] = useState(false);
  const [introOff, setIntroOff] = useState(false);
  const [webglError, setWebglError] = useState<string | null>(null);
  const [offline, setOffline] = useState(false);
  const [dockOpen, setDockOpen] = useState(true);
  const [full, setFull] = useState(false);
  const [summaryOpen, setSummaryOpen] = useState(false);
  const [nearDoor, setNearDoor] = useState<ZoneKey | null>(null);
  const [entering, setEntering] = useState<string | null>(null);
  // Bluemotion Experience: filme (câmera do sistema) ou exploração livre (câmera da pessoa)
  const [xp, setXp] = useState<null | "film" | "explore">(null);
  const [xpSplash, setXpSplash] = useState(experience);
  const film = xp === "film";

  const areaOf = useMemo(() => new Map(state.departments.map((d) => [d.slug, d.area])), [state.departments]);
  const zoneOf = useCallback((a: Agent) => zoneForDepartment(a.department, areaOf.get(a.department)), [areaOf]);

  /** Entra na área do sistema que a sala representa, com uma transição curta. */
  const enter = useCallback((k: ZoneKey) => {
    const dest = ZONE_DESTINATION[k];
    if (!dest) { api.current?.focusZone(k); setZoneKey(k); return; }
    setEntering(dest.label);
    router.prefetch(dest.href);
    window.setTimeout(() => router.push(dest.href), 420);
  }, [router]);

  useEffect(() => {
    const off = readStore("local", INTRO_OFF) === "1";
    setIntroOff(off);
    const playIntro = !focus && !experience && !off && !readStore("session", INTRO_SEEN) && !window.matchMedia?.("(prefers-reduced-motion: reduce)").matches;
    if (window.innerWidth < 1280) setDockOpen(false);
    try {
      api.current = buildSede(mount.current!, initial, {
        onSelectAgent: (k) => { setAgentKey(k); if (k) setZoneKey(null); },
        onZone: (k) => { setZoneKey(k); setAgentKey(null); },
        onReady: () => setReady(true),
        onMode: (m) => {
          setModeState(m);
          // Caminhando, a tela fica livre: recolhe o menu e o painel; na visão geral o menu volta.
          if (m === "walk") { setDockOpen(false); setZoneKey(null); setSummaryOpen(false); }
          else setDockOpen(window.innerWidth >= 1280);
        },
        onIntroEnd: () => { setIntro(false); writeStore("session", INTRO_SEEN, "1"); },
        onEnter: (k) => enter(k),
        onNearDoor: setNearDoor,
      }, { intro: playIntro, doorLabels: DOOR_LABELS });
      setIntro(playIntro);
      setSummaryOpen(playIntro); // o resumo abre sozinho só na primeira visita da sessão
      if (focus && walk) api.current.walkInto(focus);
      else if (focus) api.current.focusZone(focus);
    } catch (e) {
      setWebglError((e as Error).message || "WebGL indisponível");
    }
    return () => { api.current?.dispose(); api.current = null; };
    // eslint-disable-next-line react-hooks/exhaustive-deps -- a abertura só depende de como a página foi aberta
  }, [initial, focus, walk, enter]);
  useEffect(() => { if (experience) setXpSplash(true); }, [experience]);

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
      if (e.key !== "Escape" || xp) return;
      if (api.current && mode === "walk") { api.current.setMode("overview"); return; }
      setAgentKey(null); setZoneKey(null); api.current?.select(null);
    };
    document.addEventListener("fullscreenchange", onFs);
    window.addEventListener("keydown", onKey);
    return () => { document.removeEventListener("fullscreenchange", onFs); window.removeEventListener("keydown", onKey); };
  }, [mode, xp]);

  const startExperience = () => {
    if (!api.current) return;
    setXpSplash(false); setAgentKey(null); setZoneKey(null); setSummaryOpen(false);
    api.current.skipIntro(); api.current.select(null);
    setXp("film");
  };
  const exitExperience = () => {
    api.current?.cinema.stop();
    setXp(null);
    setDockOpen(window.innerWidth >= 1280);
    if (experience) router.replace("/");
  };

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
    <div ref={shell} className={`overflow-hidden bg-canvas text-ink ${xp ? "fixed inset-0 z-[70]" : "relative h-full min-h-[560px]"}`}>
      <div ref={mount} data-testid="office-canvas" data-ready={ready ? "true" : "false"} data-agents={state.agents.length} className="absolute inset-0" />

      {webglError && (
        <div className="absolute inset-0 overflow-y-auto bg-canvas p-6 text-sm">
          <p className="mb-3 text-ink-2">O navegador não conseguiu iniciar o 3D ({webglError}). As salas e os agentes abaixo mostram as mesmas informações.</p>
          <ul className="grid gap-2 sm:grid-cols-2 lg:grid-cols-3">
            {DOCK.map((k) => {
              const dest = ZONE_DESTINATION[k];
              return (
                <li key={k} className="glass rounded-xl p-3">
                  <p className="font-semibold">{dest ? <Link className="hover:underline" href={dest.href}>{ZONE_BY_KEY.get(k)!.name}</Link> : ZONE_BY_KEY.get(k)!.name}</p>
                  <ul className="mt-1 text-ink-3">{state.agents.filter((a) => zoneOf(a) === k).map((a) => <li key={a.key}>{a.name}: {a.capability === "planned" ? "vaga planejada" : AGENT_STATE[a.state as keyof typeof AGENT_STATE]?.label}</li>)}</ul>
                </li>
              );
            })}
          </ul>
        </div>
      )}

      {/* Boas-vindas, situação real da operação e menu de salas */}
      {!film && <div className={`pointer-events-none absolute bottom-16 left-4 top-4 flex w-[248px] flex-col gap-2 transition-opacity duration-700 ${intro ? "opacity-0" : "opacity-100"}`}>
        <div className="glass-strong pointer-events-auto rounded-2xl px-4 py-3.5">
          <p className="eyebrow">Bluemotion · Sede digital</p>
          <h1 className="mt-1.5 font-display text-[19px] font-semibold leading-tight text-white">{greeting}</h1>
          <p className="mt-2 flex flex-wrap items-center gap-x-3 gap-y-1 text-[12px] text-ink-2">
            <span className="inline-flex items-center gap-1.5"><Dot color={STATE_COLOR.working} />{working} trabalhando</span>
            {waiting > 0 && <span className="inline-flex items-center gap-1.5"><Dot color={STATE_COLOR.waiting_approval} />{waiting} aguardando</span>}
            {failing > 0 && <span className="inline-flex items-center gap-1.5"><Dot color={STATE_COLOR.error} />{failing} com falha</span>}
            <span className="inline-flex items-center gap-1.5"><Dot color={state.workerOk ? "#22C55E" : "#EF4444"} />{state.workerOk ? "automações rodando" : "worker parado"}</span>
          </p>
          <p className="mt-1 text-[11px] text-ink-3">{offline ? "Sem conexão com o servidor agora" : `Dados de ${formatDateTime(state.at)}`}</p>
          {!xp && ready && !webglError && (
            <button type="button" onClick={startExperience} className="group mt-3 flex w-full items-center gap-2.5 rounded-xl bg-gradient-to-r from-motion to-[#7C5CFF] px-3 py-2.5 text-left text-white shadow-[0_10px_30px_-12px_rgb(61_102_245/0.9)] transition hover:brightness-110">
              <span className="grid h-7 w-7 place-items-center rounded-full bg-white/20"><Play size={14} className="translate-x-px" /></span>
              <span className="leading-tight"><span className="block text-[13px] font-semibold">Conheça a Bluemotion</span><span className="block text-[11px] text-white/75">Experiência em tela cheia</span></span>
            </button>
          )}
        </div>

        {!intro && (
          <nav aria-label="Salas da sede" className="pointer-events-auto flex min-h-0 flex-col">
            <button type="button" onClick={() => setDockOpen((v) => !v)} className="glass mb-2 inline-flex w-fit items-center gap-2 rounded-xl px-3 py-1.5 text-[12px] font-semibold text-ink-2 hover:text-white" aria-expanded={dockOpen}>
              {dockOpen ? <PanelLeftClose size={14} /> : <PanelLeft size={14} />}Salas e agentes
            </button>
            {dockOpen && (
              <ul className="glass-strong min-h-0 flex-1 space-y-0.5 overflow-y-auto rounded-2xl p-2">
                {DOCK.map((k) => {
                  const z = ZONE_BY_KEY.get(k)!;
                  const people = state.agents.filter((a) => zoneOf(a) === k);
                  const busy = people.filter((a) => a.state === "working").length;
                  return (
                    <li key={k} className={`rounded-xl px-2 py-1.5 transition-colors ${zoneKey === k ? "bg-white/[0.07]" : "hover:bg-white/[0.03]"}`}>
                      <button type="button" onClick={() => chooseZone(k)} className="flex w-full items-center gap-2 text-left text-[13px] font-semibold text-ink hover:text-white">
                        <span aria-hidden className="h-2 w-2 shrink-0 rounded-full" style={{ background: z.accent, boxShadow: `0 0 8px ${z.accent}` }} />
                        <span className="flex-1 truncate">{z.name}</span>
                        {busy > 0 && <span className="rounded-full bg-done/15 px-1.5 text-[10.5px] font-bold text-done">{busy}</span>}
                      </button>
                      {people.length > 0 && (
                        <div className="mt-1.5 flex flex-wrap gap-1 pl-4">
                          {people.map((a) => {
                            const planned = a.capability === "planned";
                            return (
                              <button key={a.key} type="button" data-agent-item={a.key} title={a.name} onClick={() => chooseAgent(a)}
                                className={`grid h-6 min-w-6 place-items-center rounded-full border-2 px-1 text-[9.5px] font-bold transition hover:scale-110 ${agentKey === a.key ? "bg-white text-canvas" : "bg-white/[0.06] text-white"}`}
                                style={{ borderColor: planned ? "rgba(148,163,184,0.45)" : STATE_COLOR[a.state] ?? STATE_COLOR.idle, borderStyle: planned ? "dashed" : "solid" }}>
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
      </div>}

      {/* Ficha do agente, sala ou resumo da sede */}
      {!intro && !film && !agent && !zone && !summaryOpen && (
        <button type="button" onClick={() => setSummaryOpen(true)} className="glass absolute right-4 top-4 rounded-xl px-3 py-1.5 text-[12px] font-semibold text-ink-2 hover:text-white">Resumo da sede</button>
      )}
      {!intro && !film && (agent || zone || summaryOpen) && (
        <aside aria-live="polite" data-testid="office-panel" className="glass-strong bm-enter absolute right-4 top-4 max-h-[calc(100%-6rem)] w-[min(344px,calc(100%-2rem))] overflow-y-auto rounded-2xl p-5 text-sm text-ink">
          <button type="button" aria-label="Fechar" onClick={() => { if (!agent && !zone) setSummaryOpen(false); setAgentKey(null); setZoneKey(null); api.current?.select(null); }} className="float-right -mr-1.5 -mt-1.5 rounded-full p-1 text-ink-3 hover:bg-white/[0.07] hover:text-ink"><X size={16} /></button>
          {agent ? <AgentCard agent={agent} dept={deptName(agent.department)} history={state.history[agent.key] ?? []} onRoom={() => chooseZone(zoneOf(agent))} roomName={ZONE_BY_KEY.get(zoneOf(agent))!.name} />
            : zone ? <ZoneCard zone={zone.key} state={state} agents={state.agents.filter((a) => zoneOf(a) === zone.key)} onAgent={chooseAgent} onWalk={() => api.current?.walkInto(zone.key)} onEnter={() => enter(zone.key)} />
            : <Overview state={state} />}
        </aside>
      )}

      {/* Modos de navegação */}
      {!intro && !film && (
        <div className="glass-strong absolute bottom-4 left-1/2 flex -translate-x-1/2 items-center gap-1 rounded-full p-1">
          <ModeButton active={mode === "overview"} onClick={overview} icon={<MapIcon size={15} />} label="Visão geral" />
          <ModeButton active={mode === "walk"} onClick={() => api.current?.setMode(mode === "walk" ? "overview" : "walk")} icon={<Footprints size={15} />} label="Caminhar" />
          <ModeButton active={zoneKey === "diretoria" && mode === "overview"} onClick={() => chooseZone("diretoria")} icon={<Crown size={15} />} label="Diretoria" />
          <ModeButton active={full} onClick={toggleFull} icon={full ? <Minimize2 size={15} /> : <Maximize2 size={15} />} label={full ? "Sair da tela cheia" : "Tela cheia"} />
          <label className="ml-1 inline-flex items-center gap-1.5 rounded-full py-1.5 pl-3 pr-1 text-[12px] font-semibold text-ink-2 hover:text-white">
            {hora === "noite" ? <Moon size={14} aria-hidden /> : <Sun size={14} aria-hidden />}
            <span className="sr-only">Hora do dia</span>
            <select aria-label="Hora do dia" value={hora} onChange={(e) => setHora(e.target.value as TimePreset)} className="cursor-pointer rounded-full bg-transparent py-0.5 pr-1 text-[12px] font-semibold text-ink outline-none [&>option]:bg-[#0C1329]">
              {(Object.keys(TIME_LABEL) as TimePreset[]).map((k) => <option key={k} value={k}>{TIME_LABEL[k]}</option>)}
            </select>
          </label>
        </div>
      )}
      {!intro && !film && mode === "walk" && (
        nearDoor && ZONE_DESTINATION[nearDoor] ? (
          <button type="button" onClick={() => enter(nearDoor)} className="glass-strong bm-enter absolute bottom-20 left-1/2 inline-flex -translate-x-1/2 items-center gap-2 rounded-full px-4 py-2 text-[13px] font-semibold text-white">
            <kbd className="rounded-md border border-line-strong bg-white/[0.08] px-1.5 text-[11px]">E</kbd>Entrar em {ZONE_DESTINATION[nearDoor]!.label}<ArrowRight size={14} />
          </button>
        ) : (
          <p className="glass pointer-events-none absolute bottom-20 left-1/2 -translate-x-1/2 whitespace-nowrap rounded-full px-4 py-1.5 text-[12px] text-ink-2">
            W A S D ou setas para andar · arraste para olhar · Shift corre · chegue a uma porta e aperte E · Esc volta
          </p>
        )
      )}

      {/* Legenda */}
      {!intro && !film && mode !== "walk" && (
        <div className="glass pointer-events-none absolute bottom-4 right-4 hidden max-w-[344px] flex-wrap gap-x-3 gap-y-1 rounded-xl px-3 py-2 text-[11px] text-ink-2 xl:flex">
          {(["working", "idle", "waiting_approval", "error", "paused"] as const).map((s) => (
            <span key={s} className="inline-flex items-center gap-1.5"><Dot color={STATE_COLOR[s]} />{AGENT_STATE[s].label}</span>
          ))}
          <span className="inline-flex items-center gap-1.5"><span className="inline-block h-2.5 w-2.5 rounded-full border border-dashed border-white/60" />Vaga planejada</span>
        </div>
      )}

      {/* Abertura */}
      {intro && (
        <div className="absolute inset-0 flex flex-col items-center justify-end bg-gradient-to-t from-canvas via-canvas/20 to-transparent pb-16 text-center">
          <p className="animate-[sede-in_1.4s_ease-out_both] font-display text-5xl font-bold tracking-tight text-white sm:text-6xl">bluemotion<span className="text-motion-dark">.</span></p>
          <p className="mt-3 animate-[sede-in_1.4s_ease-out_0.5s_both] text-base text-ink-2">Bem-vindo à sede. Tudo o que você vê aqui está acontecendo de verdade.</p>
          <div className="mt-6 flex items-center gap-4 text-[13px]">
            <button type="button" onClick={() => api.current?.skipIntro()} className="rounded-full bg-white px-4 py-1.5 font-semibold text-canvas hover:bg-white/90">Pular abertura</button>
            <label className="inline-flex items-center gap-2 text-ink-2"><input type="checkbox" checked={introOff} onChange={(e) => toggleIntroOff(e.target.checked)} />Não mostrar de novo</label>
          </div>
        </div>
      )}

      {/* Bluemotion Experience */}
      {xp && api.current && (
        <Experience api={api.current} state={state} shell={shell.current} allowed={allowed} mode={xp} onExplore={(on) => setXp(on ? "explore" : "film")} onExit={exitExperience} />
      )}
      {xpSplash && !xp && (
        <div className="absolute inset-0 z-40 flex flex-col items-center justify-center bg-canvas/70 text-center backdrop-blur-sm">
          <p className="eyebrow text-studio-ink">Bluemotion Experience</p>
          <p className="mt-3 font-display text-5xl font-bold tracking-[-0.04em] text-white">Conheça a Bluemotion</p>
          <p className="mt-3 max-w-md text-ink-2">Um voo pela sede, em tela cheia e com trilha sonora, pelos departamentos e pelas telas reais do sistema.</p>
          <div className="mt-7 flex gap-3">
            <button type="button" onClick={startExperience} disabled={!ready} className="inline-flex items-center gap-2 rounded-full bg-white px-6 py-2.5 text-[14px] font-semibold text-canvas hover:bg-white/90 disabled:opacity-60"><Play size={16} />{ready ? "Começar" : "Preparando a sede…"}</button>
            <button type="button" onClick={() => { setXpSplash(false); router.replace("/"); }} className="glass-strong rounded-full px-5 py-2.5 text-[14px] font-semibold text-white">Agora não</button>
          </div>
        </div>
      )}

      {/* Transição ao entrar numa área */}
      {entering && (
        <div className="absolute inset-0 z-20 grid place-items-center bg-canvas/80 backdrop-blur-md" role="status">
          <div className="bm-enter text-center">
            <p className="eyebrow">Entrando</p>
            <p className="mt-2 font-display text-3xl font-semibold text-white">{entering}</p>
          </div>
        </div>
      )}
    </div>
  );
}

function Dot({ color }: { color: string }) { return <span aria-hidden className="inline-block h-2 w-2 rounded-full" style={{ background: color }} />; }

function ModeButton({ active, onClick, icon, label }: { active: boolean; onClick: () => void; icon: React.ReactNode; label: string }) {
  return (
    <button type="button" onClick={onClick} aria-pressed={active} className={`inline-flex items-center gap-1.5 rounded-full px-3.5 py-1.5 text-[12.5px] font-semibold transition ${active ? "bg-white text-canvas" : "text-ink-2 hover:bg-white/[0.08] hover:text-white"}`}>
      {icon}<span className="hidden sm:inline">{label}</span><span className="sr-only sm:hidden">{label}</span>
    </button>
  );
}

function AgentCard({ agent, dept, history, roomName, onRoom }: { agent: Agent; dept: string; history: HeadquartersState["history"][string]; roomName: string; onRoom: () => void }) {
  const planned = agent.capability === "planned";
  const st = AGENT_STATE[agent.state as keyof typeof AGENT_STATE] ?? AGENT_STATE.idle;
  return (
    <div className="space-y-4">
      <div>
        <p className="text-[12px] text-ink-3">{dept} · <button type="button" className="hover:text-ink hover:underline" onClick={onRoom}>{roomName}</button></p>
        <p className="mt-1 font-display text-[17px] font-semibold text-white">{agent.name}</p>
        <p className="text-ink-2">{agent.title}</p>
        <p className="mt-2.5 flex flex-wrap gap-1.5"><Badge tone={CAPABILITY[agent.capability as keyof typeof CAPABILITY].tone}>{CAPABILITY[agent.capability as keyof typeof CAPABILITY].label}</Badge>{!planned && <Badge tone={st.tone}>{st.label}</Badge>}</p>
      </div>
      {agent.stateReason && <p className="rounded-xl bg-white/[0.04] px-3 py-2 text-[13px] text-ink-2">{agent.stateReason}</p>}
      <div>
        <p className="eyebrow">Tarefa atual</p>
        {agent.currentTask ? <Link className="mt-1 block font-medium hover:underline" href={`/empresa/tarefas/${agent.currentTask.id}`}>#{agent.currentTask.number} {agent.currentTask.title}</Link> : <p className="mt-1 text-ink-2">Nenhuma</p>}
        {agent.lastActiveAt && <p className="mt-0.5 text-[12px] text-ink-3">Última atividade: {formatDateTime(agent.lastActiveAt)}</p>}
      </div>
      <div>
        <p className="eyebrow">Responsabilidades</p>
        <ul className="mt-1 list-disc space-y-0.5 pl-5 text-ink-2">{agent.responsibilities.map((r) => <li key={r}>{r}</li>)}</ul>
      </div>
      {planned ? <p className="text-[13px] text-ink-2">Vaga planejada. Depende de: {agent.dependsOn}</p> : (
        <>
          {agent.metrics && (
            <div>
              <p className="eyebrow">Últimos 30 dias</p>
              <ul className="mt-1.5 grid grid-cols-2 gap-1 text-[13px] text-ink-2">
                <li>Concluídas: <b className="text-ink">{agent.metrics.done}</b></li><li>Falhas: <b className="text-ink">{agent.metrics.failed}</b></li>
                <li>Escaladas: <b className="text-ink">{agent.metrics.escalated}</b></li><li>Em aberto: <b className="text-ink">{agent.metrics.open}</b></li>
                <li>Sucesso: <b className="text-ink">{pct(agent.metrics.successRate)}</b></li><li>Custo IA: <b className="text-ink">{usd(agent.metrics.costUsd)}</b></li>
              </ul>
            </div>
          )}
          <div>
            <p className="eyebrow">Histórico recente</p>
            {history.length ? (
              <ul className="mt-1.5 space-y-1 text-[13px]">
                {history.map((h) => (
                  <li key={h.id}><Link className="hover:underline" href={`/empresa/tarefas/${h.id}`}>#{h.number} {h.title}</Link> <span className="text-ink-3">· {TASK_STATUS[h.status as keyof typeof TASK_STATUS]?.label ?? h.status}</span></li>
                ))}
              </ul>
            ) : <p className="mt-1 text-[13px] text-ink-3">Nenhuma tarefa encerrada ainda.</p>}
          </div>
          <p className="text-[12.5px] text-ink-3">{agent.tools.length} ferramentas do cargo · teto de autonomia {agent.autonomyCeiling}{agent.dependsOn ? ` · limitação: ${agent.dependsOn}` : ""}</p>
        </>
      )}
      <div className="flex flex-wrap gap-2 pt-1">
        <Link className="rounded-full bg-motion px-3.5 py-1.5 text-[12.5px] font-semibold text-white hover:bg-motion-dark" href={`/empresa/agentes/${agent.key}`}>Abrir ficha completa</Link>
        {!planned && <Link className="rounded-full border border-line-strong px-3.5 py-1.5 text-[12.5px] font-semibold text-ink-2 hover:text-white" href={`/empresa/agentes/${agent.key}#atribuir`}>Atribuir tarefa</Link>}
      </div>
    </div>
  );
}

function ZoneCard({ zone, state, agents, onAgent, onWalk, onEnter }: { zone: ZoneKey; state: HeadquartersState; agents: Agent[]; onAgent: (a: Agent) => void; onWalk: () => void; onEnter: () => void }) {
  const z = ZONE_BY_KEY.get(zone)!;
  const p = state.panels[zone];
  const dest = ZONE_DESTINATION[zone];
  return (
    <div className="space-y-4">
      <div>
        <p className="eyebrow" style={{ color: z.accent }}>{z.name}</p>
        <p className="mt-1 font-display text-[17px] font-semibold text-white">{p.title}</p>
      </div>
      {dest && (
        <button type="button" onClick={onEnter} className="flex w-full items-center justify-between rounded-xl px-4 py-2.5 text-left font-semibold text-white transition hover:brightness-110" style={{ background: `linear-gradient(90deg, color-mix(in srgb, ${z.accent} 55%, #1b2550), color-mix(in srgb, ${z.accent} 25%, #0d1430))` }}>
          <span>Entrar em {dest.label}</span><ArrowRight size={16} />
        </button>
      )}
      <ul className="grid grid-cols-2 gap-2">
        {p.kpis.map((k) => (
          <li key={k.label} className="rounded-xl bg-white/[0.04] px-3 py-2.5">
            <p className="text-[11px] text-ink-3">{k.label}</p>
            <p className={`mt-0.5 text-[15px] font-semibold ${k.tone ? TONE_CLASS[k.tone] : "text-white"}`}>{k.value}</p>
            {k.hint && <p className="text-[11px] text-ink-3">{k.hint}</p>}
          </li>
        ))}
      </ul>
      {p.bars && p.bars.length > 0 && (
        <ul className="space-y-1.5 text-[12px]">
          {p.bars.map((b) => { const max = Math.max(1, ...p.bars!.map((x) => x.value)); return (
            <li key={b.label} className="grid grid-cols-[110px_1fr_28px] items-center gap-2"><span className="truncate text-ink-2">{b.label}</span><span className="h-1.5 rounded-full bg-white/[0.06]"><span className="block h-1.5 rounded-full" style={{ width: `${(b.value / max) * 100}%`, background: z.accent }} /></span><b className="text-right text-ink">{b.value}</b></li>
          ); })}
        </ul>
      )}
      {p.feed && p.feed.length > 0 && <ul className="space-y-1 text-[13px]">{p.feed.map((f, i) => <li key={i} className={f.tone ? TONE_CLASS[f.tone] : "text-ink-2"}>• <span className="text-ink-2">{f.text}</span></li>)}</ul>}
      {p.note && <p className="rounded-xl border border-pending/25 bg-pending-soft px-3 py-2 text-[12.5px] text-ink-2">{p.note}</p>}
      {agents.length > 0 && (
        <div>
          <p className="eyebrow">Agentes nesta sala</p>
          <ul className="mt-1.5 space-y-0.5">
            {agents.map((a) => (
              <li key={a.key}><button type="button" onClick={() => onAgent(a)} className="flex w-full items-center gap-2 rounded-lg px-1.5 py-1 text-left text-[13px] hover:bg-white/[0.05]">
                <span aria-hidden className="inline-block h-2 w-2 rounded-full" style={{ background: a.capability === "planned" ? "transparent" : STATE_COLOR[a.state] ?? STATE_COLOR.idle, border: a.capability === "planned" ? "1px dashed #94A3B8" : undefined }} />
                <span className="flex-1 truncate">{a.name}</span>
                <span className="text-[11px] text-ink-3">{a.capability === "planned" ? "vaga planejada" : AGENT_STATE[a.state as keyof typeof AGENT_STATE]?.label}</span>
              </button></li>
            ))}
          </ul>
        </div>
      )}
      <div className="flex flex-wrap gap-2 pt-1">
        {p.links.map((l) => <Link key={l.href} href={l.href} className="rounded-full border border-line-strong px-3 py-1 text-[12.5px] font-semibold text-ink-2 hover:border-ink-3 hover:text-white">{l.label}</Link>)}
        <button type="button" onClick={onWalk} className="rounded-full border border-line-strong px-3 py-1 text-[12.5px] font-semibold text-ink-2 hover:border-ink-3 hover:text-white">Entrar caminhando</button>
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
      <p className="font-display text-[17px] font-semibold text-white">Sede da Bluemotion</p>
      <p className="text-ink-2">Cada pessoa na sede é um agente. A postura, o aro no chão e a tela do computador mostram o estado gravado no sistema agora. Ninguém anda nem digita sem um fato real por trás.</p>
      <ul className="space-y-1 text-[13px] text-ink-2">
        <li>Na fila: <b className="text-ink">{state.queue.queued}</b> · em execução: <b className="text-ink">{state.queue.running}</b></li>
        <li>Aguardando aprovação: <b className="text-ink">{state.queue.waiting_approval}</b></li>
        <li>Autonomia real (30 dias): <b className="text-ink">{pct(state.totals.autonomyRate)}</b></li>
        <li>Mensagens entre agentes (15 min): <b className="text-ink">{state.links.length}</b></li>
      </ul>
      {deps.length > 0 && (
        <div className="rounded-xl border border-pending/25 bg-pending-soft px-3 py-2 text-[12.5px]">
          <p className="font-semibold text-pending">Integrações que faltam</p>
          <ul className="mt-1 list-disc pl-4 text-ink-2">{deps.map((d) => <li key={d}>{d}</li>)}</ul>
        </div>
      )}
      <p className="text-[12px] text-ink-3">Clique numa sala para ver os números e entrar nela. As placas nas portas levam direto a cada área. Linhas no ar: azul delegação, âmbar escalonamento, verde relatório.</p>
    </div>
  );
}
