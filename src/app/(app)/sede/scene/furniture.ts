import * as THREE from "three";
import type { Mats, StaticBuilder } from "./common";
import { CEILING_H } from "@/lib/hq-layout";
import { artwork } from "./textures";

/**
 * Mobiliário da sede, todo estático (vai para o StaticBuilder). Medidas reais em metros, peças de escritório de alto
 * padrão (cadeiras ergonômicas com base de cinco pés, mesas de pés finos com divisória acústica, sofás com almofadas,
 * folhagem de verdade nas plantas). Convenção de rotação: rotY é para onde a "frente" do móvel aponta.
 */

const rot = (x: number, z: number, cx: number, cz: number, a: number): [number, number] => {
  const c = Math.cos(a), s = Math.sin(a);
  return [cx + x * c + z * s, cz - x * s + z * c];
};
const NOSHADOW = { cast: false, receive: true };
const FLAT = { cast: false, receive: false };
/** Variação determinística a partir da posição (para objetos pequenos não ficarem iguais em toda mesa). */
const hash = (x: number, z: number) => { const s = Math.sin(x * 12.9898 + z * 78.233) * 43758.5453; return s - Math.floor(s); };

/** Mesa de trabalho para uma pessoa: tampo fino, pés de aço, divisória acústica, teclado, objetos e pendente. */
export function workDesk(b: StaticBuilder, m: Mats, x: number, z: number, rotY: number, opts: { executive?: boolean; pendant?: boolean } = {}) {
  const w = opts.executive ? 2.2 : 1.6, d = opts.executive ? 0.95 : 0.8;
  const top = opts.executive ? m.walnut : m.deskTop;
  const P = (lx: number, lz: number) => rot(lx, lz, x, z, rotY);
  b.add(new THREE.BoxGeometry(w, 0.03, d), top, [x, 0.735, z], [0, rotY, 0]);
  for (const sx of [-1, 1]) for (const sz of [-1, 1]) {
    const [lx, lz] = P(sx * (w / 2 - 0.06), sz * (d / 2 - 0.06));
    b.add(new THREE.BoxGeometry(0.04, 0.72, 0.04), opts.executive ? m.frame : m.steel, [lx, 0.36, lz], [0, rotY, 0]);
  }
  { const [cx, cz] = P(0, d / 2 - 0.08); b.add(new THREE.BoxGeometry(w - 0.2, 0.08, 0.14), m.frame, [cx, 0.66, cz], [0, rotY, 0], undefined, FLAT); } // calha de cabos
  if (opts.executive) { const [px, pz] = P(0, d / 2 - 0.04); b.add(new THREE.BoxGeometry(w - 0.16, 0.5, 0.03), m.walnut, [px, 0.45, pz], [0, rotY, 0]); }
  else { const [sx, sz] = P(0, d / 2 + 0.02); b.add(new THREE.BoxGeometry(w, 0.42, 0.03), m.fabric, [sx, 0.96, sz], [0, rotY, 0]); }
  const [kx, kz] = P(0, -0.12); b.add(new THREE.BoxGeometry(0.42, 0.015, 0.13), m.graphite, [kx, 0.757, kz], [0, rotY, 0], undefined, NOSHADOW);
  const [mx, mz] = P(0.32, -0.12); b.add(new THREE.BoxGeometry(0.06, 0.02, 0.1), m.graphite, [mx, 0.757, mz], [0, rotY, 0], undefined, NOSHADOW);
  const h = hash(x, z);
  if (h > 0.3) { const [nx, nz] = P(-0.55, -0.05); b.add(new THREE.BoxGeometry(0.21, 0.018, 0.29), h > 0.65 ? m.bookB : m.paper, [nx, 0.758, nz], [0, rotY + 0.2, 0], undefined, NOSHADOW); }
  if (h < 0.75) { const [cx, cz] = P(0.62, 0.1); b.add(new THREE.CylinderGeometry(0.042, 0.038, 0.1, 14), m.ceramic, [cx, 0.8, cz]); }
  if (h > 0.55 && !opts.executive) { const [px, pz] = P(-0.66, 0.24); b.cyl(0.07, 0.06, 0.12, m.pot, px, 0.81, pz, 12); foliageBall(b, m, px, 0.98, pz, 0.14, 5, h * 100); }
  const [cx, cz] = P(0, -0.78);
  chair(b, m, cx, cz, rotY, opts.executive ? m.leatherBlack : m.fabric, opts.executive);
  if (opts.pendant !== false) pendantBar(b, m, x, z, rotY, 1.3);
}

/** Pendente linear sobre a mesa, preso no forro. */
export function pendantBar(b: StaticBuilder, m: Mats, x: number, z: number, rotY: number, len = 1.3, y = 2.55) {
  b.add(new THREE.BoxGeometry(len, 0.05, 0.1), m.cord, [x, y + 0.03, z], [0, rotY, 0], undefined, FLAT);
  b.add(new THREE.BoxGeometry(len - 0.04, 0.012, 0.07), m.pendant, [x, y, z], [0, rotY, 0], undefined, FLAT);
  for (const s of [-1, 1]) { const [cx, cz] = rot(s * len * 0.4, 0, x, z, rotY); b.add(new THREE.CylinderGeometry(0.003, 0.003, CEILING_H - y, 4), m.cord, [cx, (CEILING_H + y) / 2, cz], undefined, undefined, FLAT); }
}

/** Cadeira ergonômica (ou executiva de couro, encosto alto): assento, encosto inclinado, braços, pistão e base de 5 pés. */
export function chair(b: StaticBuilder, m: Mats, x: number, z: number, rotY: number, mat: THREE.Material = m.fabric, executive = false) {
  const P = (lx: number, lz: number) => rot(lx, lz, x, z, rotY);
  b.add(new THREE.BoxGeometry(0.5, 0.08, 0.48), mat, [x, 0.48, z], [0, rotY, 0]);
  const bh = executive ? 0.78 : 0.56;
  { const [bx, bz] = P(0, -0.25); b.add(new THREE.BoxGeometry(0.47, bh, 0.06), mat, [bx, 0.56 + bh / 2, bz], [-0.12, rotY, 0]); }
  for (const s of [-1, 1]) {
    const [ax, az] = P(s * 0.27, -0.02);
    b.add(new THREE.BoxGeometry(0.05, 0.035, 0.26), m.blackMatte, [ax, 0.68, az], [0, rotY, 0], undefined, FLAT);
    b.add(new THREE.BoxGeometry(0.03, 0.18, 0.03), m.blackMatte, [ax, 0.58, az], [0, rotY, 0], undefined, FLAT);
  }
  b.add(new THREE.CylinderGeometry(0.025, 0.025, 0.34, 8), m.chrome, [x, 0.27, z], undefined, undefined, FLAT);
  for (let i = 0; i < 5; i++) {
    const a = rotY + (i / 5) * Math.PI * 2;
    b.add(new THREE.BoxGeometry(0.035, 0.035, 0.32), m.blackMatte, [x + Math.sin(a) * 0.16, 0.07, z + Math.cos(a) * 0.16], [0, a, 0], undefined, FLAT);
    b.add(new THREE.CylinderGeometry(0.025, 0.025, 0.04, 8), m.blackMatte, [x + Math.sin(a) * 0.31, 0.025, z + Math.cos(a) * 0.31], [Math.PI / 2, a, 0], undefined, FLAT);
  }
}

/** Monitor fino com pé (a tela emissiva é dinâmica, criada pelos agentes). */
export function monitorFrame(b: StaticBuilder, m: Mats, x: number, z: number, rotY: number, w = 0.62, h = 0.38, y = 1.12) {
  b.add(new THREE.BoxGeometry(w + 0.02, h + 0.02, 0.02), m.bezel, [x, y, z], [0, rotY, 0]);
  const [nx, nz] = rot(0, -0.05, x, z, rotY);
  b.add(new THREE.BoxGeometry(0.04, y - 0.78, 0.03), m.steel, [nx, (y + 0.75) / 2 - 0.06, nz], [0, rotY, 0], undefined, FLAT);
  b.add(new THREE.BoxGeometry(0.22, 0.012, 0.16), m.steel, [nx, 0.756, nz], [0, rotY, 0], undefined, NOSHADOW);
}

/** Um tufo de folhagem em cartões cruzados (material com transparência). */
export function foliageBall(b: StaticBuilder, m: Mats, x: number, y: number, z: number, r: number, cards = 8, seed = 1) {
  for (let i = 0; i < cards; i++) {
    const a = (i / cards) * Math.PI + seed;
    const g = new THREE.PlaneGeometry(r * 2.1, r * 2.1);
    b.add(g, i % 3 === 0 ? m.leafLight : m.leaf, [x + Math.cos(a * 3.1) * r * 0.25, y + Math.sin(a * 2.3) * r * 0.25, z + Math.sin(a * 1.7) * r * 0.25], [Math.sin(a * 5) * 0.7, a, Math.cos(a * 3) * 0.4], undefined, { cast: true, receive: false });
  }
}

/** Planta média em vaso (folhagem em várias alturas). */
export function plant(b: StaticBuilder, m: Mats, x: number, z: number, size = 1) {
  b.cyl(0.22 * size, 0.18 * size, 0.46 * size, m.pot, x, 0.23 * size, z, 20);
  b.cyl(0.2 * size, 0.2 * size, 0.01, m.stem, x, 0.455 * size, z, 16);
  foliageBall(b, m, x, 0.85 * size, z, 0.34 * size, 7, x + z);
  foliageBall(b, m, x + 0.08 * size, 1.15 * size, z - 0.05 * size, 0.26 * size, 5, x - z);
}

/** Planta alta (ficus) em vaso grande: tronco fino e copa em camadas. */
export function tallPlant(b: StaticBuilder, m: Mats, x: number, z: number) {
  b.cyl(0.3, 0.25, 0.62, m.potDark, x, 0.31, z, 20);
  b.cyl(0.035, 0.05, 1.5, m.stem, x, 1.3, z, 6);
  foliageBall(b, m, x, 1.7, z, 0.45, 9, x * 1.3);
  foliageBall(b, m, x + 0.15, 2.15, z + 0.1, 0.38, 7, z * 1.7);
  foliageBall(b, m, x - 0.12, 1.35, z - 0.12, 0.3, 5, x + z);
}

/** Sofá com base, almofadas de assento e de encosto, braços e pés de metal. */
export function sofa(b: StaticBuilder, m: Mats, x: number, z: number, rotY: number, len = 2.2, mat: THREE.Material = m.fabric) {
  const P = (lx: number, lz: number) => rot(lx, lz, x, z, rotY);
  b.add(new THREE.BoxGeometry(len, 0.22, 0.92), mat, [x, 0.25, z], [0, rotY, 0]);
  const seats = Math.max(1, Math.round((len - 0.36) / 0.75)), sw = (len - 0.36) / seats;
  for (let i = 0; i < seats; i++) {
    const lx = -len / 2 + 0.18 + sw * (i + 0.5);
    { const [sx, sz] = P(lx, 0.05); b.add(new THREE.BoxGeometry(sw - 0.03, 0.15, 0.72), mat, [sx, 0.435, sz], [0, rotY, 0]); }
    { const [bx, bz] = P(lx, -0.32); b.add(new THREE.BoxGeometry(sw - 0.04, 0.46, 0.2), mat, [bx, 0.72, bz], [-0.16, rotY, 0]); }
  }
  for (const s of [-1, 1]) { const [ax, az] = P(s * (len / 2 - 0.09), 0); b.add(new THREE.BoxGeometry(0.18, 0.4, 0.92), mat, [ax, 0.52, az], [0, rotY, 0]); }
  { const [bx, bz] = P(0, -0.41); b.add(new THREE.BoxGeometry(len, 0.42, 0.1), mat, [bx, 0.55, bz], [0, rotY, 0]); }
  for (const sx of [-1, 1]) for (const sz of [-1, 1]) { const [lx, lz] = P(sx * (len / 2 - 0.1), sz * 0.36); b.add(new THREE.CylinderGeometry(0.018, 0.014, 0.14, 6), m.frame, [lx, 0.07, lz], undefined, undefined, FLAT); }
}

export function armchair(b: StaticBuilder, m: Mats, x: number, z: number, rotY: number, mat: THREE.Material = m.fabricWarm) { sofa(b, m, x, z, rotY, 1.0, mat); }

/** Mesa de centro: tampo de mármore e base preta. */
export function coffeeTable(b: StaticBuilder, m: Mats, x: number, z: number, r = 0.55) {
  b.cyl(r, r, 0.04, m.marble, x, 0.4, z, 36);
  b.cyl(r * 0.55, r * 0.6, 0.36, m.blackMatte, x, 0.2, z, 24);
  if (hash(x, z) > 0.4) { b.add(new THREE.BoxGeometry(0.24, 0.03, 0.3), m.bookC, [x + r * 0.3, 0.435, z], [0, 0.4, 0], undefined, NOSHADOW); b.cyl(0.06, 0.05, 0.16, m.ceramic, x - r * 0.35, 0.5, z + 0.1, 14); }
}

/** Tapete. */
export function rug(b: StaticBuilder, m: Mats, x: number, z: number, w: number, d: number, rotY = 0, mat: THREE.Material = m.rug) {
  b.add(new THREE.BoxGeometry(w, 0.012, d), mat, [x, 0.012, z], [0, rotY, 0], undefined, NOSHADOW);
}

/** Mesa de reunião em nogueira com cadeiras executivas. */
export function meetingTable(b: StaticBuilder, m: Mats, x: number, z: number, len: number, rotY = 0, seats = 8, chairMat?: THREE.Material) {
  b.add(new THREE.BoxGeometry(len - 1.4, 0.05, 1.4), m.walnut, [x, 0.75, z], [0, rotY, 0]);
  for (const s of [-1, 1]) { const [ex, ez] = rot(s * (len / 2 - 0.7), 0, x, z, rotY); b.add(new THREE.CylinderGeometry(0.7, 0.7, 0.05, 28, 1, false, s > 0 ? 0 : Math.PI, Math.PI), m.walnut, [ex, 0.75, ez], [0, rotY, 0]); }
  for (const s of [-1, 1]) { const [lx, lz] = rot(s * len * 0.3, 0, x, z, rotY); b.add(new THREE.BoxGeometry(0.08, 0.72, 0.9), m.frame, [lx, 0.37, lz], [0, rotY, 0]); }
  const per = Math.ceil(seats / 2);
  for (let i = 0; i < per; i++) {
    const off = -len / 2 + 0.6 + ((len - 1.2) / per) * (i + 0.5);
    for (const s of [-1, 1]) { const [cx, cz] = rot(off, s * 1.05, x, z, rotY); chair(b, m, cx, cz, rotY + (s > 0 ? Math.PI : 0), chairMat ?? m.leatherBlack, true); }
  }
}

/** Estante aberta de madeira com livros e objetos. */
export function bookshelf(b: StaticBuilder, m: Mats, x: number, z: number, rotY: number, w = 1.8, h = 2.1) {
  const P = (lx: number, lz: number) => rot(lx, lz, x, z, rotY);
  for (const s of [-1, 1]) { const [sx, sz] = P(s * (w / 2 - 0.015), 0); b.add(new THREE.BoxGeometry(0.03, h, 0.36), m.oak, [sx, h / 2, sz], [0, rotY, 0]); }
  { const [bx, bz] = P(0, -0.17); b.add(new THREE.BoxGeometry(w, h, 0.02), m.walnut, [bx, h / 2, bz], [0, rotY, 0]); }
  const rows = 5, books = [m.bookA, m.bookB, m.bookC, m.bookD, m.white];
  for (let i = 0; i <= rows; i++) {
    const y = 0.04 + (i * (h - 0.08)) / rows;
    const [sx, sz] = P(0, 0); b.add(new THREE.BoxGeometry(w - 0.04, 0.025, 0.34), m.oak, [sx, y, sz], [0, rotY, 0]);
    if (i === rows) continue;
    let lx = -w / 2 + 0.06; const hh = hash(x + i, z - i);
    while (lx < w / 2 - 0.12) {
      const bw = 0.025 + hash(lx * 7 + i, z) * 0.035, bh = 0.2 + hash(lx, i + z) * 0.12;
      if (hash(lx * 3, i * 5 + x) > 0.86) { lx += 0.18; continue; }
      const [px, pz] = P(lx + bw / 2, 0.02);
      b.add(new THREE.BoxGeometry(bw, bh, 0.22), books[Math.floor(hash(lx * 11, i + hh) * books.length)], [px, y + 0.0125 + bh / 2, pz], [0, rotY, 0], undefined, FLAT);
      lx += bw + 0.004;
    }
    if (i % 2 === 1) { const [vx, vz] = P(w / 2 - 0.2, 0.02); b.cyl(0.06, 0.05, 0.2, m.ceramic, vx, y + 0.11, vz, 14); }
  }
}

/** Aparador baixo de nogueira (credenza). */
export function credenza(b: StaticBuilder, m: Mats, x: number, z: number, rotY: number, w = 2.4) {
  b.add(new THREE.BoxGeometry(w, 0.62, 0.48), m.walnut, [x, 0.38, z], [0, rotY, 0]);
  for (const sx of [-1, 1]) for (const sz of [-1, 1]) { const [lx, lz] = rot(sx * (w / 2 - 0.08), sz * 0.18, x, z, rotY); b.add(new THREE.CylinderGeometry(0.015, 0.015, 0.07, 6), m.frame, [lx, 0.035, lz], undefined, undefined, FLAT); }
  const [fx, fz] = rot(0, 0.245, x, z, rotY);
  for (let i = 1; i < 4; i++) { const [gx, gz] = rot(-w / 2 + (w / 4) * i, 0.245, x, z, rotY); b.add(new THREE.BoxGeometry(0.008, 0.56, 0.004), m.blackMatte, [gx, 0.38, gz], [0, rotY, 0], undefined, FLAT); }
  void fx; void fz;
}

/** Quadro (arte abstrata em moldura preta). */
const artMats = new Map<number, THREE.MeshStandardMaterial>();
export function art(b: StaticBuilder, m: Mats, x: number, y: number, z: number, rotY: number, w: number, h: number, seed: number) {
  b.add(new THREE.BoxGeometry(w + 0.06, h + 0.06, 0.035), m.blackMatte, [x, y, z], [0, rotY, 0], undefined, FLAT);
  let mat = artMats.get(seed);
  if (!mat) { mat = new THREE.MeshStandardMaterial({ map: artwork(seed), roughness: 0.85 }); artMats.set(seed, mat); }
  const [px, pz] = rot(0, 0.019, x, z, rotY);
  b.add(new THREE.PlaneGeometry(w, h), mat, [px, y, pz], [0, rotY, 0], undefined, FLAT);
}

/** Tela de parede (TV/apresentação), desligada. */
export function wallScreen(b: StaticBuilder, m: Mats, x: number, y: number, z: number, rotY: number, w = 1.9, h = 1.07) {
  b.add(new THREE.BoxGeometry(w + 0.03, h + 0.03, 0.04), m.bezel, [x, y, z], [0, rotY, 0], undefined, FLAT);
  const [px, pz] = rot(0, 0.021, x, z, rotY);
  b.add(new THREE.PlaneGeometry(w, h), m.screenOff, [px, y, pz], [0, rotY, 0], undefined, FLAT);
}

/** Luminária pendente em cúpula (café, reunião, recepção). */
export function domePendant(b: StaticBuilder, m: Mats, x: number, z: number, y = 2.3, r = 0.28) {
  b.add(new THREE.SphereGeometry(r, 24, 10, 0, Math.PI * 2, 0, Math.PI / 2), m.cord, [x, y, z], undefined, undefined, FLAT);
  b.add(new THREE.CircleGeometry(r * 0.92, 24), m.pendant, [x, y + 0.005, z], [Math.PI / 2, 0, 0], undefined, FLAT);
  b.add(new THREE.CylinderGeometry(0.004, 0.004, CEILING_H - y - r, 4), m.cord, [x, (CEILING_H + y + r) / 2, z], undefined, undefined, FLAT);
}

/** Luminária de piso em arco. */
export function floorLamp(b: StaticBuilder, m: Mats, x: number, z: number, rotY: number) {
  b.cyl(0.18, 0.2, 0.04, m.marble, x, 0.02, z, 20);
  b.cyl(0.015, 0.015, 1.7, m.chrome, x, 0.87, z, 6);
  const [hx, hz] = rot(0, 0.45, x, z, rotY);
  b.add(new THREE.BoxGeometry(0.02, 0.02, 0.9), m.chrome, [(x + hx) / 2, 1.72, (z + hz) / 2], [0, rotY, 0], undefined, FLAT);
  b.add(new THREE.SphereGeometry(0.16, 16, 8, 0, Math.PI * 2, 0, Math.PI / 2), m.chrome, [hx, 1.6, hz], undefined, undefined, FLAT);
  b.add(new THREE.CircleGeometry(0.15, 16), m.pendant, [hx, 1.6, hz], [Math.PI / 2, 0, 0], undefined, FLAT);
}

/** Cabine telefônica/acústica de vidro com feltro e banqueta (salas comerciais). */
export function phoneBooth(b: StaticBuilder, m: Mats, x: number, z: number, rotY: number) {
  const P = (lx: number, lz: number) => rot(lx, lz, x, z, rotY);
  { const [bx, bz] = P(0, -0.52); b.add(new THREE.BoxGeometry(1.1, 2.25, 0.06), m.fabricSage, [bx, 1.125, bz], [0, rotY, 0]); }
  for (const s of [-1, 1]) { const [sx, sz] = P(s * 0.52, 0); b.add(new THREE.BoxGeometry(0.06, 2.25, 1.1), m.fabricSage, [sx, 1.125, sz], [0, rotY, 0]); }
  b.add(new THREE.BoxGeometry(1.1, 0.08, 1.1), m.frame, [x, 2.29, z], [0, rotY, 0]);
  { const [gx, gz] = P(0, 0.53); b.add(new THREE.BoxGeometry(1.0, 2.2, 0.02), m.glass, [gx, 1.12, gz], [0, rotY, 0], undefined, FLAT); }
  { const [tx, tz] = P(0, -0.32); b.add(new THREE.BoxGeometry(0.8, 0.03, 0.34), m.oak, [tx, 1.02, tz], [0, rotY, 0]); }
  b.cyl(0.18, 0.18, 0.05, m.leather, x, 0.62, z, 16); b.cyl(0.02, 0.02, 0.6, m.chrome, x, 0.3, z, 6);
  b.add(new THREE.PlaneGeometry(0.8, 0.8), m.lightPanel, [x, 2.24, z], [Math.PI / 2, 0, 0], undefined, FLAT);
}

/** Quadro branco em parede/rodízio e mural de referências. */
export function whiteboard(b: StaticBuilder, m: Mats, x: number, z: number, rotY: number, w = 2.0, notes = 0) {
  b.add(new THREE.BoxGeometry(w + 0.04, 1.24, 0.03), m.steel, [x, 1.45, z], [0, rotY, 0], undefined, FLAT);
  const [px, pz] = rot(0, 0.017, x, z, rotY);
  b.add(new THREE.PlaneGeometry(w, 1.2), m.white, [px, 1.45, pz], [0, rotY, 0], undefined, FLAT);
  const colors = [m.brandMatte, m.fabricWarm, m.fabricSage, m.bookC, m.bookA];
  for (let i = 0; i < notes; i++) {
    const [nx, nz] = rot(-w / 2 + 0.2 + (i % 6) * (w - 0.3) / 6, 0.02, x, z, rotY);
    b.add(new THREE.PlaneGeometry(0.16, 0.16), colors[i % colors.length], [nx, 1.85 - Math.floor(i / 6) * 0.26, nz], [0, rotY, 0], undefined, FLAT);
  }
}

/** Arquivo/armário baixo com portas. */
export function cabinet(b: StaticBuilder, m: Mats, x: number, z: number, rotY: number, w = 1.6, h = 1.1) {
  b.add(new THREE.BoxGeometry(w, h, 0.5), m.white, [x, h / 2, z], [0, rotY, 0]);
  const [tx, tz] = rot(0, 0, x, z, rotY); b.add(new THREE.BoxGeometry(w + 0.02, 0.025, 0.52), m.oak, [tx, h + 0.012, tz], [0, rotY, 0]);
  for (let i = 0; i < Math.round(w / 0.4); i++) { const [hx, hz] = rot(-w / 2 + 0.2 + i * 0.4, 0.255, x, z, rotY); b.add(new THREE.BoxGeometry(0.12, 0.012, 0.012), m.chrome, [hx, h - 0.12, hz], [0, rotY, 0], undefined, FLAT); }
}

/** Painéis acústicos de feltro na parede. */
export function acousticPanels(b: StaticBuilder, m: Mats, x: number, z: number, rotY: number, cols: number, rows = 2) {
  for (let i = 0; i < cols; i++) for (let j = 0; j < rows; j++) {
    const [px, pz] = rot(-((cols - 1) * 0.65) / 2 + i * 0.65, 0, x, z, rotY);
    b.add(new THREE.BoxGeometry(0.6, 0.6, 0.05), (i + j) % 3 ? m.acoustic : m.fabricBlue, [px, 1.4 + j * 0.65, pz], [0, rotY, 0], undefined, FLAT);
  }
}

export function serverRack(b: StaticBuilder, m: Mats, x: number, z: number, rotY: number) {
  b.add(new THREE.BoxGeometry(0.62, 2.1, 1.0), m.rack, [x, 1.05, z], [0, rotY, 0]);
  const [fx, fz] = rot(0, 0.505, x, z, rotY);
  for (let i = 0; i < 14; i++) b.add(new THREE.BoxGeometry(0.54, 0.09, 0.012), i % 4 === 3 ? m.blackMatte : m.graphite, [fx, 0.2 + i * 0.13, fz], [0, rotY, 0], undefined, FLAT);
  b.add(new THREE.BoxGeometry(0.6, 2.06, 0.012), m.glass, [rot(0, 0.52, x, z, rotY)[0], 1.05, rot(0, 0.52, x, z, rotY)[1]], [0, rotY, 0], undefined, FLAT);
}

/** Estúdio: ciclorama em L com curva, câmeras em tripé, softboxes, painéis de LED, tripés C, teleprompter e mesa de podcast. */
export function studioSet(b: StaticBuilder, m: Mats, cx: number, cz: number, w: number) {
  const back = cz - 3.2, h = 3.4, rad = 1.2;
  b.add(new THREE.BoxGeometry(w, h - rad, 0.08), m.cyclorama, [cx, rad + (h - rad) / 2, back]);
  b.add(new THREE.CylinderGeometry(rad, rad, w, 32, 1, true, Math.PI, Math.PI / 2), m.cyclorama, [cx, rad, back + rad], [0, 0, Math.PI / 2]);
  b.add(new THREE.BoxGeometry(w, 0.02, 3.4), m.cyclorama, [cx, 0.01, back + rad + 1.7], undefined, undefined, NOSHADOW);
  // Câmeras em tripé (uma com teleprompter)
  for (const [dx, dz, tele] of [[-1.8, 4.6, true], [1.6, 5.2, false]] as const) {
    const x = cx + dx, z = cz + dz;
    for (let i = 0; i < 3; i++) { const a = (i / 3) * Math.PI * 2; b.add(new THREE.CylinderGeometry(0.015, 0.02, 1.45, 6), m.frame, [x + Math.cos(a) * 0.28, 0.7, z + Math.sin(a) * 0.28], [Math.sin(a) * 0.2, 0, -Math.cos(a) * 0.2]); }
    b.add(new THREE.BoxGeometry(0.2, 0.2, 0.36), m.bezel, [x, 1.5, z]);
    b.add(new THREE.CylinderGeometry(0.07, 0.08, 0.24, 16), m.bezel, [x, 1.5, z - 0.3], [Math.PI / 2, 0, 0]);
    b.add(new THREE.BoxGeometry(0.16, 0.1, 0.02), m.screenOff, [x + 0.16, 1.62, z + 0.1], [0, 0.4, 0], undefined, FLAT);
    if (tele) { b.add(new THREE.BoxGeometry(0.5, 0.36, 0.02), m.glass, [x, 1.5, z - 0.52], [0.7, 0, 0], undefined, FLAT); b.add(new THREE.BoxGeometry(0.5, 0.02, 0.36), m.screenOff, [x, 1.33, z - 0.45], undefined, undefined, FLAT); }
  }
  // Softboxes e painéis de LED em tripés C
  for (const dx of [-3.4, 3.4]) {
    const x = cx + dx, z = cz + 1.8;
    b.add(new THREE.CylinderGeometry(0.02, 0.03, 2.3, 6), m.frame, [x, 1.15, z]);
    for (let i = 0; i < 3; i++) { const a = (i / 3) * Math.PI * 2; b.add(new THREE.BoxGeometry(0.03, 0.03, 0.5), m.frame, [x + Math.cos(a) * 0.2, 0.05, z + Math.sin(a) * 0.2], [0, -a + Math.PI / 2, 0], undefined, FLAT); }
    b.add(new THREE.BoxGeometry(1.0, 1.0, 0.4), m.blackMatte, [x, 2.45, z], [0.25, dx < 0 ? 0.6 : -0.6, 0]);
    b.add(new THREE.PlaneGeometry(0.92, 0.92), m.lightPanel, [x + (dx < 0 ? 0.12 : -0.12), 2.42, z - 0.2], [0.25, dx < 0 ? 0.6 + Math.PI : -0.6 + Math.PI, 0], undefined, FLAT);
  }
  for (const dx of [-5.2, 5.2]) {
    const x = cx + dx, z = cz - 0.6;
    b.add(new THREE.CylinderGeometry(0.02, 0.025, 2.0, 6), m.frame, [x, 1.0, z]);
    b.add(new THREE.BoxGeometry(0.6, 0.4, 0.06), m.blackMatte, [x, 2.05, z], [0, dx < 0 ? 0.9 : -0.9, 0]);
    b.add(new THREE.PlaneGeometry(0.54, 0.34), m.lightPanel, [x + (dx < 0 ? 0.03 : -0.03), 2.05, z + 0.03], [0, dx < 0 ? 0.9 : -0.9, 0], undefined, FLAT);
  }
  // Mesa de podcast com microfones em braço articulado
  const px = cx + 0.2, pz = cz + 1.0;
  b.cyl(0.8, 0.8, 0.05, m.walnut, px, 0.74, pz, 32);
  b.cyl(0.1, 0.14, 0.72, m.blackMatte, px, 0.36, pz, 12);
  for (const a of [0.3, Math.PI - 0.3]) {
    const mx = px + Math.cos(a) * 0.5, mz = pz + Math.sin(a) * 0.4;
    b.add(new THREE.CylinderGeometry(0.008, 0.008, 0.36, 6), m.frame, [mx, 0.95, mz], [0, 0, 0.3]);
    b.add(new THREE.CapsuleGeometry(0.035, 0.1, 4, 8), m.blackMatte, [mx, 1.14, mz]);
    chair(b, m, px + Math.cos(a) * 1.15, pz + Math.sin(a) * 0.95, a + Math.PI / 2 + (a > 1 ? Math.PI : 0), m.leather, true);
  }
}

/** Ilha de edição: bancada com dois monitores grandes por posto, caixas de som e monitor de cor. */
export function editSuite(b: StaticBuilder, m: Mats, x: number, z: number, rotY: number, seats = 2) {
  const w = seats * 1.7;
  const P = (lx: number, lz: number) => rot(lx, lz, x, z, rotY);
  b.add(new THREE.BoxGeometry(w, 0.04, 0.9), m.blackMatte, [x, 0.74, z], [0, rotY, 0]);
  for (const s of [-1, 1]) { const [lx, lz] = P(s * (w / 2 - 0.05), 0); b.add(new THREE.BoxGeometry(0.05, 0.72, 0.86), m.frame, [lx, 0.36, lz], [0, rotY, 0]); }
  for (let i = 0; i < seats; i++) {
    const ox = -w / 2 + 0.85 + i * 1.7;
    for (const s of [-0.36, 0.36]) { const [mx, mz] = P(ox + s, 0.25); monitorFrame(b, m, mx, mz, rotY + Math.PI, 0.7, 0.4, 1.16); const [sx, sz] = P(ox + s, 0.235); b.add(new THREE.PlaneGeometry(0.7, 0.4), m.screenOff, [sx, 1.16, sz], [0, rotY + Math.PI, 0], undefined, FLAT); }
    for (const s of [-0.85, 0.85]) { const [kx, kz] = P(ox + s * 0.95, 0.3); b.add(new THREE.BoxGeometry(0.16, 0.26, 0.2), m.blackMatte, [kx, 0.89, kz], [0, rotY, 0]); }
    const [kx, kz] = P(ox, -0.1); b.add(new THREE.BoxGeometry(0.44, 0.015, 0.14), m.graphite, [kx, 0.768, kz], [0, rotY, 0], undefined, FLAT);
    const [cx, cz] = P(ox, -0.75); chair(b, m, cx, cz, rotY, m.fabric);
  }
}

/** Balcão de café: base ripada, tampo de mármore, máquina de espresso, moedor, xícaras, geladeira, prateleiras e bancos. */
export function coffeeBar(b: StaticBuilder, m: Mats, x: number, z: number, len = 4) {
  b.add(new THREE.BoxGeometry(len, 1.0, 0.7), m.slats, [x, 0.5, z]);
  b.add(new THREE.BoxGeometry(len + 0.08, 0.04, 0.78), m.marble, [x, 1.02, z]);
  const ex = x - len / 2 + 0.55;
  b.add(new THREE.BoxGeometry(0.55, 0.42, 0.42), m.chrome, [ex, 1.25, z - 0.12]);
  b.add(new THREE.BoxGeometry(0.5, 0.06, 0.38), m.blackMatte, [ex, 1.49, z - 0.12]);
  b.cyl(0.08, 0.06, 0.32, m.blackMatte, ex + 0.45, 1.2, z - 0.15, 14);
  for (let i = 0; i < 5; i++) b.cyl(0.04, 0.035, 0.07, m.ceramic, ex + 0.75 + i * 0.12, 1.075, z - 0.2, 12);
  b.add(new THREE.BoxGeometry(0.75, 2.0, 0.66), m.steel, [x + len / 2 + 0.45, 1.0, z - 0.02]);
  for (let i = 0; i < 2; i++) { b.add(new THREE.BoxGeometry(len, 0.03, 0.28), m.oak, [x, 1.75 + i * 0.42, z - 0.26]); for (let j = 0; j < 7; j++) b.cyl(0.05, 0.05, 0.16, j % 2 ? m.glass : m.ceramic, x - len / 2 + 0.3 + j * 0.5, 1.85 + i * 0.42, z - 0.26, 12); }
  for (let i = 0; i < 4; i++) {
    const sx = x - len / 2 + 0.7 + i * ((len - 1.2) / 3);
    b.cyl(0.19, 0.19, 0.04, m.oak, sx, 0.76, z + 0.75, 18);
    b.cyl(0.022, 0.022, 0.74, m.blackMatte, sx, 0.37, z + 0.75, 6);
    b.add(new THREE.TorusGeometry(0.16, 0.01, 6, 18), m.blackMatte, [sx, 0.28, z + 0.75], [Math.PI / 2, 0, 0], undefined, FLAT);
    domePendant(b, m, sx, z + 0.05, 2.25, 0.18);
  }
}

/** Balcão da recepção: linear, tampo de mármore, frente ripada com faixa de luz na cor da marca. */
export function receptionDesk(b: StaticBuilder, m: Mats, x: number, z: number) {
  const w = 5.2;
  b.add(new THREE.BoxGeometry(w, 1.08, 0.7), m.slats, [x, 0.54, z]);
  b.add(new THREE.BoxGeometry(w + 0.1, 0.05, 0.85), m.marble, [x, 1.105, z + 0.04]);
  b.add(new THREE.BoxGeometry(w - 0.2, 0.025, 0.02), m.brand, [x, 0.08, z + 0.36], undefined, undefined, FLAT);
  b.add(new THREE.BoxGeometry(w - 0.4, 0.04, 0.6), m.white, [x, 0.74, z - 0.62]);
  for (const sx of [-1.1, 1.1]) { monitorFrame(b, m, x + sx, z - 0.55, Math.PI, 0.55, 0.33, 1.06); chair(b, m, x + sx, z - 1.25, 0, m.leatherBlack); }
  b.cyl(0.1, 0.08, 0.3, m.ceramic, x + 2.2, 1.28, z + 0.1, 16); foliageBall(b, m, x + 2.2, 1.55, z + 0.1, 0.2, 5, 3);
}

/** Treliça quadrada (estrutura de palco) entre dois pontos alinhados a um eixo. */
function truss(b: StaticBuilder, m: Mats, from: [number, number, number], to: [number, number, number], size = 0.3) {
  const [x0, y0, z0] = from, [x1, y1, z1] = to;
  const len = Math.hypot(x1 - x0, y1 - y0, z1 - z0);
  const vertical = Math.abs(y1 - y0) > Math.abs(x1 - x0);
  const cx = (x0 + x1) / 2, cy = (y0 + y1) / 2, cz = (z0 + z1) / 2, h = size / 2;
  for (const [a, c] of [[-h, -h], [-h, h], [h, -h], [h, h]] as const) {
    if (vertical) b.add(new THREE.BoxGeometry(0.035, len, 0.035), m.steel, [cx + a, cy, cz + c], undefined, undefined, { cast: true, receive: false });
    else b.add(new THREE.BoxGeometry(len, 0.035, 0.035), m.steel, [cx, cy + a, cz + c], undefined, undefined, { cast: true, receive: false });
  }
  const rungs = Math.floor(len / 0.6);
  for (let i = 0; i <= rungs; i++) {
    const t = -len / 2 + (i * len) / Math.max(1, rungs);
    if (vertical) { b.box(size, 0.025, 0.025, m.steel, cx, cy + t, cz + h, 0, FLAT); b.box(size, 0.025, 0.025, m.steel, cx, cy + t, cz - h, 0, FLAT); }
    else { b.box(0.025, size, 0.025, m.steel, cx + t, cy, cz + h, 0, FLAT); b.box(0.025, size, 0.025, m.steel, cx + t, cy, cz - h, 0, FLAT); }
  }
}

/**
 * Palco de evento: praticável, treliça em pórtico, moving heads e line arrays emoldurando o painel da sala (o telão),
 * fileiras de cadeiras para a plateia e a mesa de operação de som e luz.
 */
export function eventStage(b: StaticBuilder, m: Mats, cx: number, zBack: number, seatRows: number[] = []) {
  const depth = 3.0, w = 10.4, top = 0.5;
  b.box(w, top, depth, m.blackMatte, cx, top / 2, zBack + depth / 2);
  b.box(w, 0.05, 0.03, m.brand, cx, top - 0.04, zBack + depth + 0.005, 0, FLAT);
  b.box(1.4, 0.25, 0.55, m.blackMatte, cx + w / 2 - 1.2, 0.125, zBack + depth + 0.28);
  const zt = zBack + 0.55, hx = 4.1, yTop = 3.95;
  truss(b, m, [cx - hx, top, zt], [cx - hx, yTop, zt]);
  truss(b, m, [cx + hx, top, zt], [cx + hx, yTop, zt]);
  truss(b, m, [cx - hx, yTop, zt], [cx + hx, yTop, zt]);
  for (let i = 0; i < 5; i++) {
    const x = cx - 3.2 + i * 1.6;
    b.box(0.34, 0.12, 0.24, m.blackMatte, x, yTop - 0.24, zt + 0.12, 0, FLAT);
    b.cyl(0.11, 0.13, 0.3, m.blackMatte, x, yTop - 0.48, zt + 0.12, 14, [0.45, 0, 0]);
  }
  for (const sx of [-1, 1]) for (let i = 0; i < 5; i++) b.add(new THREE.BoxGeometry(0.62, 0.2, 0.46), m.blackMatte, [cx + sx * (hx + 0.85), 3.6 - i * 0.22, zt + 0.35 + i * 0.03], [0.04 * i, 0, 0]);
  for (const sx of [-1, 1]) b.add(new THREE.BoxGeometry(0.7, 0.32, 0.45), m.blackMatte, [cx + sx * 1.6, top + 0.16, zBack + depth - 0.4], [-0.45, 0, 0]);
  // Plateia: fileiras de cadeiras empilháveis
  for (const z of seatRows) for (let i = 0; i < 9; i++) {
    const x = cx - 4 + i * 1.0;
    if (Math.abs(x - cx) < 0.6) continue;
    b.add(new THREE.BoxGeometry(0.46, 0.04, 0.44), m.fabricBlue, [x, 0.46, z]);
    b.add(new THREE.BoxGeometry(0.46, 0.4, 0.04), m.fabricBlue, [x, 0.7, z + 0.22], [0.1, 0, 0]);
    for (const sx of [-0.2, 0.2]) b.add(new THREE.BoxGeometry(0.02, 0.46, 0.4), m.chrome, [x + sx, 0.23, z], undefined, undefined, FLAT);
  }
}
