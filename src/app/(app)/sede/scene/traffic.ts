import * as THREE from "three";
import { AVENUE, CROSS, SIDEWALK_FAR, SIDEWALK_NEAR, STOP } from "@/lib/faria-lima";
import { rng } from "./textures";

/**
 * Trânsito e pedestres da Faria Lima. Carros, SUVs e ônibus andam nas pistas mantendo distância do veículo da
 * frente e param no vermelho do semáforo do cruzamento (ciclo fixo, avenida e transversal alternando).
 * Pedestres andam pelas calçadas nos dois sentidos. Tudo instanciado: poucas chamadas de desenho.
 * É uma ambientação: não representa dados do sistema.
 */

type Kind = "sedan" | "hatch" | "suv" | "bus";
type Lane = { axis: "x" | "z"; dir: 1 | -1; at: number; stop: number; group: "avenue" | "cross" };
type Veh = { kind: Kind; idx: number; lane: Lane; s: number; v: number; vMax: number; len: number };
type Ped = { x: number; z: number; dir: 1 | -1; v: number; phase: number; idx: number };

const ROAD = -0.15;
const PALETTE = ["#F2F2F0", "#E9E9E6", "#B9BDC2", "#8F949A", "#5D6167", "#1C1E22", "#24324F", "#7A1F22", "#C9BFAA", "#3B4A3F"];

function profile(kind: Kind): { body: [number, number][]; glass: [number, number][]; len: number; width: number; wheelR: number; wheelX: number } {
  if (kind === "bus") return {
    body: [[-6, 0.45], [6, 0.45], [6.05, 3.0], [5.9, 3.15], [-5.95, 3.15], [-6.05, 2.9]],
    glass: [[5.98, 1.3], [5.98, 2.75], [-5.9, 2.75], [-5.9, 1.3]], len: 12.1, width: 2.5, wheelR: 0.5, wheelX: 4.2,
  };
  if (kind === "suv") return {
    body: [[-2.35, 0.42], [2.35, 0.42], [2.4, 0.95], [2.2, 1.12], [1.05, 1.18], [0.55, 1.72], [-1.95, 1.76], [-2.35, 1.55], [-2.42, 0.75]],
    glass: [[1.02, 1.17], [0.57, 1.66], [-1.9, 1.7], [-2.3, 1.5], [-2.32, 1.16]], len: 4.8, width: 1.92, wheelR: 0.38, wheelX: 1.5,
  };
  if (kind === "hatch") return {
    body: [[-1.9, 0.34], [1.95, 0.34], [2.0, 0.72], [1.85, 0.9], [0.85, 0.96], [0.25, 1.42], [-1.45, 1.45], [-1.9, 1.15], [-1.95, 0.62]],
    glass: [[0.82, 0.95], [0.27, 1.37], [-1.42, 1.39], [-1.84, 1.12]], len: 3.95, width: 1.76, wheelR: 0.31, wheelX: 1.25,
  };
  return {
    body: [[-2.3, 0.34], [2.3, 0.34], [2.35, 0.72], [2.2, 0.92], [1.0, 0.98], [0.38, 1.4], [-1.0, 1.44], [-1.75, 1.05], [-2.3, 0.96], [-2.36, 0.6]],
    glass: [[0.97, 0.97], [0.4, 1.36], [-0.98, 1.4], [-1.68, 1.04]], len: 4.7, width: 1.82, wheelR: 0.32, wheelX: 1.45,
  };
}

function extrude(pts: [number, number][], width: number, bevel: number) {
  const shape = new THREE.Shape(pts.map(([x, y]) => new THREE.Vector2(x, y)));
  const g = new THREE.ExtrudeGeometry(shape, { depth: width - bevel * 2, bevelEnabled: bevel > 0, bevelThickness: bevel, bevelSize: bevel, bevelSegments: 2, curveSegments: 4 });
  g.translate(0, 0, -(width - bevel * 2) / 2);
  return g;
}

function vehicleGeos(kind: Kind) {
  const p = profile(kind);
  const body = extrude(p.body, p.width, kind === "bus" ? 0.04 : 0.07);
  // vidro: o mesmo recorte, um pouco maior para ficar por fora da lataria nas janelas
  const glass = extrude(p.glass.map(([x, y]) => [x * (kind === "bus" ? 1.014 : 1.01), y + (y > 1 ? 0.01 : 0)] as [number, number]), p.width + 0.03, 0.02);
  const wheels: THREE.BufferGeometry[] = [], rims: THREE.BufferGeometry[] = [];
  for (const sx of kind === "bus" ? [-p.wheelX, p.wheelX * 0.85] : [-p.wheelX, p.wheelX]) for (const sz of [-1, 1]) {
    const w = new THREE.CylinderGeometry(p.wheelR, p.wheelR, 0.24, 18); w.rotateX(Math.PI / 2); w.translate(sx, p.wheelR, sz * (p.width / 2 - 0.1)); wheels.push(w.toNonIndexed());
    const rm = new THREE.CylinderGeometry(p.wheelR * 0.62, p.wheelR * 0.62, 0.02, 18); rm.rotateX(Math.PI / 2); rm.translate(sx, p.wheelR, sz * (p.width / 2 + 0.025)); rims.push(rm.toNonIndexed());
  }
  // friso inferior e para-choques em plástico escuro
  const front0 = p.body.reduce((a, b) => Math.max(a, b[0]), -99), back0 = p.body.reduce((a, b) => Math.min(a, b[0]), 99);
  const trim = new THREE.BoxGeometry(front0 - back0 + 0.04, 0.16, p.width + 0.01); trim.translate((front0 + back0) / 2, (kind === "bus" ? 0.45 : 0.34) + 0.08, 0);
  const lights: THREE.BufferGeometry[] = [], tails: THREE.BufferGeometry[] = [];
  const front = p.body.reduce((a, b) => Math.max(a, b[0]), -99), back = p.body.reduce((a, b) => Math.min(a, b[0]), 99);
  for (const sz of [-1, 1]) {
    const h = new THREE.BoxGeometry(0.06, 0.12, 0.34); h.translate(front + 0.01, kind === "bus" ? 0.8 : 0.76, sz * (p.width / 2 - 0.3)); lights.push(h.toNonIndexed());
    const t = new THREE.BoxGeometry(0.06, 0.14, 0.32); t.translate(back - 0.01, kind === "bus" ? 0.9 : 0.82, sz * (p.width / 2 - 0.28)); tails.push(t.toNonIndexed());
  }
  return { body, glass, wheels: merge(wheels), rims: merge(rims), trim: trim.toNonIndexed(), lights: merge(lights), tails: merge(tails), len: p.len };
}
function merge(list: THREE.BufferGeometry[]) {
  let n = 0; for (const g of list) n += g.getAttribute("position").count;
  const pos = new Float32Array(n * 3), nor = new Float32Array(n * 3); let o = 0;
  for (const g of list) { pos.set(g.getAttribute("position").array as Float32Array, o * 3); nor.set(g.getAttribute("normal").array as Float32Array, o * 3); o += g.getAttribute("position").count; }
  const g = new THREE.BufferGeometry(); g.setAttribute("position", new THREE.BufferAttribute(pos, 3)); g.setAttribute("normal", new THREE.BufferAttribute(nor, 3));
  return g;
}

/** Pedestre simples (corpo + cabeça) e pernas separadas para o balanço do passo. */
function pedGeos() {
  const parts: THREE.BufferGeometry[] = [];
  const torso = new THREE.CapsuleGeometry(0.18, 0.5, 4, 10); torso.scale(1, 1, 0.7); torso.translate(0, 1.22, 0); parts.push(torso.toNonIndexed());
  const head = new THREE.SphereGeometry(0.11, 12, 10); head.translate(0, 1.72, 0); parts.push(head.toNonIndexed());
  for (const sx of [-1, 1]) { const a = new THREE.CapsuleGeometry(0.05, 0.5, 3, 6); a.translate(sx * 0.23, 1.15, 0); parts.push(a.toNonIndexed()); }
  const leg = new THREE.CapsuleGeometry(0.07, 0.72, 3, 6); leg.translate(0, -0.42, 0);
  return { body: merge(parts), leg };
}

export class Traffic {
  group = new THREE.Group();
  private vehs: Veh[] = [];
  private peds: Ped[] = [];
  private meshes = new Map<Kind, { parts: THREE.InstancedMesh[]; body: THREE.InstancedMesh; count: number }>();
  private pedBody: THREE.InstancedMesh; private legL: THREE.InstancedMesh; private legR: THREE.InstancedMesh;
  private headMat = new THREE.MeshStandardMaterial({ color: "#FFFFFF", emissive: new THREE.Color("#FFF6E0"), emissiveIntensity: 0.1, roughness: 0.2 });
  private tailMat = new THREE.MeshStandardMaterial({ color: "#5A0C0C", emissive: new THREE.Color("#FF2A1F"), emissiveIntensity: 0.25, roughness: 0.3 });
  private m = new THREE.Matrix4(); private q = new THREE.Quaternion(); private p = new THREE.Vector3(); private s = new THREE.Vector3(1, 1, 1);
  private clock = 0;
  /** Fase do semáforo: "avenue" verde para a avenida, "cross" para a transversal. */
  signal: { avenue: "green" | "yellow" | "red"; cross: "green" | "yellow" | "red" } = { avenue: "green", cross: "red" };
  private span = 340;

  constructor(quality: "alta" | "media" | "leve") {
    const r = rng(404);
    const lanes: Lane[] = [
      ...AVENUE.near.map((z) => ({ axis: "x" as const, dir: -1 as const, at: z, stop: STOP.eastbound, group: "avenue" as const })),
      ...AVENUE.far.map((z) => ({ axis: "x" as const, dir: 1 as const, at: z, stop: STOP.westbound, group: "avenue" as const })),
      { axis: "z", dir: 1, at: CROSS.lanes.south, stop: STOP.northbound, group: "cross" },
      { axis: "z", dir: -1, at: CROSS.lanes.north, stop: STOP.southbound, group: "cross" },
    ];
    const perLane = quality === "alta" ? 14 : quality === "media" ? 9 : 4;
    const kinds: Kind[] = ["sedan", "sedan", "hatch", "suv", "sedan", "hatch", "suv"];
    for (const lane of lanes) {
      const n = lane.group === "cross" ? Math.ceil(perLane * 0.45) : perLane;
      const spacing = (this.span * 2) / n;
      for (let i = 0; i < n; i++) {
        const kind: Kind = lane.group === "avenue" && lane.at === AVENUE.near[2] && i % 5 === 2 ? "bus" : kinds[Math.floor(r() * kinds.length)];
        const vMax = kind === "bus" ? 10 : 11.5 + r() * 4.5;
        this.vehs.push({ kind, idx: 0, lane, s: -this.span + i * spacing + r() * spacing * 0.5, v: vMax * 0.8, vMax, len: profile(kind).len });
      }
    }
    // Malhas instanciadas por tipo
    const glassMat = new THREE.MeshStandardMaterial({ color: "#1A2430", roughness: 0.05, metalness: 0.6, envMapIntensity: 1.4 });
    const tire = new THREE.MeshStandardMaterial({ color: "#151619", roughness: 0.8 });
    const alloy = new THREE.MeshStandardMaterial({ color: "#9EA3A9", roughness: 0.35, metalness: 0.85 });
    const plastic = new THREE.MeshStandardMaterial({ color: "#23252A", roughness: 0.6 });
    const paint = new THREE.MeshStandardMaterial({ color: "#FFFFFF", roughness: 0.28, metalness: 0.55, envMapIntensity: 1.2 });
    for (const kind of ["sedan", "hatch", "suv", "bus"] as Kind[]) {
      const list = this.vehs.filter((v) => v.kind === kind);
      list.forEach((v, i) => { v.idx = i; });
      const g = vehicleGeos(kind), n = Math.max(1, list.length);
      const body = new THREE.InstancedMesh(g.body, kind === "bus" ? new THREE.MeshStandardMaterial({ color: "#FFFFFF", roughness: 0.35, metalness: 0.3 }) : paint, n);
      const glass = new THREE.InstancedMesh(g.glass, glassMat, n), wheels = new THREE.InstancedMesh(g.wheels, tire, n);
      const lights = new THREE.InstancedMesh(g.lights, this.headMat, n), tails = new THREE.InstancedMesh(g.tails, this.tailMat, n);
      const rims = new THREE.InstancedMesh(g.rims, alloy, n), trim = new THREE.InstancedMesh(g.trim, plastic, n);
      list.forEach((v, i) => body.setColorAt(i, new THREE.Color(kind === "bus" ? (i % 2 ? "#E9ECEF" : "#2E5AA8") : PALETTE[Math.floor(r() * PALETTE.length)])));
      if (body.instanceColor) body.instanceColor.needsUpdate = true;
      const parts = [body, glass, wheels, rims, trim, lights, tails];
      for (const mm of parts) { mm.castShadow = mm === body; mm.receiveShadow = false; mm.frustumCulled = false; mm.count = list.length; this.group.add(mm); }
      this.meshes.set(kind, { parts, body, count: list.length });
    }
    // Pedestres nas duas calçadas
    const nPed = quality === "alta" ? 64 : quality === "media" ? 40 : 16;
    for (let i = 0; i < nPed; i++) {
      const far = i % 2 === 1;
      const side = far ? SIDEWALK_FAR : SIDEWALK_NEAR;
      this.peds.push({ x: -this.span + r() * this.span * 2, z: side.z0 + 1.2 + r() * (side.z1 - side.z0 - 3), dir: r() < 0.5 ? 1 : -1, v: 1.1 + r() * 0.5, phase: r() * 10, idx: i });
    }
    const pg = pedGeos();
    const cloth = new THREE.MeshStandardMaterial({ color: "#FFFFFF", roughness: 0.85 });
    const pants = new THREE.MeshStandardMaterial({ color: "#2B2F36", roughness: 0.85 });
    this.pedBody = new THREE.InstancedMesh(pg.body, cloth, nPed);
    this.legL = new THREE.InstancedMesh(pg.leg, pants, nPed); this.legR = new THREE.InstancedMesh(pg.leg, pants, nPed);
    const clothes = ["#1F2A44", "#F1EFEA", "#6B7280", "#8A3B2E", "#2F4F4F", "#C7B299", "#111111", "#3D5A80", "#9CA3AF"];
    for (let i = 0; i < nPed; i++) this.pedBody.setColorAt(i, new THREE.Color(clothes[Math.floor(r() * clothes.length)]));
    for (const mm of [this.pedBody, this.legL, this.legR]) { mm.castShadow = true; mm.frustumCulled = false; this.group.add(mm); }
  }

  /** Luzes dos veículos conforme a hora (0 dia, 1 noite). */
  setNight(k: number) { this.headMat.emissiveIntensity = 0.1 + k * 3.2; this.tailMat.emissiveIntensity = 0.25 + k * 2.4; }

  tick(dt: number) {
    this.clock += dt;
    // Ciclo: avenida verde 32 s, amarelo 4, vermelho total 2, transversal verde 16, amarelo 3, vermelho total 2
    const c = this.clock % 59;
    this.signal.avenue = c < 32 ? "green" : c < 36 ? "yellow" : "red";
    this.signal.cross = c >= 38 && c < 54 ? "green" : c >= 54 && c < 57 ? "yellow" : "red";
    // Veículos: carro seguindo o da frente, freio no vermelho
    const byLane = new Map<Lane, Veh[]>();
    for (const v of this.vehs) { if (!byLane.has(v.lane)) byLane.set(v.lane, []); byLane.get(v.lane)!.push(v); }
    for (const [lane, list] of byLane) {
      list.sort((a, b) => b.s * lane.dir - a.s * lane.dir); // líder primeiro (mais adiante no sentido)
      const light = lane.group === "avenue" ? this.signal.avenue : this.signal.cross;
      list.forEach((v, i) => {
        const leader = i > 0 ? list[i - 1] : list[list.length - 1];
        let gap = (leader.s - v.s) * lane.dir - (leader.len / 2 + v.len / 2);
        if (i === 0) gap += this.span * 2;
        let vLead = leader.v;
        const toStop = (lane.stop - v.s) * lane.dir - v.len / 2;
        if (light !== "green" && toStop > -0.5 && toStop < 45 && !(light === "yellow" && toStop < v.v * 1.2)) { if (toStop < gap) { gap = toStop; vLead = 0; } }
        // IDM simplificado
        const s0 = 2.2, T = 1.3, a = 1.6, bComf = 2.6;
        const sStar = s0 + Math.max(0, v.v * T + (v.v * (v.v - vLead)) / (2 * Math.sqrt(a * bComf)));
        const acc = a * (1 - Math.pow(v.v / v.vMax, 4) - Math.pow(sStar / Math.max(0.3, gap), 2));
        v.v = Math.max(0, Math.min(v.vMax, v.v + acc * dt));
        v.s += v.v * dt * lane.dir;
        if (v.s * lane.dir > this.span) v.s -= this.span * 2 * lane.dir;
      });
    }
    for (const v of this.vehs) {
      const mm = this.meshes.get(v.kind)!;
      const yaw = v.lane.axis === "x" ? (v.lane.dir > 0 ? 0 : Math.PI) : (v.lane.dir > 0 ? -Math.PI / 2 : Math.PI / 2);
      if (v.lane.axis === "x") this.p.set(v.s, ROAD, v.lane.at); else this.p.set(v.lane.at, ROAD, v.s);
      this.q.setFromAxisAngle(THREE.Object3D.DEFAULT_UP, yaw);
      this.m.compose(this.p, this.q, this.s);
      for (const part of mm.parts) part.setMatrixAt(v.idx, this.m);
    }
    for (const [, mm] of this.meshes) for (const part of mm.parts) part.instanceMatrix.needsUpdate = true;
    // Pedestres
    for (const p of this.peds) {
      p.x += p.dir * p.v * dt; p.phase += dt * p.v * 3.6;
      if (p.x * p.dir > this.span) p.x -= this.span * 2 * p.dir;
      const crossing = p.x > CROSS.x0 - 1 && p.x < CROSS.x1 + 1; // atravessa a transversal na faixa
      const yaw = p.dir > 0 ? Math.PI / 2 : -Math.PI / 2;
      this.q.setFromAxisAngle(THREE.Object3D.DEFAULT_UP, yaw);
      const bob = Math.abs(Math.sin(p.phase)) * 0.03;
      this.p.set(p.x, ROAD + (crossing ? 0 : 0.15) + bob, p.z); this.m.compose(this.p, this.q, this.s); this.pedBody.setMatrixAt(p.idx, this.m);
      const sw = Math.sin(p.phase) * 0.5;
      for (const [leg, sgn, off] of [[this.legL, 1, -0.09], [this.legR, -1, 0.09]] as const) {
        const lq = new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(1, 0, 0), sw * sgn);
        const hip = new THREE.Vector3(off, 0.92, 0).applyQuaternion(this.q).add(new THREE.Vector3(p.x, ROAD + (crossing ? 0 : 0.15) + bob, p.z));
        this.m.compose(hip, this.q.clone().multiply(lq), this.s); leg.setMatrixAt(p.idx, this.m);
      }
    }
    this.pedBody.instanceMatrix.needsUpdate = this.legL.instanceMatrix.needsUpdate = this.legR.instanceMatrix.needsUpdate = true;
    if (this.pedBody.instanceColor) this.pedBody.instanceColor.needsUpdate = false;
  }

  dispose() {
    this.group.traverse((o) => { const mm = o as THREE.Mesh; mm.geometry?.dispose(); });
  }
}

/** Atualiza as lâmpadas dos semáforos da cena conforme a fase do trânsito. */
export function paintSignals(lamps: { avenue: THREE.MeshStandardMaterial[]; cross: THREE.MeshStandardMaterial[] }, s: Traffic["signal"]) {
  const set = (arr: THREE.MeshStandardMaterial[], st: "green" | "yellow" | "red") => { arr[0].emissiveIntensity = st === "red" ? 3 : 0.04; arr[1].emissiveIntensity = st === "yellow" ? 3 : 0.04; arr[2].emissiveIntensity = st === "green" ? 3 : 0.04; };
  set(lamps.avenue, s.avenue); set(lamps.cross, s.cross);
}
