import * as THREE from "three";
import { ZONE_BY_KEY, routeBetween, type Desk, type Point, type ZoneKey } from "@/lib/hq-layout";
import type { HeadquartersState } from "@/server/hq/state";
import { textSprite } from "./common";

/**
 * Agentes na sede. Regra principal: a figura mostra o estado REAL gravado no banco.
 * - trabalhando: sentado, digitando, monitor com o número e o título da tarefa atual;
 * - ocioso: de pé ao lado da mesa, parado (respiração);
 * - aguardando aprovação / bloqueado: de pé, mão levantada, aro âmbar;
 * - falha: sentado e curvado, aro vermelho piscando, monitor "falha";
 * - pausado: sentado, cores apagadas, monitor desligado;
 * - vaga planejada: só a mesa reservada (sem personagem).
 * Caminhadas só acontecem quando chega uma mensagem real entre agentes (delegação, relatório, escalonamento):
 * quem enviou vai até a mesa de quem recebeu, espera alguns segundos e volta.
 */

type Agent = HeadquartersState["agents"][number];
type Link = HeadquartersState["links"][number];

export const STATE_COLOR: Record<string, string> = {
  working: "#22C55E", waiting_approval: "#F59E0B", blocked: "#F59E0B", error: "#EF4444", paused: "#9CA3AF", idle: "#94A3B8",
};

const SKIN = ["#F1C9A5", "#E0AC84", "#C68B62", "#9A6643", "#704A31"];
const HAIR = ["#2B2118", "#4A3426", "#151515", "#7A5A3A", "#B9B3AA"];
const SPEED = 1.45; // m/s, passo de caminhada

type Trip = { path: Point[]; i: number; wait: number; phase: "go" | "stay" | "back"; target: { zone: ZoneKey; x: number; z: number }; label: string };

class Figure {
  root = new THREE.Group();
  pelvis = new THREE.Group();
  torso: THREE.Mesh; head: THREE.Mesh;
  armL = new THREE.Group(); armR = new THREE.Group();
  thighL = new THREE.Group(); thighR = new THREE.Group(); kneeL = new THREE.Group(); kneeR = new THREE.Group();
  halo: THREE.Mesh; chip: THREE.Mesh; label: THREE.Sprite; labelBase = new THREE.Vector3();
  topMat: THREE.MeshStandardMaterial; baseTop: THREE.Color;
  pickables: THREE.Object3D[] = [];

  constructor(key: string, name: string, accent: string, seed: number) {
    const skin = new THREE.MeshStandardMaterial({ color: SKIN[seed % SKIN.length], roughness: 0.65 });
    const hair = new THREE.MeshStandardMaterial({ color: HAIR[(seed * 3) % HAIR.length], roughness: 0.8 });
    this.baseTop = new THREE.Color(accent).lerp(new THREE.Color("#F8FAFC"), 0.15 + (seed % 3) * 0.12);
    this.topMat = new THREE.MeshStandardMaterial({ color: this.baseTop.clone(), roughness: 0.75 });
    const pants = new THREE.MeshStandardMaterial({ color: seed % 2 ? "#2B303A" : "#3B3F4A", roughness: 0.8 });
    const shoe = new THREE.MeshStandardMaterial({ color: "#16181D", roughness: 0.5 });

    this.root.add(this.pelvis);
    this.pelvis.position.y = 0.92;
    this.torso = new THREE.Mesh(new THREE.CapsuleGeometry(0.19, 0.4, 6, 16), this.topMat);
    this.torso.position.y = 0.34; this.torso.scale.set(1, 1, 0.72); this.pelvis.add(this.torso);
    const neck = new THREE.Mesh(new THREE.CylinderGeometry(0.05, 0.06, 0.1, 10), skin); neck.position.y = 0.64; this.pelvis.add(neck);
    this.head = new THREE.Mesh(new THREE.SphereGeometry(0.115, 24, 18), skin); this.head.position.y = 0.77; this.head.scale.set(0.92, 1.05, 0.98); this.pelvis.add(this.head);
    const hairCap = new THREE.Mesh(new THREE.SphereGeometry(0.122, 24, 12, 0, Math.PI * 2, 0, Math.PI * (seed % 2 ? 0.55 : 0.62)), hair);
    hairCap.rotation.x = -0.25; this.head.add(hairCap);
    for (const [arm, sx] of [[this.armL, -1], [this.armR, 1]] as const) {
      arm.position.set(sx * 0.235, 0.53, 0);
      const a = new THREE.Mesh(new THREE.CapsuleGeometry(0.052, 0.46, 4, 10), this.topMat); a.position.y = -0.27; arm.add(a);
      const hand = new THREE.Mesh(new THREE.SphereGeometry(0.05, 12, 8), skin); hand.position.y = -0.55; arm.add(hand);
      this.pelvis.add(arm);
    }
    for (const [thigh, knee, sx] of [[this.thighL, this.kneeL, -1], [this.thighR, this.kneeR, 1]] as const) {
      thigh.position.set(sx * 0.1, 0, 0);
      const t = new THREE.Mesh(new THREE.CapsuleGeometry(0.075, 0.3, 4, 10), pants); t.position.y = -0.21; thigh.add(t);
      knee.position.y = -0.43; thigh.add(knee);
      const s = new THREE.Mesh(new THREE.CapsuleGeometry(0.062, 0.3, 4, 10), pants); s.position.y = -0.21; knee.add(s);
      const f = new THREE.Mesh(new THREE.BoxGeometry(0.11, 0.07, 0.24), shoe); f.position.set(0, -0.45, 0.05); knee.add(f);
      this.pelvis.add(thigh);
    }
    this.root.traverse((o) => { if ((o as THREE.Mesh).isMesh) { o.castShadow = true; o.userData.agentKey = key; this.pickables.push(o); } });

    this.halo = new THREE.Mesh(new THREE.RingGeometry(0.34, 0.44, 40), new THREE.MeshBasicMaterial({ color: STATE_COLOR.idle, transparent: true, opacity: 0.9, depthWrite: false }));
    this.halo.rotation.x = -Math.PI / 2; this.halo.position.y = 0.03; this.root.add(this.halo);
    this.chip = new THREE.Mesh(new THREE.SphereGeometry(0.07, 16, 10), new THREE.MeshStandardMaterial({ color: STATE_COLOR.idle, emissive: new THREE.Color(STATE_COLOR.idle), emissiveIntensity: 0.9 }));
    this.chip.position.y = 2.02; this.root.add(this.chip);
    this.label = textSprite(name, { height: 0.32, bg: "rgba(14,26,59,0.9)", color: "#FFFFFF" });
    this.label.position.y = 2.32; this.label.visible = false; this.root.add(this.label);
    this.labelBase.copy(this.label.scale);
  }

  /** Poses. t: tempo; k: intensidade 0..1 do ciclo de caminhada. */
  stand() { this.pelvis.position.y = 0.92; this.pelvis.rotation.x = 0; for (const l of [this.thighL, this.thighR, this.kneeL, this.kneeR]) l.rotation.x = 0; this.armL.rotation.set(0, 0, 0.06); this.armR.rotation.set(0, 0, -0.06); this.head.rotation.set(0, 0, 0); }
  sit() { this.pelvis.position.y = 0.52; this.pelvis.rotation.x = 0; this.thighL.rotation.x = this.thighR.rotation.x = -Math.PI / 2; this.kneeL.rotation.x = this.kneeR.rotation.x = Math.PI / 2; this.head.rotation.set(0, 0, 0); this.armL.rotation.set(0, 0, 0.06); this.armR.rotation.set(0, 0, -0.06); }
  walk(t: number) {
    this.stand();
    const s = Math.sin(t * 7.5);
    this.thighL.rotation.x = s * 0.55; this.thighR.rotation.x = -s * 0.55;
    this.kneeL.rotation.x = Math.max(0, -s) * 0.7; this.kneeR.rotation.x = Math.max(0, s) * 0.7;
    this.armL.rotation.x = -s * 0.45; this.armR.rotation.x = s * 0.45;
    this.pelvis.position.y = 0.92 + Math.abs(Math.cos(t * 7.5)) * 0.03;
  }
  setColor(state: string) {
    const c = new THREE.Color(STATE_COLOR[state] ?? STATE_COLOR.idle);
    (this.halo.material as THREE.MeshBasicMaterial).color.copy(c);
    const cm = this.chip.material as THREE.MeshStandardMaterial; cm.color.copy(c); cm.emissive.copy(c);
    this.topMat.color.copy(state === "paused" ? new THREE.Color("#9CA3AF") : this.baseTop);
  }
}

class Screen {
  mesh: THREE.Mesh; readonly w: number; readonly h: number; private canvas = document.createElement("canvas"); private tex: THREE.CanvasTexture; private last = "";
  constructor(w: number, h: number) {
    this.w = w; this.h = h;
    this.canvas.width = 512; this.canvas.height = Math.round(512 * (h / w));
    this.tex = new THREE.CanvasTexture(this.canvas); this.tex.colorSpace = THREE.SRGBColorSpace;
    this.mesh = new THREE.Mesh(new THREE.PlaneGeometry(w, h), new THREE.MeshStandardMaterial({ map: this.tex, emissive: new THREE.Color("#FFFFFF"), emissiveMap: this.tex, emissiveIntensity: 0.9, roughness: 0.3 }));
  }
  show(state: string, task: Agent["currentTask"], reason: string | null) {
    const key = `${state}|${task?.number ?? ""}|${task?.title ?? ""}|${reason ?? ""}`;
    if (key === this.last) return;
    this.last = key;
    const ctx = this.canvas.getContext("2d")!, W = this.canvas.width, H = this.canvas.height;
    const bg = state === "paused" ? "#05070B" : state === "error" ? "#2A0E12" : state === "working" ? "#0B1838" : state === "idle" ? "#0B1220" : "#2A1F08";
    ctx.fillStyle = bg; ctx.fillRect(0, 0, W, H);
    if (state === "paused") { this.tex.needsUpdate = true; return; }
    ctx.fillStyle = STATE_COLOR[state] ?? "#94A3B8"; ctx.fillRect(0, 0, W, 8);
    ctx.font = `700 40px "Sora Variable", Sora, Manrope, sans-serif`; ctx.fillStyle = "#FFFFFF"; ctx.textBaseline = "top";
    const head = state === "working" ? (task ? `Tarefa #${task.number}` : "Trabalhando") : state === "idle" ? "Disponível" : state === "error" ? "Falha na tarefa" : "Aguardando aprovação";
    ctx.fillText(head, 24, 30);
    const body = state === "working" ? (task?.title ?? "") : state === "idle" ? "Sem tarefa agora" : (reason ?? task?.title ?? "");
    ctx.font = `500 30px "Manrope Variable", Manrope, sans-serif`; ctx.fillStyle = "#C7D0EA";
    const words = body.split(" "); let line = "", y = 92;
    for (const w of words) { const t = line ? `${line} ${w}` : w; if (ctx.measureText(t).width > W - 48) { ctx.fillText(line, 24, y); y += 38; line = w; if (y > H - 40) break; } else line = t; }
    if (y <= H - 40) ctx.fillText(line, 24, y);
    this.tex.needsUpdate = true;
  }
}

type Entity = { agent: Agent; desk: Desk; fig: Figure | null; screen: Screen; trips: Trip[]; seed: number; planned: boolean };

export class AgentsLayer {
  group = new THREE.Group();
  arcs = new THREE.Group();
  pickables: THREE.Object3D[] = [];
  private ents = new Map<string, Entity>();
  private pulses: { curve: THREE.QuadraticBezierCurve3; mesh: THREE.Mesh; offset: number }[] = [];
  private seenLinks = new Set<string>();
  private startedAt = Date.now();
  selected: string | null = null;
  hovered: string | null = null;
  showAllLabels = false;
  /** Na altura dos olhos os nomes só aparecem para quem está sob o mouse ou selecionado (de perto, ocupariam a tela). */
  walkMode = false;

  constructor(state: HeadquartersState, desks: Desk[]) {
    this.group.add(this.arcs);
    state.agents.forEach((a, idx) => {
      const desk = desks.find((d) => d.agentKey === a.key);
      if (!desk) return;
      const zone = ZONE_BY_KEY.get(desk.zone)!;
      const planned = a.capability === "planned";
      const exec = a.key === "jarvis";
      const screen = new Screen(exec ? 0.86 : 0.58, exec ? 0.46 : 0.34);
      const fx = Math.sin(desk.rotY), fz = Math.cos(desk.rotY);
      screen.mesh.position.set(desk.x + fx * 0.2, 1.12, desk.z + fz * 0.2);
      screen.mesh.rotation.y = desk.rotY + Math.PI;
      // A tela fica de frente para quem está sentado: gira 180° em relação à direção da pessoa e se afasta 1 cm da moldura.
      screen.mesh.position.x -= fx * 0.02; screen.mesh.position.z -= fz * 0.02;
      screen.mesh.userData.agentKey = a.key;
      this.group.add(screen.mesh);
      let fig: Figure | null = null;
      if (!planned) {
        fig = new Figure(a.key, a.name, zone.accent, idx + 3);
        this.group.add(fig.root);
        this.pickables.push(...fig.pickables);
      }
      this.pickables.push(screen.mesh);
      this.ents.set(a.key, { agent: a, desk, fig, screen, trips: [], seed: idx * 1.37, planned });
    });
    this.update(state, true);
  }

  update(state: HeadquartersState, initial = false) {
    for (const a of state.agents) {
      const e = this.ents.get(a.key);
      if (!e) continue;
      e.agent = a;
      e.screen.show(e.planned ? "paused" : a.state, a.currentTask, a.stateReason);
      e.fig?.setColor(a.state);
    }
    this.setArcs(state.links);
    // Mensagens novas entre agentes viram caminhadas reais (só as que chegaram depois da abertura, ou nos 2 min antes dela).
    for (const l of [...state.links].reverse()) {
      const id = `${l.from}|${l.to}|${l.kind}|${l.at}`;
      if (this.seenLinks.has(id)) continue;
      this.seenLinks.add(id);
      const age = this.startedAt - new Date(l.at).getTime();
      if (initial && age > 120_000) continue;
      this.schedule(l);
    }
  }

  private schedule(l: Link) {
    const from = l.from ? this.ents.get(l.from) : null;
    if (!from?.fig || from.trips.length >= 2) return;
    let target: { zone: ZoneKey; x: number; z: number } | null = null;
    if (l.to === "owner") { const d = ZONE_BY_KEY.get("diretoria")!; target = { zone: "diretoria", x: (d.x0 + d.x1) / 2 + 4, z: d.z0 + 5.5 }; }
    else { const to = l.to ? this.ents.get(l.to) : null; if (to) target = { zone: to.desk.zone, x: to.desk.standX + 0.5, z: to.desk.standZ + 0.6 }; }
    if (!target) return;
    const label = l.kind === "delegation" ? "levando uma tarefa" : l.kind === "report" ? "entregando um relatório" : "escalando uma decisão";
    from.trips.push({ path: [], i: 0, wait: 0, phase: "go", target, label });
  }

  private setArcs(links: Link[]) {
    for (const o of [...this.arcs.children]) { const m = o as THREE.Mesh; m.geometry.dispose(); (m.material as THREE.Material).dispose(); this.arcs.remove(o); }
    this.pulses = [];
    const pos = (k: string | null) => {
      if (!k) return null;
      if (k === "owner") { const d = ZONE_BY_KEY.get("diretoria")!; return new THREE.Vector3((d.x0 + d.x1) / 2, 2.4, (d.z0 + d.z1) / 2); }
      const e = this.ents.get(k); return e ? new THREE.Vector3(e.desk.x, 2.2, e.desk.z) : null;
    };
    const seen = new Set<string>();
    links.forEach((l, i) => {
      const id = `${l.from}|${l.to}|${l.kind}`;
      if (seen.has(id)) return; seen.add(id);
      const a = pos(l.from), b = pos(l.to);
      if (!a || !b || a.distanceTo(b) < 0.5) return;
      const mid = a.clone().lerp(b, 0.5); mid.y += 3 + a.distanceTo(b) * 0.12;
      const curve = new THREE.QuadraticBezierCurve3(a, mid, b);
      const color = l.kind === "delegation" ? "#2F5BFF" : l.kind === "escalation" ? "#F59E0B" : "#22C55E";
      this.arcs.add(new THREE.Mesh(new THREE.TubeGeometry(curve, 40, 0.035, 6), new THREE.MeshBasicMaterial({ color, transparent: true, opacity: 0.4, depthWrite: false })));
      const p = new THREE.Mesh(new THREE.SphereGeometry(0.1, 10, 8), new THREE.MeshBasicMaterial({ color }));
      this.arcs.add(p); this.pulses.push({ curve, mesh: p, offset: i * 0.37 });
    });
  }

  tick(t: number, dt: number, camera: THREE.Camera) {
    for (const e of this.ents.values()) {
      const f = e.fig;
      if (!f) continue;
      const s = e.agent.state;
      const trip = e.trips[0];
      if (trip) { this.walkTrip(e, trip, t, dt); }
      else {
        const seated = s === "working" || s === "error" || s === "paused";
        const spot = seated ? { x: e.desk.seatX, z: e.desk.seatZ } : { x: e.desk.standX, z: e.desk.standZ };
        f.root.position.set(spot.x, 0, spot.z);
        f.root.rotation.y = e.desk.rotY;
        const ph = t + e.seed;
        if (seated) {
          f.sit();
          if (s === "working") {
            f.armL.rotation.x = -1.05 + Math.sin(ph * 11) * 0.06; f.armR.rotation.x = -1.05 + Math.cos(ph * 12) * 0.06;
            f.head.rotation.x = 0.15 + Math.sin(ph * 0.9) * 0.05;
          } else if (s === "error") { f.pelvis.rotation.x = 0.28; f.head.rotation.x = 0.5; f.armL.rotation.x = f.armR.rotation.x = -0.4; }
        } else {
          f.stand();
          f.torso.scale.y = 1 + Math.sin(ph * 1.6) * 0.01;
          if (s === "waiting_approval" || s === "blocked") { f.armR.rotation.x = -2.6; f.armR.rotation.z = -0.2; f.head.rotation.x = -0.1; }
          f.root.rotation.y = e.desk.rotY + Math.PI / 2.4; // de pé, voltado para dentro da sala
        }
      }
      // Pulso do aro: âmbar respira; vermelho pisca; demais fixos.
      const hm = f.halo.material as THREE.MeshBasicMaterial;
      hm.opacity = s === "error" ? (Math.sin(t * 6) > 0 ? 0.95 : 0.25) : s === "waiting_approval" || s === "blocked" ? 0.55 + Math.sin(t * 3) * 0.35 : 0.85;
      f.chip.visible = s !== "idle";
      const focused = e.agent.key === this.selected || e.agent.key === this.hovered;
      const near = this.showAllLabels || camera.position.distanceTo(f.root.position) < 11;
      f.label.visible = this.walkMode ? focused && camera.position.distanceTo(f.root.position) > 2.2 : near || focused;
      f.label.scale.copy(f.labelBase).multiplyScalar(this.walkMode ? 0.55 : 1);
    }
    for (const p of this.pulses) p.mesh.position.copy(p.curve.getPoint((t * 0.22 + p.offset) % 1));
  }

  private walkTrip(e: Entity, trip: Trip, t: number, dt: number) {
    const f = e.fig!;
    if (!trip.path.length) {
      const fromSpot = { zone: e.desk.zone, x: f.root.position.x || e.desk.standX, z: f.root.position.z || e.desk.standZ };
      trip.path = trip.phase === "back" ? routeBetween(trip.target, { zone: e.desk.zone, x: e.desk.standX, z: e.desk.standZ }) : routeBetween(fromSpot, trip.target);
      trip.i = 1;
    }
    if (trip.phase === "stay") {
      f.stand(); trip.wait -= dt;
      if (trip.wait <= 0) { trip.phase = "back"; trip.path = []; }
      return;
    }
    const target = trip.path[trip.i];
    const dx = target.x - f.root.position.x, dz = target.z - f.root.position.z;
    const d = Math.hypot(dx, dz);
    const step = SPEED * dt;
    if (d <= step) {
      f.root.position.set(target.x, 0, target.z);
      trip.i++;
      if (trip.i >= trip.path.length) {
        if (trip.phase === "go") { trip.phase = "stay"; trip.wait = 6; }
        else e.trips.shift();
      }
    } else {
      f.root.position.x += (dx / d) * step; f.root.position.z += (dz / d) * step;
      const want = Math.atan2(dx, dz);
      let diff = want - f.root.rotation.y; diff = Math.atan2(Math.sin(diff), Math.cos(diff));
      f.root.rotation.y += diff * Math.min(1, dt * 10);
    }
    f.walk(t);
  }

  /** Monitor de um agente (para a câmera da experiência atravessar a tela). */
  screenOf(key: string) { const e = this.ents.get(key); return e ? { mesh: e.screen.mesh, w: e.screen.w, h: e.screen.h } : null; }
  /** Para o painel de detalhes e os testes. */
  stateOf(key: string) { return this.ents.get(key)?.agent.state ?? null; }
  activity(key: string) { const e = this.ents.get(key); return e?.trips[0] ? e.trips[0].label : null; }
  positionOf(key: string) { const e = this.ents.get(key); if (!e) return null; return e.fig ? e.fig.root.position.clone().setY(1.0) : new THREE.Vector3(e.desk.x, 1.0, e.desk.z); }
  deskOf(key: string) { return this.ents.get(key)?.desk ?? null; }
  linkCount() { return this.pulses.length; }
  walkingCount() { let n = 0; for (const e of this.ents.values()) if (e.trips.length) n++; return n; }
  dispose() { this.group.traverse((o) => { const m = o as THREE.Mesh; m.geometry?.dispose(); const mat = m.material as THREE.Material | undefined; if (mat) { const map = (mat as THREE.MeshStandardMaterial).map; map?.dispose(); mat.dispose(); } }); }
}
