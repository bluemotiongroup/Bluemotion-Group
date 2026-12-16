"use client";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { ArrowUpRight, Compass, Pause, Play, RotateCcw, SkipBack, SkipForward, Volume2, VolumeX, X } from "lucide-react";
import { computeDesks, zoneForDepartment, type ZoneKey } from "@/lib/hq-layout";
import { SCENES, buildTour, type Dive } from "@/lib/experience/tour";
import type { HeadquartersState } from "@/server/hq/state";
import type { CinemaState, SedeApi } from "../scene";
import { Score } from "./audio";

type Agent = HeadquartersState["agents"][number];
type Pt = { x: number; y: number };

const STATE_LABEL: Record<string, string> = { working: "trabalhando", waiting_approval: "aguardando aprovação", blocked: "bloqueado", error: "última execução falhou", paused: "pausado", idle: "disponível" };
const ease = (x: number) => (x < 0.5 ? 4 * x * x * x : 1 - Math.pow(-2 * x + 2, 3) / 2);
const clamp01 = (x: number) => Math.max(0, Math.min(1, x));
const fmt = (s: number) => `${Math.floor(s / 60)}:${String(Math.floor(s % 60)).padStart(2, "0")}`;

/** Transformação de perspectiva que leva um retângulo w×h exatamente aos quatro cantos de uma tela vista em 3D. */
function rectToQuad(w: number, h: number, q: Pt[]) {
  const [p0, p1, p2, p3] = q;
  const dx1 = p1.x - p2.x, dx2 = p3.x - p2.x, dx3 = p0.x - p1.x + p2.x - p3.x;
  const dy1 = p1.y - p2.y, dy2 = p3.y - p2.y, dy3 = p0.y - p1.y + p2.y - p3.y;
  const den = dx1 * dy2 - dx2 * dy1 || 1e-9;
  const g = (dx3 * dy2 - dx2 * dy3) / den, hh = (dx1 * dy3 - dx3 * dy1) / den;
  const a = p1.x - p0.x + g * p1.x, b = p3.x - p0.x + hh * p3.x, c = p0.x;
  const d = p1.y - p0.y + g * p1.y, e = p3.y - p0.y + hh * p3.y, f = p0.y;
  return `matrix3d(${a / w},${d / w},0,${g / w},${b / h},${e / h},0,${hh / h},0,0,1,0,${c},${f},0,1)`;
}

/**
 * BLUEMOTION EXPERIENCE — o filme da sede, dentro do sistema.
 * A câmera voa pela sede real (mesma cena, mesmos agentes no estado real), as legendas mostram números reais
 * e, em cada departamento, a câmera atravessa uma tela e revela a tela real do sistema, com os dados de quem assiste.
 */
export function Experience({ api, state, shell, allowed, mode, onExplore, onExit }: {
  api: SedeApi; state: HeadquartersState; shell: HTMLDivElement | null; allowed: string[];
  mode: "film" | "explore"; onExplore: (on: boolean) => void; onExit: () => void;
}) {
  const router = useRouter();
  const score = useRef<Score | null>(null);
  const [cs, setCs] = useState<CinemaState | null>(null);
  const [chapter, setChapter] = useState(0);
  const [muted, setMuted] = useState(false);
  const [ui, setUi] = useState(true);
  const [ended, setEnded] = useState(false);
  const [diveInfo, setDiveInfo] = useState<{ label: string; route: string } | null>(null);
  const progressRef = useRef<HTMLDivElement>(null);
  const timeRef = useRef<HTMLSpanElement>(null);
  const screenRef = useRef<HTMLDivElement>(null);
  const frameRef = useRef<HTMLIFrameElement>(null);
  const loadedRef = useRef<string | null>(null);
  const idle = useRef<ReturnType<typeof setTimeout> | null>(null);

  // O roteiro é montado uma vez, da planta (as mesas não mudam durante o filme; os estados dos agentes, sim, e ficam na cena).
  const [tour] = useState(() => buildTour(computeDesks(state.agents.map((a) => ({ key: a.key, department: a.department, area: state.departments.find((d) => d.slug === a.department)?.area })))));
  const shellRef = useRef(shell);
  const areaOf = useMemo(() => new Map(state.departments.map((d) => [d.slug, d.area])), [state.departments]);
  const routeFor = useCallback((d: Dive) => d.routes.find((r) => r.startsWith("/departamentos/") || allowed.includes(r)) ?? d.routes[d.routes.length - 1], [allowed]);
  const durationRef = useRef(1);

  // Começa o filme (o clique que abriu a experiência libera o áudio e a tela cheia)
  useEffect(() => {
    api.cinema.start(tour);
    durationRef.current = api.cinema.state()?.duration ?? 1;
    const s = new Score(); score.current = s;
    void s.start().then(() => s.setIntensity(SCENES[0].intensity));
    const el = shellRef.current;
    if (el && !document.fullscreenElement) void el.requestFullscreen?.().catch(() => undefined);
    (window as unknown as { __bmExperience?: unknown }).__bmExperience = {
      state: () => api.cinema.state(), audio: () => ({ running: s.running, muted: s.isMuted, level: s.level() }), tourLength: tour.length,
      seekChapter: (i: number) => { const c = api.cinema.chapters()[i]; if (c) api.cinema.seek(c.t); },
      seekTime: (t: number, keepMotion?: boolean) => api.cinema.seek(t, keepMotion),
      pause: () => api.cinema.pause(), play: () => api.cinema.play(), dives: () => api.cinema.dives(), chapters: () => api.cinema.chapters(),
    };
    return () => {
      void s.stop(); score.current = null;
      delete (window as unknown as { __bmExperience?: unknown }).__bmExperience;
    };
  }, [api, tour]);

  // Laço de quadros da interface: barra de tempo, capítulos, marcas de som e o mergulho na tela real
  useEffect(() => {
    let raf = 0, lastScene = -1, lastDive: number | null = null, lastPlaying: boolean | null = null, endFired = false;
    const loop = () => {
      raf = requestAnimationFrame(loop);
      const st = api.cinema.state();
      if (!st) return;
      const s = score.current;
      if (progressRef.current) progressRef.current.style.width = `${(st.t / st.duration) * 100}%`;
      if (timeRef.current) timeRef.current.textContent = `${fmt(st.t)} / ${fmt(st.duration)}`;
      for (const cue of api.cinema.drainCues()) s?.sfx(cue);
      if (st.scene !== lastScene) { lastScene = st.scene; setChapter(st.scene); s?.setIntensity(SCENES[st.scene]?.intensity ?? 0.5); }
      if (st.playing !== lastPlaying) { lastPlaying = st.playing; setCs(st); }
      if (st.t >= st.duration - 0.05 && !endFired) { endFired = true; setEnded(true); s?.finale(); setUi(true); }
      if (st.t < st.duration - 0.5) endFired = false;
      // Mergulho: a moldura com a tela real nasce exatamente sobre a tela 3D e se abre até ocupar o quadro
      const scr = screenRef.current, fr = frameRef.current;
      const dive = st.dive;
      if (!scr || !fr) return;
      if (!dive) {
        if (lastDive !== null) { lastDive = null; setDiveInfo(null); s?.sfx("dive-out"); }
        scr.style.opacity = "0"; scr.style.pointerEvents = "none";
        // Pré-carrega a tela real da cena atual enquanto a câmera ainda voa até ela
        const next = tour.find((k) => k.dive && k.scene === st.scene);
        if (next?.dive) { const r = routeFor(next.dive); if (loadedRef.current !== r) { loadedRef.current = r; fr.src = r; } }
        return;
      }
      const route = routeFor(dive.dive);
      if (loadedRef.current !== route) { loadedRef.current = route; fr.src = route; }
      if (lastDive !== dive.key) { lastDive = dive.key; setDiveInfo({ label: dive.dive.label, route }); s?.sfx("dive-in"); }
      const quad = api.cinema.quad(dive.dive.target);
      const W = scr.parentElement!.clientWidth, H = scr.parentElement!.clientHeight;
      scr.style.width = `${W}px`; scr.style.height = `${H}px`;
      const p = dive.progress;
      const open = p < 0.5 ? ease(clamp01((p - 0.05) / 0.11)) : ease(clamp01((0.95 - p) / 0.1));
      const full: Pt[] = [{ x: 0, y: 0 }, { x: W, y: 0 }, { x: W, y: H }, { x: 0, y: H }];
      const corners = quad ? quad.map((q, i) => ({ x: q.x + (full[i].x - q.x) * open, y: q.y + (full[i].y - q.y) * open })) : full;
      scr.style.transform = rectToQuad(W, H, corners);
      scr.style.opacity = String(p < 0.5 ? clamp01(p / 0.05) : clamp01((1 - p) / 0.05));
      scr.style.pointerEvents = "none";
      // Dentro da tela, a câmera "lê" a página real descendo devagar
      try {
        const doc = fr.contentDocument;
        if (doc?.scrollingElement && open >= 0.999) {
          const max = Math.min(1200, doc.scrollingElement.scrollHeight - fr.clientHeight);
          const k = clamp01((p - 0.2) / 0.6);
          doc.scrollingElement.scrollTop = max > 0 ? max * ease(k) : 0;
        } else if (doc?.scrollingElement && p < 0.2) doc.scrollingElement.scrollTop = 0;
      } catch { /* moldura ainda carregando */ }
    };
    loop();
    return () => cancelAnimationFrame(raf);
  }, [api, tour, routeFor]);

  // Controles somem quando o filme está rodando e o mouse para
  const overControls = useRef(false);
  const poke = useCallback(() => {
    setUi(true);
    if (idle.current) clearTimeout(idle.current);
    idle.current = setTimeout(() => { if (api.cinema.state()?.playing && !overControls.current) setUi(false); }, 2800);
  }, [api]);
  useEffect(() => { poke(); }, [poke]);

  const play = () => { api.cinema.play(); void score.current?.resume(); if (ended) { score.current?.reset(); setEnded(false); } setCs(api.cinema.state()); poke(); };
  const pause = () => { api.cinema.pause(); void score.current?.pause(); setCs(api.cinema.state()); setUi(true); };
  const toChapter = (i: number) => { const c = api.cinema.chapters()[Math.max(0, Math.min(SCENES.length - 1, i))]; if (c) { api.cinema.seek(c.t); setEnded(false); score.current?.reset(); poke(); } };
  const restart = () => { api.cinema.seek(0); score.current?.reset(); setEnded(false); if (!api.cinema.state()?.playing) play(); poke(); };
  const toggleMute = () => { const m = !muted; setMuted(m); score.current?.setMuted(m); };
  const explore = () => { api.cinema.explore(); void score.current?.pause(); const z = SCENES[chapter]?.zone; api.focusZone(z ?? null); onExplore(true); };
  const backToFilm = () => { api.cinema.resume(); void score.current?.resume(); onExplore(false); poke(); };
  const exit = () => { if (document.fullscreenElement) void document.exitFullscreen().catch(() => undefined); onExit(); };
  const openReal = (route: string) => { exit(); router.push(route); };

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (mode !== "film") return;
      const st = api.cinema.state();
      if (e.key === " ") { e.preventDefault(); if (st?.playing) pause(); else play(); }
      else if (e.key === "ArrowRight") { e.preventDefault(); toChapter(chapter + 1); }
      else if (e.key === "ArrowLeft") { e.preventDefault(); toChapter(chapter - 1); }
      else if (e.key.toLowerCase() === "m") toggleMute();
      else if (e.key === "Escape" && !document.fullscreenElement) exit();
      poke();
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  });

  const sceneInfo = SCENES[chapter];
  const caption = useMemo(() => {
    if (!sceneInfo?.zone) return null;
    const z = sceneInfo.zone as ZoneKey;
    const panel = state.panels[z];
    const crew = state.agents.filter((a) => zoneForDepartment(a.department, areaOf.get(a.department)) === z && a.capability !== "planned");
    const rank = (a: Agent) => (a.state === "working" ? 0 : a.state === "waiting_approval" || a.state === "blocked" ? 1 : a.state === "error" ? 2 : 3);
    const hero = [...crew].sort((a, b) => rank(a) - rank(b))[0];
    const lines = panel.kpis.filter((k) => k.value !== "—").slice(0, 3).map((k) => `${k.label}: ${k.value}`);
    let agentLine = hero ? `${hero.name} · ${STATE_LABEL[hero.state] ?? hero.state}${hero.currentTask ? ` · #${hero.currentTask.number} ${hero.currentTask.title}` : ""}` : null;
    if (z === "tecnologia") {
      const working = state.agents.filter((a) => a.state === "working").length;
      agentLine = `${working} ${working === 1 ? "agente trabalhando" : "agentes trabalhando"} agora · ${state.links.length ? `${state.links.length} mensagens entre agentes nos últimos 15 minutos` : "nenhuma mensagem entre agentes nos últimos 15 minutos"}`;
    }
    return { lines, agentLine, note: panel.note };
  }, [sceneInfo, state, areaOf]);

  const chapters = api.cinema.chapters();
  const duration = durationRef.current;
  const playing = cs?.playing ?? true;
  const filmUi = mode === "film";

  return (
    <div className={`absolute inset-0 z-30 ${mode === "explore" ? "pointer-events-none" : ""}`} onMouseMove={poke} onClick={poke} data-testid="experience" data-chapter={chapter} data-mode={mode}>
      {/* Faixas de cinema */}
      <div aria-hidden className={`pointer-events-none absolute inset-x-0 top-0 bg-black transition-[height] duration-1000 ${filmUi ? "h-[7vh]" : "h-0"}`} />
      <div aria-hidden className={`pointer-events-none absolute inset-x-0 bottom-0 bg-black transition-[height] duration-1000 ${filmUi ? "h-[7vh]" : "h-0"}`} />

      {/* Tela real do sistema, atravessada pela câmera */}
      <div className="pointer-events-none absolute inset-0 overflow-hidden">
        <div ref={screenRef} className="absolute left-0 top-0 origin-top-left overflow-hidden bg-canvas opacity-0 shadow-[0_0_80px_rgb(61_102_245/0.45)]" style={{ willChange: "transform, opacity" }}>
          <iframe ref={frameRef} title="Tela real do sistema" className="h-full w-full border-0" tabIndex={-1} />
        </div>
      </div>

      {filmUi && (
        <>
          {/* Abertura e título de cada cena */}
          {chapter === 0 && !ended && (
            <div className="pointer-events-none absolute inset-0 flex animate-[bm-title-out_12s_linear_both] flex-col items-center justify-center pb-[18vh] text-center">
              <p className="animate-[sede-in_2.4s_ease-out_0.8s_both] eyebrow text-studio-ink">Bluemotion apresenta</p>
              <p className="mt-4 animate-[sede-in_2.6s_ease-out_1.6s_both] font-display text-6xl font-bold tracking-[-0.04em] text-white sm:text-7xl">bluemotion<span className="text-motion-dark">.</span></p>
              <p className="mt-4 animate-[sede-in_2.4s_ease-out_2.6s_both] text-lg text-ink-2">Marketing · Audiovisual · Eventos · Tecnologia</p>
            </div>
          )}
          {sceneInfo && chapter > 0 && chapter < SCENES.length - 1 && !diveInfo && (
            <div aria-hidden className="pointer-events-none absolute bottom-[7vh] left-0 h-[45vh] w-[60vw] bg-[radial-gradient(ellipse_at_bottom_left,rgb(3_6_16/0.72),transparent_65%)]" />
          )}
          {sceneInfo && chapter > 0 && chapter < SCENES.length - 1 && !diveInfo && (
            <div key={chapter} className="pointer-events-none absolute bottom-[calc(7vh+5.5rem)] left-10 max-w-xl animate-[sede-in_1.2s_ease-out_both]">
              <p className="eyebrow text-studio-ink">{String(chapter).padStart(2, "0")} · {sceneInfo.tagline}</p>
              <p className="mt-2 font-display text-[40px] font-semibold leading-none tracking-[-0.03em] text-white drop-shadow-[0_2px_20px_rgb(0_0_0/0.6)]">{sceneInfo.title}</p>
              {caption && (
                <div className="mt-3 space-y-1 text-[14px] text-white/85 drop-shadow-[0_1px_8px_rgb(0_0_0/0.8)]">
                  {caption.lines.map((l) => <p key={l}>{l}</p>)}
                  {caption.agentLine && <p className="text-white/70">{caption.agentLine}</p>}
                </div>
              )}
            </div>
          )}
          {diveInfo && (
            <div className="absolute right-8 top-[calc(7vh+1.5rem)] flex items-center gap-2 animate-[sede-in_0.8s_ease-out_both]">
              <span className="glass-strong rounded-full px-3 py-1.5 text-[12px] font-semibold text-white"><span className="bm-live mr-1.5 inline-block h-1.5 w-1.5 rounded-full bg-done align-middle" />Tela real · {diveInfo.label}</span>
              <button type="button" onClick={() => openReal(diveInfo.route)} className="glass-strong inline-flex items-center gap-1 rounded-full px-3 py-1.5 text-[12px] font-semibold text-white hover:bg-white/10">Abrir esta tela<ArrowUpRight size={13} /></button>
            </div>
          )}
          {ended && (
            <div className="absolute inset-0 flex flex-col items-center justify-center bg-[radial-gradient(ellipse_at_center,rgb(3_6_16/0.82)_0%,rgb(3_6_16/0.6)_45%,rgb(3_6_16/0.25)_80%)] text-center animate-[sede-in_1.6s_ease-out_both]">
              <p className="font-display text-6xl font-bold tracking-[-0.04em] text-white sm:text-7xl">bluemotion<span className="text-motion-dark">.</span></p>
              <p className="mt-4 text-lg text-ink-2">Uma agência inteira, funcionando.</p>
              <p className="mt-2 text-[14px] text-ink-2">{state.agents.filter((a) => a.capability !== "planned").length} agentes de IA com ferramentas · {state.agents.filter((a) => a.state === "working").length} trabalhando agora · 11 departamentos</p>
              <div className="mt-8 flex flex-wrap justify-center gap-3">
                <button type="button" onClick={restart} className="rounded-full bg-white px-5 py-2 text-[14px] font-semibold text-canvas hover:bg-white/90">Assistir de novo</button>
                <button type="button" onClick={explore} className="glass-strong rounded-full px-5 py-2 text-[14px] font-semibold text-white">Explorar livremente</button>
                <button type="button" onClick={exit} className="glass-strong rounded-full px-5 py-2 text-[14px] font-semibold text-white">Voltar ao sistema</button>
              </div>
            </div>
          )}

          {/* Controles discretos */}
          <div className={`absolute inset-x-0 bottom-[7vh] transition-opacity duration-500 ${ui ? "opacity-100" : "pointer-events-none opacity-0"}`}
            onMouseEnter={() => { overControls.current = true; poke(); }} onMouseLeave={() => { overControls.current = false; poke(); }}
            onFocus={() => { overControls.current = true; poke(); }} onBlur={() => { overControls.current = false; poke(); }}>
            <div className="mx-auto mb-4 w-[min(980px,calc(100%-2rem))]">
              <div className="mb-2 flex items-center justify-between text-[12px] text-white/70">
                <span className="font-display font-semibold uppercase tracking-[0.18em]">Bluemotion Experience · {String(chapter).padStart(2, "0")} {sceneInfo?.title}</span>
                <span ref={timeRef} className="tabular" />
              </div>
              <div className="relative h-1.5 w-full rounded-full bg-white/15">
                <div ref={progressRef} className="absolute inset-y-0 left-0 rounded-full bg-white" />
                {chapters.map((c, i) => (
                  <button key={i} type="button" onClick={() => toChapter(i)} title={SCENES[c.scene]?.title} aria-label={`Ir para ${SCENES[c.scene]?.title}`}
                    className="absolute -top-1.5 h-4 w-3 -translate-x-1/2" style={{ left: `${(c.t / duration) * 100}%` }}>
                    <span className={`mx-auto block h-2.5 w-[3px] rounded-full ${i === chapter ? "bg-motion-dark" : "bg-white/60"}`} />
                  </button>
                ))}
              </div>
              <div className="mt-3 flex items-center gap-1">
                <Ctl label="Capítulo anterior" onClick={() => toChapter(chapter - 1)}><SkipBack size={17} /></Ctl>
                {playing && !ended ? <Ctl label="Pausar" onClick={pause} big><Pause size={19} /></Ctl> : <Ctl label={ended ? "Assistir de novo" : "Continuar"} onClick={ended ? restart : play} big><Play size={19} /></Ctl>}
                <Ctl label="Próximo capítulo" onClick={() => toChapter(chapter + 1)}><SkipForward size={17} /></Ctl>
                <Ctl label="Reiniciar" onClick={restart}><RotateCcw size={16} /></Ctl>
                <Ctl label={muted ? "Ativar áudio" : "Desativar áudio"} onClick={toggleMute}>{muted ? <VolumeX size={17} /> : <Volume2 size={17} />}</Ctl>
                <div className="ml-auto flex items-center gap-2">
                  <button type="button" onClick={explore} className="glass-strong inline-flex items-center gap-1.5 rounded-full px-3.5 py-1.5 text-[12.5px] font-semibold text-white hover:bg-white/10"><Compass size={15} />Explorar livremente</button>
                  <button type="button" onClick={exit} className="glass-strong inline-flex items-center gap-1.5 rounded-full px-3.5 py-1.5 text-[12.5px] font-semibold text-white hover:bg-white/10" aria-label="Sair da apresentação"><X size={15} />Sair</button>
                </div>
              </div>
            </div>
          </div>
        </>
      )}

      {mode === "explore" && (
        <div className="glass-strong pointer-events-auto absolute left-1/2 top-4 flex -translate-x-1/2 items-center gap-2 rounded-full px-2 py-1.5 text-[12.5px] text-white">
          <span className="px-2 font-semibold"><Compass size={14} className="mr-1.5 inline" />Exploração livre</span>
          <button type="button" onClick={backToFilm} className="rounded-full bg-white px-3 py-1 font-semibold text-canvas hover:bg-white/90">Voltar ao filme</button>
          <button type="button" onClick={exit} className="rounded-full px-3 py-1 font-semibold text-ink-2 hover:text-white" aria-label="Sair da apresentação">Sair</button>
        </div>
      )}
    </div>
  );
}

function Ctl({ label, onClick, children, big }: { label: string; onClick: () => void; children: React.ReactNode; big?: boolean }) {
  return (
    <button type="button" onClick={onClick} aria-label={label} title={label}
      className={`grid place-items-center rounded-full text-white transition hover:bg-white/15 ${big ? "h-11 w-11 bg-white/10" : "h-9 w-9"}`}>
      {children}
    </button>
  );
}
