import * as THREE from "three";
import { OrbitControls } from "three/addons/controls/OrbitControls.js";
import { BUILDING, ROOF_H, ZONES, ZONE_BY_KEY, collide, computeDesks, computeWalls, type ZoneKey } from "@/lib/hq-layout";
import { SIDEWALK_NEAR } from "@/lib/faria-lima";
import type { HeadquartersState } from "@/server/hq/state";
import { createMaterials, disposeTree, textSprite } from "./common";
import { buildArchitecture } from "./architecture";
import { LivePanel } from "./panels";
import { AgentsLayer } from "./agents";
import { CinemaPost, type Quality } from "./cinema-post";
import { configureTextures, lightTextures } from "./textures";
import { buildCity } from "./city";
import { Traffic, paintSignals } from "./traffic";
import { SkyRig, presetDate, type TimePreset } from "./sky";
import { Director, type Frame } from "@/lib/experience/director";
import type { Cue, Dive, Key } from "@/lib/experience/tour";

export type Mode = "overview" | "walk";
export type SedeApi = {
  update(s: HeadquartersState): void;
  focusZone(key: ZoneKey | null): void;
  select(key: string | null): void;
  setMode(m: Mode): void;
  walkInto(key: ZoneKey): void;
  skipIntro(): void;
  /** Hora do dia na sede (o sol e as luzes seguem o relógio de São Paulo em "agora"). */
  setTime(p: TimePreset): void;
  quality(): Quality;
  dispose(): void;
  /** Bluemotion Experience: o voo de câmera cinematográfico pela sede (ver lib/experience). */
  cinema: CinemaApi;
};
export type CinemaState = { t: number; duration: number; playing: boolean; scene: number; dive: Frame["dive"]; exploring: boolean; quality: string };
export type CinemaApi = {
  start(keys: Key[]): void;
  stop(): void;
  play(): void;
  pause(): void;
  /** Vai para o instante t do filme. keepMotion mantém a inclinação nas curvas (gravação quadro a quadro). */
  seek(t: number, keepMotion?: boolean): void;
  state(): CinemaState | null;
  chapters(): { scene: number; t: number }[];
  dives(): { t0: number; t1: number; label: string; scene: number }[];
  /** Marcas de som atravessadas desde a última leitura. */
  drainCues(): Cue[];
  /** Exploração livre: a pessoa assume a câmera; voltar ao filme retoma do ponto onde parou. */
  explore(): void;
  resume(): void;
  /** Cantos de uma tela (painel da sala ou monitor de agente) projetados na tela do navegador, em px. */
  quad(target: Dive["target"]): { x: number; y: number }[] | null;
};
type Callbacks = {
  onSelectAgent(key: string | null): void; onZone(key: ZoneKey | null): void; onReady(): void; onMode(m: Mode): void; onIntroEnd(): void;
  /** Entrar na área de uma sala (porta clicada, duplo clique no piso ou tecla E diante da porta). */
  onEnter(key: ZoneKey): void;
  /** Caminhando: a porta mais próxima (até ~2 m), para mostrar "E para entrar". */
  onNearDoor(key: ZoneKey | null): void;
};

const HOME = { pos: new THREE.Vector3(-6, 71, 78), target: new THREE.Vector3(-6, 0, 0) };

/**
 * Nível de qualidade pela placa de vídeo: renderização por software (sem GPU) fica no leve; celulares e telas de
 * toque, no médio; o resto começa no alto e desce sozinho se ficar lento. `localStorage["bm-sede-qualidade"]` força um nível.
 */
function detectQuality(renderer: THREE.WebGLRenderer): Quality {
  try { const f = localStorage.getItem("bm-sede-qualidade"); if (f === "alta" || f === "media" || f === "leve") return f; } catch { /* sem armazenamento */ }
  const gl = renderer.getContext();
  const ext = gl.getExtension("WEBGL_debug_renderer_info");
  const name = String(ext ? gl.getParameter(ext.UNMASKED_RENDERER_WEBGL) : gl.getParameter(gl.RENDERER)).toLowerCase();
  if (/swiftshader|llvmpipe|software|basic render/.test(name)) return "leve";
  const coarse = typeof matchMedia === "function" && matchMedia("(pointer: coarse)").matches;
  if (coarse || Math.min(window.innerWidth, window.innerHeight) < 600) return "media";
  return "alta";
}
const EYE = 1.65;

export function buildSede(container: HTMLDivElement, initial: HeadquartersState, cb: Callbacks, opts: { intro: boolean; doorLabels: Partial<Record<ZoneKey, string>> }): SedeApi {
  const T0 = performance.now(), timings: Record<string, number> = {};
  const mark = (k: string) => { timings[k] = Math.round(performance.now() - T0); };
  const renderer = new THREE.WebGLRenderer({ antialias: true, powerPreference: "high-performance" });
  const quality = detectQuality(renderer);
  renderer.setPixelRatio(quality === "leve" ? 1 : Math.min(window.devicePixelRatio, quality === "alta" ? 1.75 : 1.25));
  renderer.setSize(container.clientWidth, container.clientHeight);
  renderer.outputColorSpace = THREE.SRGBColorSpace;
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  renderer.toneMappingExposure = 0.7;
  renderer.shadowMap.enabled = quality !== "leve"; // sem placa de vídeo, sombras custam mais do que valem
  renderer.shadowMap.type = THREE.PCFSoftShadowMap;
  configureTextures({ anisotropy: Math.min(8, renderer.capabilities.getMaxAnisotropy()), big: quality === "alta" ? 1024 : 512 });
  lightTextures(quality === "leve");
  renderer.domElement.setAttribute("aria-hidden", "true");
  renderer.domElement.style.touchAction = "none";
  container.appendChild(renderer.domElement);

  const scene = new THREE.Scene();
  scene.fog = new THREE.Fog("#A9B8C8", 180, 900);

  // Sede
  const mats = createMaterials();
  mark("materiais");
  const deskInput = initial.agents.map((a) => ({ key: a.key, department: a.department, area: initial.departments.find((d) => d.slug === a.department)?.area }));
  const desks = computeDesks(deskInput);
  const planned = new Set(initial.agents.filter((a) => a.capability === "planned").map((a) => a.key));
  const arch = buildArchitecture(mats, desks, planned);
  scene.add(arch.group, arch.ceilings);
  mark("arquitetura");
  // Entorno: a Faria Lima, o trânsito e os pedestres
  const city = buildCity(mats, quality);
  scene.add(city.group);
  mark("cidade");
  const traffic = new Traffic(quality);
  scene.add(traffic.group);
  // Céu, sol e luzes conforme a hora de São Paulo
  const rig = new SkyRig(renderer, scene, arch.lights, quality);
  let timePreset: TimePreset = "agora";
  let filmPrevTime: TimePreset | null = null;
  let lastTimeUpdate = -1e9;
  const nightMats = [...city.night, ...arch.night];
  const applyTime = () => {
    const { night } = rig.setTime(presetDate(timePreset));
    const lit = THREE.MathUtils.smoothstep(night, 0.2, 0.85);
    for (const n of nightMats) n.mat.emissiveIntensity = lit * n.max;
    (city.pools.material as THREE.MeshBasicMaterial).opacity = THREE.MathUtils.smoothstep(night, 0.4, 1) * 0.5;
    traffic.setNight(night);
  };
  applyTime();
  mark("ceu");
  // Reflexos do entorno no vidro da fachada (nível alto): uma câmera cúbica na praça, atualizada a cada poucos segundos
  let cubeRT: THREE.WebGLCubeRenderTarget | null = null, cubeCam: THREE.CubeCamera | null = null, lastCube = -1e9;
  if (quality === "alta") {
    cubeRT = new THREE.WebGLCubeRenderTarget(256, { type: THREE.HalfFloatType });
    cubeCam = new THREE.CubeCamera(1, 900, cubeRT);
    cubeCam.position.set(0, 3, BUILDING.z1 + 6);
    scene.add(cubeCam);
    mats.facadeGlass.envMap = cubeRT.texture;
  }
  const walls = computeWalls();
  const plannedTags: THREE.Sprite[] = [];
  arch.group.traverse((o) => { if (o.userData.plannedTag) plannedTags.push(o as THREE.Sprite); });
  const plannedBase = plannedTags.map((t) => t.scale.clone());
  const labelBase = new Map([...arch.labels].map(([k, l]) => [k, l.scale.clone()]));

  // Painéis vivos
  const panels = new Map<ZoneKey, LivePanel>();
  for (const z of ZONES) {
    const lp = new LivePanel(z.key, z.panel.w, z.panel.h, z.accent, z.key === "recepcao");
    lp.mesh.position.set(z.panel.x, z.panel.y, z.panel.z);
    lp.mesh.rotation.y = z.panel.rotY;
    scene.add(lp.mesh); panels.set(z.key, lp);
  }
  let branded = false; // gravação institucional: painéis com a tela da marca, sem números de um momento
  const drawPanels = (s: HeadquartersState) => { if (branded) return; for (const [k, lp] of panels) lp.draw(s.panels[k], s.at); };
  // As fontes da marca podem chegar depois do primeiro desenho: redesenha quando estiverem prontas.
  drawPanels(initial);
  void document.fonts?.ready.then(() => drawPanels(state));

  // Portas: placas clicáveis na entrada de cada sala que leva a uma área do sistema
  const doors: THREE.Sprite[] = [];
  for (const z of ZONES) {
    const label = opts.doorLabels[z.key];
    if (!label) continue;
    const sign = textSprite(`${label}  ›`, { height: 0.34, bg: "rgba(10,16,36,0.88)", color: "#FFFFFF", weight: 600 });
    // Placa no alto da parede, junto ao vão da porta, do lado do corredor (salas frente a frente não se sobrepõem)
    const wallZ = z.door.wall === "s" ? z.z1 : z.z0;
    const toCorr = Math.sign(z.door.z - wallZ) || 1;
    sign.position.set(z.door.x, 3.05, wallZ + toCorr * 0.12);
    sign.userData.doorZone = z.key;
    sign.renderOrder = 5;
    scene.add(sign); doors.push(sign);
  }

  // Agentes
  const agents = new AgentsLayer(initial, desks);
  scene.add(agents.group);
  let state = initial;

  // Câmera e controles
  const camera = new THREE.PerspectiveCamera(40, container.clientWidth / container.clientHeight, 0.12, 3600);
  camera.position.copy(opts.intro ? new THREE.Vector3(0, 2.4, BUILDING.z1 + 46) : HOME.pos);
  const controls = new OrbitControls(camera, renderer.domElement);
  controls.target.copy(opts.intro ? new THREE.Vector3(0, 3, BUILDING.z1) : HOME.target);
  controls.enableDamping = true; controls.dampingFactor = 0.08;
  controls.maxPolarAngle = 1.38; controls.minDistance = 4; controls.maxDistance = 150;
  controls.screenSpacePanning = false;
  controls.update();

  let mode: Mode = "overview";
  let capturing = false; // gerando imagem fixa de uma sala (ver capture)
  // Modo cinema (Bluemotion Experience)
  let cine: { director: Director; t: number; playing: boolean; exploring: boolean; cues: Cue[]; roll: number; yaw: number | null; frame: Frame; fov: number } | null = null;
  const post = new CinemaPost(renderer, scene, camera, container.clientWidth, container.clientHeight, quality);
  let fly: { from: THREE.Vector3; to: THREE.Vector3; tFrom: THREE.Vector3; tTo: THREE.Vector3; start: number; dur: number; done?: () => void } | null = null;
  const flyTo = (to: THREE.Vector3, target: THREE.Vector3, dur = 1100, done?: () => void) => { fly = { from: camera.position.clone(), to, tFrom: controls.target.clone(), tTo: target, start: performance.now(), dur, done }; };

  let introActive = opts.intro;
  // Gravação de vídeo: câmera conduzida de fora, quadro a quadro (posição, alvo, lente, inclinação e foco)
  let shot: { pos: THREE.Vector3; look: THREE.Vector3; fov: number; roll: number; focus: number } | null = null;
  const endIntro = () => { if (!introActive) return; introActive = false; cb.onIntroEnd(); };
  // Abertura: da praça, a câmera se aproxima da entrada e sobe para apresentar a sede inteira.
  // Começa só depois dos primeiros quadros desenhados (em máquinas lentas a primeira compilação demora).
  let introFrames = opts.intro ? 0 : -1;
  const startIntro = () => flyTo(new THREE.Vector3(0, 9, BUILDING.z1 + 22), new THREE.Vector3(0, 2, BUILDING.z1 - 6), 2400, () =>
    flyTo(HOME.pos.clone(), HOME.target.clone(), 2800, endIntro));

  /** Enquadra a sala inteira de cima, sempre olhando do mesmo lado (sul) para quem navega não perder a orientação. */
  const focusZone = (key: ZoneKey | null) => {
    if (mode === "walk") setMode("overview");
    if (!key) { flyTo(HOME.pos.clone(), HOME.target.clone()); return; }
    const z = ZONE_BY_KEY.get(key)!;
    const cx = (z.x0 + z.x1) / 2, cz = (z.z0 + z.z1) / 2;
    const w = z.x1 - z.x0, d = z.z1 - z.z0;
    const fitH = (d * 1.25) / (2 * Math.tan(THREE.MathUtils.degToRad(camera.fov / 2)));
    const fitW = (w * 1.2) / (2 * Math.tan(THREE.MathUtils.degToRad(camera.fov / 2)) * camera.aspect);
    const dist = Math.max(fitH, fitW, 14) * 1.05;
    const pitch = 0.92; // ~53° de inclinação
    flyTo(new THREE.Vector3(cx, Math.sin(pitch) * dist, cz + Math.cos(pitch) * dist), new THREE.Vector3(cx, 0.6, cz));
  };

  // Modo caminhar: câmera na altura dos olhos, arrastar para olhar, W A S D / setas para andar, sem atravessar paredes.
  const keys = new Set<string>();
  let yaw = 0, pitch = 0;
  const setMode = (m: Mode) => {
    if (m === mode) return;
    mode = m;
    if (m === "walk") {
      controls.enabled = false;
      const start = new THREE.Vector3(0, EYE, BUILDING.z1 + 8);
      yaw = Math.PI; pitch = -0.04;
      flyTo(start, start.clone().add(new THREE.Vector3(0, 0, -1)), 900);
    } else {
      controls.enabled = true;
      flyTo(HOME.pos.clone(), HOME.target.clone());
    }
    cb.onMode(m);
  };
  /** Entra caminhando por uma sala: a câmera fica logo depois da porta, olhando para o centro da sala. */
  const walkInto = (key: ZoneKey) => {
    const z = ZONE_BY_KEY.get(key)!;
    if (mode !== "walk") { mode = "walk"; controls.enabled = false; cb.onMode("walk"); }
    // Começa no corredor, um passo antes da porta, para ver a sala inteira ao entrar.
    const ox = z.door.x - z.door.inside.x, oz = z.door.z - z.door.inside.z, ol = Math.hypot(ox, oz) || 1;
    const start = new THREE.Vector3(z.door.x + (ox / ol) * 0.8, EYE, z.door.z + (oz / ol) * 0.8);
    const cx = (z.x0 + z.x1) / 2, cz = (z.z0 + z.z1) / 2;
    yaw = Math.atan2(cx - start.x, cz - start.z); pitch = -0.08;
    flyTo(start, start.clone().add(new THREE.Vector3(Math.sin(yaw), Math.sin(pitch), Math.cos(yaw))), 1300);
  };
  const onKey = (ev: KeyboardEvent) => {
    if (mode !== "walk") return;
    const t = ev.target as HTMLElement | null;
    if (t && (t.tagName === "INPUT" || t.tagName === "TEXTAREA" || t.isContentEditable)) return;
    const k = ev.key.toLowerCase();
    if (k === "e" && ev.type === "keydown" && nearDoor) { ev.preventDefault(); cb.onEnter(nearDoor); return; }
    if (["w", "a", "s", "d", "arrowup", "arrowdown", "arrowleft", "arrowright", "shift"].includes(k)) {
      if (ev.type === "keydown") keys.add(k); else keys.delete(k);
      ev.preventDefault();
    }
  };
  window.addEventListener("keydown", onKey);
  window.addEventListener("keyup", onKey);

  // Cliques e passagem do mouse
  const raycaster = new THREE.Raycaster();
  const pointer = new THREE.Vector2();
  let down: { x: number; y: number; yaw: number; pitch: number } | null = null;
  const hit = (ev: PointerEvent) => {
    const r = renderer.domElement.getBoundingClientRect();
    pointer.set(((ev.clientX - r.left) / r.width) * 2 - 1, -((ev.clientY - r.top) / r.height) * 2 + 1);
    raycaster.setFromCamera(pointer, camera);
    const visibleDoors = doors.filter((d) => d.visible);
    const dh = visibleDoors.length ? raycaster.intersectObjects(visibleDoors, false)[0] : undefined;
    if (dh) return { door: dh.object.userData.doorZone as ZoneKey };
    const a = raycaster.intersectObjects(agents.pickables, false)[0];
    if (a) return { agent: a.object.userData.agentKey as string };
    const p = raycaster.intersectObjects([...panels.values()].map((x) => x.mesh), false)[0];
    if (p) return { panel: p.object.userData.panelZone as ZoneKey };
    const f = raycaster.intersectObjects(arch.floors, false)[0];
    if (f) return { zone: f.object.userData.zone as ZoneKey };
    return {};
  };
  const onDown = (ev: PointerEvent) => { down = { x: ev.clientX, y: ev.clientY, yaw, pitch }; if (introActive) { skipIntro(); } };
  const onMove = (ev: PointerEvent) => {
    if (mode === "walk" && down && ev.buttons) {
      yaw = down.yaw - (ev.clientX - down.x) * 0.004;
      pitch = Math.max(-1.1, Math.min(0.9, down.pitch - (ev.clientY - down.y) * 0.003));
      return;
    }
    const h = hit(ev);
    const hk = h.agent ?? null;
    if (hk !== agents.hovered) agents.hovered = hk;
    renderer.domElement.style.cursor = h.door || h.agent || h.panel || h.zone ? "pointer" : mode === "walk" ? "grab" : "default";
  };
  const onUp = (ev: PointerEvent) => {
    if (!down) return;
    const moved = Math.hypot(ev.clientX - down.x, ev.clientY - down.y);
    down = null;
    if (moved > 6) return;
    const h = hit(ev);
    if (h.door) { cb.onEnter(h.door); return; }
    if (h.agent) { agents.selected = h.agent; cb.onSelectAgent(h.agent); return; }
    if (h.panel) { cb.onZone(h.panel); if (mode === "overview") focusZone(h.panel); return; }
    if (h.zone) { cb.onZone(h.zone); if (mode === "overview") focusZone(h.zone); }
    else { agents.selected = null; cb.onSelectAgent(null); }
  };
  renderer.domElement.addEventListener("pointerdown", onDown);
  renderer.domElement.addEventListener("pointermove", onMove);
  renderer.domElement.addEventListener("pointerup", onUp);
  const onDbl = (ev: MouseEvent) => { const h = hit(ev as PointerEvent); if (h.zone && opts.doorLabels[h.zone]) cb.onEnter(h.zone); };
  renderer.domElement.addEventListener("dblclick", onDbl);
  let nearDoor: ZoneKey | null = null;

  const resize = new ResizeObserver(() => {
    const w = container.clientWidth, h = container.clientHeight;
    if (!w || !h) return;
    renderer.setSize(w, h); camera.aspect = w / h; camera.updateProjectionMatrix();
    post.setSize(w, h);
  });
  resize.observe(container);

  const timer = new THREE.Timer();
  timer.connect(document);
  let frame = 0, ready = false, doorOpen = 0, adapt = 0;
  const look = new THREE.Vector3();
  const loop = () => {
    frame = requestAnimationFrame(loop);
    if (document.hidden || capturing) return; // aba escondida (ou gerando imagem fixa): não desenha
    timer.update();
    const dt = Math.min(0.05, timer.getDelta());
    const t = timer.getElapsed();
    const filming = (!!cine && !cine.exploring) || !!shot;
    if (shot) {
      camera.position.copy(shot.pos);
      camera.up.set(0, 1, 0);
      camera.lookAt(shot.look);
      if (shot.roll) camera.rotateZ(shot.roll);
      if (Math.abs(camera.fov - shot.fov) > 0.01) { camera.fov = shot.fov; camera.updateProjectionMatrix(); }
    } else if (filming && !fly) {
      // Voo do filme: posição, alvo e lente vêm do diretor; a câmera inclina de leve nas curvas, como um drone FPV.
      const c = cine!;
      const prevT = c.t;
      if (c.playing) c.t = Math.min(c.director.duration, c.t + dt);
      if (c.t > prevT) c.cues.push(...c.director.cuesBetween(prevT, c.t));
      if (c.t >= c.director.duration) c.playing = false;
      const f = c.director.frame(c.t, c.frame);
      camera.position.copy(f.pos);
      camera.up.set(0, 1, 0);
      camera.lookAt(f.look);
      const dir = look.copy(f.look).sub(f.pos);
      const yaw = Math.atan2(dir.x, dir.z);
      if (c.yaw !== null && dt > 0) {
        const dy = Math.atan2(Math.sin(yaw - c.yaw), Math.cos(yaw - c.yaw));
        const target = THREE.MathUtils.clamp(-(dy / dt) * 0.055, -0.085, 0.085);
        c.roll += (target - c.roll) * Math.min(1, dt * 2.4);
      }
      c.yaw = yaw;
      camera.rotateZ(c.roll);
      if (Math.abs(camera.fov - f.fov) > 0.01) { camera.fov = f.fov; camera.updateProjectionMatrix(); }
    } else if (fly) {
      const k = Math.min(1, (performance.now() - fly.start) / fly.dur);
      const e = k < 0.5 ? 4 * k * k * k : 1 - Math.pow(-2 * k + 2, 3) / 2;
      camera.position.lerpVectors(fly.from, fly.to, e);
      controls.target.lerpVectors(fly.tFrom, fly.tTo, e);
      camera.lookAt(controls.target); // durante o voo a câmera segue a trajetória livre (a abertura sai do nível da praça)
      if (k >= 1) { const done = fly.done; fly = null; done?.(); }
    } else if (mode === "walk" && !filming) {
      const run = keys.has("shift") ? 2.2 : 1;
      const fwd = (keys.has("w") || keys.has("arrowup") ? 1 : 0) - (keys.has("s") || keys.has("arrowdown") ? 1 : 0);
      const side = (keys.has("d") || keys.has("arrowright") ? 1 : 0) - (keys.has("a") || keys.has("arrowleft") ? 1 : 0);
      if (fwd || side) {
        const sp = 3.2 * run * dt;
        const nx = camera.position.x + (Math.sin(yaw) * fwd - Math.cos(yaw) * side) * sp;
        const nz = camera.position.z + (Math.cos(yaw) * fwd + Math.sin(yaw) * side) * sp;
        const p = collide({ x: nx, z: nz }, 0.35, walls);
        // Dá para sair pela porta principal e andar pela praça e pela calçada da Faria Lima (sem descer para a pista)
        camera.position.set(Math.max(-120, Math.min(120, p.x)), EYE, Math.max(BUILDING.z0 - 12, Math.min(SIDEWALK_NEAR.z1 - 0.6, p.z)));
      }
      look.set(camera.position.x + Math.sin(yaw) * Math.cos(pitch), camera.position.y + Math.sin(pitch), camera.position.z + Math.cos(yaw) * Math.cos(pitch));
      camera.lookAt(look);
    }
    if (mode === "overview" && !fly && !filming) controls.update();
    // Forros só de baixo: acima do telhado a sede aparece em corte (como uma maquete), com o sol entrando nas salas
    arch.ceilings.visible = camera.position.y < ROOF_H + 0.6;
    // Hora do dia: "agora" acompanha o relógio (a cada 30 s); trânsito e semáforos andam sempre
    const nowMs = performance.now();
    if (timePreset === "agora" && nowMs - lastTimeUpdate > 30_000) { lastTimeUpdate = nowMs; applyTime(); }
    traffic.tick(dt);
    paintSignals(city.signals, traffic.signal);
    if (cubeCam && cubeRT && nowMs - lastCube > 4000 && !document.hidden) {
      lastCube = nowMs;
      const vis = arch.ceilings.visible; arch.ceilings.visible = true;
      mats.facadeGlass.visible = false; // o próprio vidro não entra no reflexo (evita realimentação)
      cubeCam.update(renderer, scene);
      mats.facadeGlass.visible = true;
      cubeRT.texture.needsPMREMUpdate = true;
      arch.ceilings.visible = vis;
    }
    // Adaptação do olho: dentro do prédio (sob o forro) a exposição sobe, como a vista se acostuma à luz interna
    const inside = camera.position.y < ROOF_H && camera.position.x > BUILDING.x0 && camera.position.x < BUILDING.x1 && camera.position.z > BUILDING.z0 && camera.position.z < BUILDING.z1 ? 1 : 0;
    adapt += (inside - adapt) * Math.min(1, dt * 1.5);
    renderer.toneMappingExposure = rig.exposure * (1 + adapt * (0.9 - rig.night * 0.5));
    // Paredes de alvenaria (estúdio) em raio X na visão de cima; opacas de perto.
    mats.wallSolid.opacity = camera.position.y > 10 ? 0.3 : 1;
    mats.wallSolid.transparent = camera.position.y > 10;
    mats.pendant.visible = mats.cord.visible = camera.position.y < ROOF_H + 0.6;
    // Nomes das salas: só na visão de cima, crescendo com a distância para continuarem legíveis.
    const labelGrow = THREE.MathUtils.clamp(camera.position.y / 26, 1, 3);
    for (const [k, l] of arch.labels) { l.visible = mode === "overview" && !filming && camera.position.y > 34; l.scale.copy(labelBase.get(k)!).multiplyScalar(labelGrow); }
    // LEDs dos servidores: só piscam quando o worker passou nos últimos minutos (estado real).
    const workerOk = state.lastDispatch?.at ? Date.now() - new Date(state.lastDispatch.at).getTime() < 3 * 60_000 : false;
    arch.rackLeds.forEach((l, i) => { (l.material as THREE.MeshStandardMaterial).emissiveIntensity = workerOk ? 0.8 + Math.sin(t * 5 + i * 1.7) * 0.5 : 0.08; });
    agents.showAllLabels = mode === "overview" && !shot && camera.position.y < 30;
    agents.walkMode = mode === "walk" || filming;
    // Placas das portas: na altura de quem caminha e nas vistas de sala (do alto, os nomes das salas já orientam).
    const showDoors = mode === "walk" || camera.position.y < 34;
    for (const d of doors) d.visible = showDoors && !introActive && !filming;
    if (mode === "walk") {
      let best: ZoneKey | null = null, bd = 2.4;
      for (const d of doors) { const dist = Math.hypot(d.position.x - camera.position.x, d.position.z - camera.position.z); if (dist < bd) { bd = dist; best = d.userData.doorZone; } }
      if (best !== nearDoor) { nearDoor = best; cb.onNearDoor(best); }
    } else if (nearDoor) { nearDoor = null; cb.onNearDoor(null); }
    agents.arcs.visible = mode !== "walk" && !shot; // linhas no ar só na visão de cima; caminhando, as idas e vindas mostram as mensagens
    plannedTags.forEach((tg, i) => tg.scale.copy(plannedBase[i]).multiplyScalar(mode === "walk" || filming ? 0.45 : 1));
    // Portas automáticas da entrada: deslizam conforme a câmera se aproxima (a menos de ~8 m)
    {
      const dz = camera.position.z - BUILDING.z1, dx = camera.position.x;
      const near = camera.position.y < 4.5 ? 1 - THREE.MathUtils.clamp((Math.hypot(dx, dz) - 3) / 5, 0, 1) : 0;
      doorOpen += (near - doorOpen) * Math.min(1, dt * 3);
      for (const leaf of arch.entryDoors) leaf.position.x = leaf.userData.closedX + Math.sign(leaf.userData.closedX) * doorOpen * 2.7;
    }
    agents.tick(t, dt, camera);
    if (post.active) post.render(dt, t, shot ? shot.focus : cine ? (cine.exploring ? camera.position.distanceTo(controls.target) : camera.position.distanceTo(cine.frame.look)) : 10);
    else renderer.render(scene, camera);
    if (!ready) { ready = true; mark("primeiro-quadro"); cb.onReady(); }
    if (introFrames >= 0 && introActive && ++introFrames === 3) startIntro();
  };
  loop();

  const skipIntro = () => { if (!introActive) return; fly = null; camera.position.copy(HOME.pos); controls.target.copy(HOME.target); controls.update(); endIntro(); };

  // Ganchos para os testes de navegador (mesmos do escritório 3D anterior).
  /**
   * Imagem fixa de uma sala (ou da sede vista do alto) para as páginas dos departamentos e o login.
   * Sem agentes, linhas, placas e números: a imagem mostra só a arquitetura, nunca um estado congelado.
   */
  const capture = (target: ZoneKey | "aerea", w: number, h: number) => {
    capturing = true;
    agents.group.visible = false; agents.arcs.visible = false;
    for (const d of doors) d.visible = false;
    for (const [, l] of arch.labels) l.visible = false;
    for (const tg of plannedTags) tg.visible = false;
    for (const [, lp] of panels) lp.blank();
    mats.pendant.visible = mats.cord.visible = target !== "aerea";
    mats.wallSolid.transparent = false; mats.wallSolid.opacity = 1;
    arch.rackLeds.forEach((l) => { (l.material as THREE.MeshStandardMaterial).emissiveIntensity = 0.5; });
    renderer.setPixelRatio(1); renderer.setSize(w, h, false);
    camera.aspect = w / h;
    if (target === "aerea") {
      camera.fov = 34; camera.position.set(-38, 44, 74); camera.lookAt(-2, 0, -2);
    } else {
      // Foto de interior na altura dos olhos: logo depois da porta, num canto, olhando para o painel da sala
      const z = ZONE_BY_KEY.get(target)!;
      const ix = z.door.inside.x - z.door.x, iz = z.door.inside.z - z.door.z, il = Math.hypot(ix, iz) || 1;
      const side = (z.door.x - z.x0) > (z.x1 - z.door.x) ? -1 : 1; // desloca para o lado com mais sala
      const px = THREE.MathUtils.clamp(z.door.inside.x + side * 1.2, z.x0 + 0.8, z.x1 - 0.8);
      const pz = z.door.inside.z + (iz / il) * 0.3;
      camera.fov = 36; camera.position.set(px, 1.62, pz); camera.lookAt(z.panel.x, 1.55, z.panel.z);
    }
    camera.updateProjectionMatrix();
    arch.ceilings.visible = target !== "aerea" && camera.position.y < ROOF_H + 0.6;
    if (post.active) { post.setSize(w, h); post.render(0, 0, 10); } else renderer.render(scene, camera);
    return renderer.domElement.toDataURL("image/jpeg", 0.88);
  };

  (window as unknown as { __bmOffice?: unknown }).__bmOffice = {
    capture,
    screenPositionOf(key: string) {
      const p = agents.positionOf(key); if (!p) return null;
      const v = p.project(camera); const r = renderer.domElement.getBoundingClientRect();
      return { x: r.left + ((v.x + 1) / 2) * r.width, y: r.top + ((1 - v.y) / 2) * r.height };
    },
    stateOf: (key: string) => agents.stateOf(key),
    links: () => agents.linkCount(),
    walking: () => agents.walkingCount(),
    mode: () => mode,
    focus: (k: ZoneKey | null) => focusZone(k),
    panelZones: () => [...panels.keys()],
    /** Gravação: painéis com a tela neutra da marca (como nas imagens das salas). */
    brandPanels: () => { branded = true; for (const [, lp] of panels) lp.blank(); },
    /** Gravação quadro a quadro: fixa a qualidade da fotografia (o relógio da gravação não mede a máquina). */
    setQuality: (q: "alta" | "media" | "leve") => post.lock(q),
    setTime: (p: TimePreset) => { timePreset = p; applyTime(); },
    quality: () => post.quality,
    night: () => rig.night,
    timings: () => ({ ...timings }),
    /** Revisão/gravação: põe a câmera num ponto olhando para outro (modo caminhar, sem limites da órbita). */
    /**
     * Gravação de vídeo: conduz a câmera de fora a cada quadro (null devolve o controle). `snap` acerta na hora a
     * adaptação do olho e o reflexo da fachada, para um corte começar já com a exposição do lugar.
     */
    shot: (s: { x: number; y: number; z: number; tx: number; ty: number; tz: number; fov?: number; roll?: number; focus?: number; snap?: boolean } | null) => {
      if (!s) { shot = null; post.setFilm(false); for (const tg of plannedTags) tg.visible = true; return; }
      fly = null; introActive = false; controls.enabled = false;
      const pos = new THREE.Vector3(s.x, s.y, s.z), lookAt = new THREE.Vector3(s.tx, s.ty, s.tz);
      shot = { pos, look: lookAt, fov: s.fov ?? 50, roll: s.roll ?? 0, focus: s.focus ?? pos.distanceTo(lookAt) };
      post.setFilm(true);
      for (const tg of plannedTags) tg.visible = false;
      if (s.snap) {
        adapt = s.y < ROOF_H && s.x > BUILDING.x0 && s.x < BUILDING.x1 && s.z > BUILDING.z0 && s.z < BUILDING.z1 ? 1 : 0;
        lastCube = -1e9;
      }
    },
    eye: (x: number, y: number, z: number, tx: number, ty: number, tz: number) => {
      fly = null; introActive = false;
      if (mode !== "walk") { mode = "walk"; controls.enabled = false; cb.onMode("walk"); }
      camera.position.set(x, y, z);
      yaw = Math.atan2(tx - x, tz - z); pitch = Math.atan2(ty - y, Math.hypot(tx - x, tz - z));
    },
  };

  const projectCorners = (mesh: THREE.Mesh, w: number, h: number) => {
    mesh.updateWorldMatrix(true, false);
    const r = renderer.domElement.getBoundingClientRect();
    return [[-w / 2, h / 2], [w / 2, h / 2], [w / 2, -h / 2], [-w / 2, -h / 2]].map(([x, y]) => {
      const v = new THREE.Vector3(x, y, 0).applyMatrix4(mesh.matrixWorld).project(camera);
      return { x: ((v.x + 1) / 2) * r.width, y: ((1 - v.y) / 2) * r.height };
    });
  };
  const cinema: CinemaApi = {
    start(keysList) {
      fly = null;
      if (mode === "walk") { mode = "overview"; cb.onMode("overview"); }
      controls.enabled = false;
      const director = new Director(keysList);
      cine = { director, t: 0, playing: true, exploring: false, cues: [], roll: 0, yaw: null, frame: director.frame(0), fov: camera.fov };
      post.setFilm(true);
      // O filme é sempre na luz dourada do fim de tarde; ao sair, volta a hora escolhida
      filmPrevTime = timePreset; timePreset = "fim-de-tarde"; applyTime();
    },
    stop() {
      if (!cine) return;
      camera.fov = cine.fov; camera.up.set(0, 1, 0); camera.updateProjectionMatrix();
      cine = null;
      post.setFilm(false);
      if (filmPrevTime) { timePreset = filmPrevTime; filmPrevTime = null; applyTime(); }
      controls.enabled = true;
      flyTo(HOME.pos.clone(), HOME.target.clone(), 1400);
    },
    play() { if (cine) { if (cine.t >= cine.director.duration) cine.t = 0; cine.playing = true; } },
    pause() { if (cine) cine.playing = false; },
    seek(t, keepMotion) { if (cine) { cine.t = THREE.MathUtils.clamp(t, 0, cine.director.duration); if (!keepMotion) cine.yaw = null; cine.cues = []; } },
    state() {
      if (!cine) return null;
      return { t: cine.t, duration: cine.director.duration, playing: cine.playing, scene: cine.frame.scene, dive: cine.exploring ? null : cine.frame.dive, exploring: cine.exploring, quality: post?.quality ?? "alta" };
    },
    chapters() { return cine ? cine.director.chapters : []; },
    dives() { return cine ? cine.director.diveWindows() : []; },
    drainCues() { if (!cine) return []; const c = cine.cues; cine.cues = []; return c; },
    explore() {
      if (!cine) return;
      cine.exploring = true; cine.playing = false;
      camera.up.set(0, 1, 0);
      controls.target.copy(cine.frame.look); controls.enabled = true;
    },
    resume() {
      if (!cine) return;
      if (mode === "walk") { mode = "overview"; cb.onMode("overview"); }
      const f = cine.director.frame(cine.t);
      controls.enabled = false;
      flyTo(f.pos.clone(), f.look.clone(), 1300, () => { if (cine) { cine.exploring = false; cine.playing = true; cine.yaw = null; } });
    },
    quad(target) {
      if (target.kind === "panel") {
        const lp = panels.get(target.zone); const z = ZONE_BY_KEY.get(target.zone)!;
        return lp ? projectCorners(lp.mesh, z.panel.w, z.panel.h) : null;
      }
      const sm = agents.screenOf(target.agent);
      return sm ? projectCorners(sm.mesh, sm.w, sm.h) : null;
    },
  };

  return {
    cinema,
    update(s) { state = s; drawPanels(s); agents.update(s); },
    focusZone,
    select(key) { agents.selected = key; },
    setMode,
    walkInto,
    skipIntro,
    setTime(p) { timePreset = p; applyTime(); },
    quality: () => post.quality,
    dispose() {
      cancelAnimationFrame(frame);
      timer.dispose();
      resize.disconnect();
      window.removeEventListener("keydown", onKey); window.removeEventListener("keyup", onKey);
      renderer.domElement.removeEventListener("pointerdown", onDown);
      renderer.domElement.removeEventListener("pointermove", onMove);
      renderer.domElement.removeEventListener("pointerup", onUp);
      renderer.domElement.removeEventListener("dblclick", onDbl);
      controls.dispose();
      post.dispose();
      agents.dispose();
      traffic.dispose();
      rig.dispose();
      cubeRT?.dispose();
      disposeTree(scene);
      renderer.dispose();
      renderer.domElement.remove();
      delete (window as unknown as { __bmOffice?: unknown }).__bmOffice;
    },
  };
}
