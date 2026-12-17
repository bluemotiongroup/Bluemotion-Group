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
  armL = new THREE.Group(); armR = new THREE.Group(); foreL = new THREE.Group(); foreR = new THREE.Group();
  thighL = new THREE.Group(); thighR = new THREE.Group(); kneeL = new THREE.Group(); kneeR = new THREE.Group();
  halo: THREE.Mesh; chip: THREE.Mesh; label: THREE.Sprite; labelBase = new THREE.Vector3();
  topMat: THREE.MeshStandardMaterial; baseTop: THREE.Color;
  pickables: THREE.Object3D[] = [];

  /**
   * Figura humana estilizada com proporções reais (1,74 m): tronco afunilado com ombros, pescoço, cabeça
   * menor, braços com cotovelo (para digitar de verdade), pernas com joelho e sapatos. Roupas em tons sóbrios,
   * com um toque da cor do departamento; cabelos curtos, médios ou presos conforme a semente.
   */
  constructor(key: string, name: string, accent: string, seed: number) {
    const skin = new THREE.MeshStandardMaterial({ color: SKIN[seed % SKIN.length], roughness: 0.6 });
    const hair = new THREE.MeshStandardMaterial({ color: HAIR[(seed * 3) % HAIR.length], roughness: 0.75 });
    const neutral = ["#F4F4F2", "#DCE3EC", "#2B3445", "#5B6270", "#1F2329", "#C9BBA4", "#E9E4DA"][(seed * 5) % 7];
    this.baseTop = new THREE.Color(neutral).lerp(new THREE.Color(accent), 0.16);
    this.topMat = new THREE.MeshStandardMaterial({ color: this.baseTop.clone(), roughness: 0.82 });
    const pants = new THREE.MeshStandardMaterial({ color: ["#22262E", "#3A3F4A", "#2F3B52", "#6B6558"][seed % 4], roughness: 0.85 });
    const shoe = new THREE.MeshStandardMaterial({ color: seed % 3 ? "#16181D" : "#5A3E2B", roughness: 0.45 });

    this.root.add(this.pelvis);
    this.pelvis.position.y = 0.95;
    const hips = new THREE.Mesh(new THREE.CylinderGeometry(0.155, 0.165, 0.2, 18), pants); hips.position.y = 0.0; hips.scale.z = 0.68; this.pelvis.add(hips);
    this.torso = new THREE.Mesh(new THREE.CylinderGeometry(0.2, 0.15, 0.52, 20), this.topMat);
    this.torso.position.y = 0.34; this.torso.scale.set(1, 1, 0.62); this.pelvis.add(this.torso);
    for (const sx of [-1, 1]) { const sh = new THREE.Mesh(new THREE.SphereGeometry(0.075, 14, 10), this.topMat); sh.position.set(sx * 0.19, 0.57, 0); sh.scale.set(1, 0.85, 0.9); this.pelvis.add(sh); }
    const neck = new THREE.Mesh(new THREE.CylinderGeometry(0.045, 0.052, 0.1, 12), skin); neck.position.y = 0.66; this.pelvis.add(neck);
    this.head = new THREE.Mesh(new THREE.SphereGeometry(0.102, 28, 20), skin); this.head.position.y = 0.79; this.head.scale.set(0.9, 1.12, 1.0); this.pelvis.add(this.head);
    const style = seed % 3;
    const hairCap = new THREE.Mesh(new THREE.SphereGeometry(0.108, 24, 14, 0, Math.PI * 2, 0, Math.PI * (style === 1 ? 0.62 : 0.5)), hair);
    hairCap.rotation.x = -0.3; this.head.add(hairCap);
    if (style === 1) { const back = new THREE.Mesh(new THREE.CapsuleGeometry(0.075, 0.12, 4, 10), hair); back.position.set(0, -0.06, -0.06); this.head.add(back); }
    if (style === 2) { const bun = new THREE.Mesh(new THREE.SphereGeometry(0.045, 12, 10), hair); bun.position.set(0, 0.04, -0.105); this.head.add(bun); }
    for (const [arm, fore, sx] of [[this.armL, this.foreL, -1], [this.armR, this.foreR, 1]] as const) {
      arm.position.set(sx * 0.215, 0.55, 0);
      const up = new THREE.Mesh(new THREE.CapsuleGeometry(0.045, 0.24, 4, 10), this.topMat); up.position.y = -0.15; arm.add(up);
      fore.position.y = -0.3; arm.add(fore);
      const lo = new THREE.Mesh(new THREE.CapsuleGeometry(0.038, 0.22, 4, 10), this.topMat); lo.position.y = -0.13; fore.add(lo);
      const hand = new THREE.Mesh(new THREE.SphereGeometry(0.042, 12, 8), skin); hand.position.y = -0.28; hand.scale.set(0.8, 1.1, 0.55); fore.add(hand);
      this.pelvis.add(arm);
    }
    for (const [thigh, knee, sx] of [[this.thighL, this.kneeL, -1], [this.thighR, this.kneeR, 1]] as const) {
      thigh.position.set(sx * 0.09, -0.04, 0);
      const t = new THREE.Mesh(new THREE.CapsuleGeometry(0.068, 0.32, 4, 10), pants); t.position.y = -0.22; thigh.add(t);
      knee.position.y = -0.45; thigh.add(knee);
      const sh = new THREE.Mesh(new THREE.CapsuleGeometry(0.055, 0.32, 4, 10), pants); sh.position.y = -0.21; knee.add(sh);
      const f = new THREE.Mesh(new THREE.CapsuleGeometry(0.05, 0.14, 4, 8), shoe); f.rotation.x = Math.PI / 2; f.position.set(0, -0.44, 0.05); knee.add(f);
      this.pelvis.add(thigh);
    }
    this.root.traverse((o) => { if ((o as THREE.Mesh).isMesh) { o.castShadow = true; o.userData.agentKey = key; this.pickables.push(o); } });

    this.halo = new THREE.Mesh(new THREE.RingGeometry(0.36, 0.42, 48), new THREE.MeshBasicMaterial({ color: STATE_COLOR.idle, transparent: true, opacity: 0.8, depthWrite: false }));
    this.halo.rotation.x = -Math.PI / 2; this.halo.position.y = 0.02; this.root.add(this.halo);
    this.chip = new THREE.Mesh(new THREE.SphereGeometry(0.05, 16, 10), new THREE.MeshStandardMaterial({ color: STATE_COLOR.idle, emissive: new THREE.Color(STATE_COLOR.idle), emissiveIntensity: 0.9 }));
    this.chip.position.y = 2.0; this.root.add(this.chip);
    this.label = textSprite(name, { height: 0.32, bg: "rgba(14,26,59,0.9)", color: "#FFFFFF" });
    this.label.position.y = 2.28; this.label.visible = false; this.root.add(this.label);
    this.labelBase.copy(this.label.scale);
  }

  private reset() {
    this.pelvis.rotation.set(0, 0, 0); this.head.rotation.set(0, 0, 0); this.torso.scale.y = 1;
    for (const l of [this.thighL, this.thighR, this.kneeL, this.kneeR, this.foreL, this.foreR]) l.rotation.set(0, 0, 0);
    this.armL.rotation.set(0, 0, 0.07); this.armR.rotation.set(0, 0, -0.07);
    this.foreL.rotation.x = this.foreR.rotation.x = -0.12;
  }
  /** Em pé. ph (opcional) anima a respiração, a troca de apoio e o olhar em volta. */
  stand(ph?: number) {
    this.reset(); this.pelvis.position.set(0, 0.95, 0);
    if (ph !== undefined) {
      this.torso.scale.y = 1 + Math.sin(ph * 1.6) * 0.012;
      const shift = Math.sin(ph * 0.35) * 0.025;
      this.pelvis.position.x = shift; this.pelvis.rotation.z = -shift * 1.2;
      this.thighL.rotation.z = shift * 1.2; this.thighR.rotation.z = shift * 1.2;
      this.head.rotation.y = Math.sin(ph * 0.27) * 0.45 * Math.max(0, Math.sin(ph * 0.11));
    }
  }
  sit() {
    this.reset(); this.pelvis.position.set(0, 0.55, 0);
    this.thighL.rotation.x = this.thighR.rotation.x = -Math.PI / 2; this.kneeL.rotation.x = this.kneeR.rotation.x = Math.PI / 2;
  }
  /** Sentado digitando: antebraços para a frente, mãos no teclado, pequenas variações. */
  type(ph: number) {
    this.sit();
    this.armL.rotation.x = -0.35; this.armR.rotation.x = -0.35; this.armL.rotation.z = 0.12; this.armR.rotation.z = -0.12;
    this.foreL.rotation.x = -1.15 + Math.sin(ph * 11) * 0.06; this.foreR.rotation.x = -1.15 + Math.cos(ph * 12.5) * 0.06;
    this.head.rotation.x = 0.12 + Math.sin(ph * 0.9) * 0.04; this.head.rotation.y = Math.sin(ph * 0.4) * 0.12;
    this.torso.scale.y = 1 + Math.sin(ph * 1.5) * 0.008;
  }
  walk(t: number) {
    this.reset(); this.pelvis.position.set(0, 0.95, 0);
    const s = Math.sin(t * 7.2);
    this.thighL.rotation.x = s * 0.5; this.thighR.rotation.x = -s * 0.5;
    this.kneeL.rotation.x = Math.max(0, -s) * 0.75; this.kneeR.rotation.x = Math.max(0, s) * 0.75;
    this.armL.rotation.x = -s * 0.38; this.armR.rotation.x = s * 0.38;
    this.foreL.rotation.x = -0.25 - Math.max(0, s) * 0.3; this.foreR.rotation.x = -0.25 - Math.max(0, -s) * 0.3;
    this.pelvis.position.y = 0.95 + Math.abs(Math.cos(t * 7.2)) * 0.025;
    this.pelvis.rotation.y = s * 0.06; this.torso.rotation.y = -s * 0.05;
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
          if (s === "working") f.type(ph);
          else { f.sit(); if (s === "error") { f.pelvis.rotation.x = 0.28; f.head.rotation.x = 0.5; f.armL.rotation.x = f.armR.rotation.x = -0.4; f.foreL.rotation.x = f.foreR.rotation.x = -0.9; } }
        } else {
          f.stand(ph);
          if (s === "waiting_approval" || s === "blocked") { f.armR.rotation.x = -2.6; f.armR.rotation.z = -0.2; f.foreR.rotation.x = -0.3; f.head.rotation.x = -0.1; }
          f.root.rotation.y = e.desk.rotY + Math.PI / 2.4; // de pé, voltado para dentro da sala
        }
      }
      // Pulso do aro: âmbar respira; vermelho pisca; demais fixos.
      const hm = f.halo.material as THREE.MeshBasicMaterial;
      const haloK = this.walkMode ? 0.55 : 1; // na altura dos olhos o aro fica discreto
      hm.opacity = haloK * (s === "error" ? (Math.sin(t * 6) > 0 ? 0.95 : 0.25) : s === "waiting_approval" || s === "blocked" ? 0.55 + Math.sin(t * 3) * 0.35 : 0.8);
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
