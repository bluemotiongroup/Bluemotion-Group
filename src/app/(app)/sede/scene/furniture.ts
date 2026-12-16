import * as THREE from "three";
import type { Mats, StaticBuilder } from "./common";

/**
 * Mobiliário da sede, todo estático (vai para o StaticBuilder). Medidas reais em metros.
 * Convenção de rotação: rotY é para onde a "frente" do móvel aponta, como nas mesas dos agentes.
 */

const rot = (x: number, z: number, cx: number, cz: number, a: number): [number, number] => {
  const c = Math.cos(a), s = Math.sin(a);
  return [cx + x * c + z * s, cz - x * s + z * c];
};

/** Mesa de trabalho para uma pessoa, com cadeira atrás e luminária pendente acima. */
export function workDesk(b: StaticBuilder, m: Mats, x: number, z: number, rotY: number, opts: { executive?: boolean } = {}) {
  const w = opts.executive ? 2.4 : 1.6, d = opts.executive ? 1.0 : 0.8;
  const top = opts.executive ? m.walnut : m.deskTop;
  b.add(new THREE.BoxGeometry(w, 0.05, d), top, [x, 0.75, z], [0, rotY, 0]);
  for (const sx of [-1, 1]) {
    const [lx, lz] = rot(sx * (w / 2 - 0.06), 0, x, z, rotY);
    b.add(new THREE.BoxGeometry(0.05, 0.73, d - 0.1), m.frame, [lx, 0.365, lz], [0, rotY, 0]);
  }
  if (opts.executive) {
    const [px, pz] = rot(0, d / 2 - 0.05, x, z, rotY);
    b.add(new THREE.BoxGeometry(w - 0.2, 0.55, 0.04), m.walnut, [px, 0.45, pz], [0, rotY, 0]);
  }
  // Teclado e mouse
  const [kx, kz] = rot(0, -0.12, x, z, rotY);
  b.add(new THREE.BoxGeometry(0.42, 0.015, 0.14), m.graphite, [kx, 0.785, kz], [0, rotY, 0], undefined, { cast: false, receive: true });
  const [mx, mz] = rot(0.32, -0.12, x, z, rotY);
  b.add(new THREE.BoxGeometry(0.06, 0.02, 0.1), m.graphite, [mx, 0.785, mz], [0, rotY, 0], undefined, { cast: false, receive: true });
  // Cadeira (assento, encosto, base)
  const [cx, cz] = rot(0, -0.8, x, z, rotY);
  chair(b, m, cx, cz, rotY);
  // Pendente
  b.add(new THREE.BoxGeometry(1.3, 0.04, 0.12), m.pendant, [x, 2.75, z], [0, rotY, 0], undefined, { cast: false, receive: false });
  b.add(new THREE.CylinderGeometry(0.004, 0.004, 0.45, 4), m.cord, [x, 2.98, z], undefined, undefined, { cast: false, receive: false });
}

export function chair(b: StaticBuilder, m: Mats, x: number, z: number, rotY: number, mat = m.fabric) {
  b.add(new THREE.BoxGeometry(0.5, 0.08, 0.48), mat, [x, 0.48, z], [0, rotY, 0]);
  const [bx, bz] = rot(0, -0.24, x, z, rotY);
  b.add(new THREE.BoxGeometry(0.48, 0.55, 0.06), mat, [bx, 0.8, bz], [0, rotY, 0]);
  b.add(new THREE.CylinderGeometry(0.03, 0.03, 0.4, 8), m.steel, [x, 0.25, z]);
  b.add(new THREE.CylinderGeometry(0.28, 0.28, 0.03, 16), m.steel, [x, 0.04, z]);
}

export function monitorFrame(b: StaticBuilder, m: Mats, x: number, z: number, rotY: number, w = 0.62, h = 0.38, y = 1.12) {
  // Moldura e pé (a tela emissiva é dinâmica, criada pelos agentes)
  b.add(new THREE.BoxGeometry(w + 0.04, h + 0.04, 0.03), m.bezel, [x, y, z], [0, rotY, 0]);
  b.add(new THREE.BoxGeometry(0.05, y - 0.78, 0.05), m.steel, [x, (y + 0.78) / 2 - 0.05, z], [0, rotY, 0]);
  b.add(new THREE.BoxGeometry(0.22, 0.015, 0.16), m.steel, [x, 0.785, z], [0, rotY, 0]);
}

export function plant(b: StaticBuilder, m: Mats, x: number, z: number, size = 1) {
  b.cyl(0.22 * size, 0.17 * size, 0.42 * size, m.pot, x, 0.21 * size, z, 18);
  const leaves: [number, number, number, number][] = [[0, 0.95, 0, 0.36], [0.16, 0.75, 0.08, 0.28], [-0.14, 0.8, -0.1, 0.3], [0.05, 1.18, -0.06, 0.26], [-0.08, 0.62, 0.14, 0.24]];
  leaves.forEach(([lx, ly, lz, r], i) => b.add(new THREE.IcosahedronGeometry(r * size, 0), i % 2 ? m.leafLight : m.leaf, [x + lx * size, ly * size, z + lz * size], [i, i * 0.7, 0]));
}

export function tallPlant(b: StaticBuilder, m: Mats, x: number, z: number) {
  b.cyl(0.28, 0.24, 0.6, m.potDark, x, 0.3, z, 18);
  b.cyl(0.03, 0.04, 1.4, m.walnut, x, 1.2, z, 6);
  for (let i = 0; i < 7; i++) {
    const a = i * 0.9, r = 0.28 + (i % 3) * 0.06;
    b.add(new THREE.IcosahedronGeometry(r, 0), i % 2 ? m.leafLight : m.leaf, [x + Math.cos(a) * 0.3, 1.6 + (i % 4) * 0.22, z + Math.sin(a) * 0.3], [a, a, 0]);
  }
}

export function sofa(b: StaticBuilder, m: Mats, x: number, z: number, rotY: number, len = 2.2, mat = m.fabric) {
  b.add(new THREE.BoxGeometry(len, 0.42, 0.9), mat, [x, 0.25, z], [0, rotY, 0]);
  const [bx, bz] = rot(0, -0.38, x, z, rotY);
  b.add(new THREE.BoxGeometry(len, 0.5, 0.18), mat, [bx, 0.62, bz], [0, rotY, 0]);
  for (const s of [-1, 1]) {
    const [ax, az] = rot(s * (len / 2 - 0.09), 0, x, z, rotY);
    b.add(new THREE.BoxGeometry(0.18, 0.62, 0.9), mat, [ax, 0.33, az], [0, rotY, 0]);
  }
}

export function coffeeTable(b: StaticBuilder, m: Mats, x: number, z: number, r = 0.55) {
  b.cyl(r, r, 0.05, m.oak, x, 0.42, z, 28);
  b.cyl(0.05, 0.05, 0.4, m.frame, x, 0.2, z, 8);
  b.cyl(0.3, 0.3, 0.02, m.frame, x, 0.01, z, 16);
}

export function meetingTable(b: StaticBuilder, m: Mats, x: number, z: number, len: number, rotY = 0, seats = 8) {
  b.add(new THREE.BoxGeometry(len, 0.06, 1.5), m.walnut, [x, 0.75, z], [0, rotY, 0]);
  b.add(new THREE.BoxGeometry(len * 0.55, 0.7, 0.5), m.frame, [x, 0.38, z], [0, rotY, 0]);
  const per = Math.ceil(seats / 2);
  for (let i = 0; i < per; i++) {
    const off = -len / 2 + (len / per) * (i + 0.5);
    for (const s of [-1, 1]) {
      const [cx, cz] = rot(off, s * 1.05, x, z, rotY);
      chair(b, m, cx, cz, rotY + (s > 0 ? Math.PI : 0), m.fabricBlue);
    }
  }
}

export function bookshelf(b: StaticBuilder, m: Mats, x: number, z: number, rotY: number, w = 1.8) {
  b.add(new THREE.BoxGeometry(w, 2.0, 0.36), m.oak, [x, 1.0, z], [0, rotY, 0]);
  for (let i = 0; i < 4; i++) {
    const [px, pz] = rot(0, 0.02, x, z, rotY);
    b.add(new THREE.BoxGeometry(w - 0.1, 0.36, 0.3), i % 2 ? m.graphite : m.white, [px, 0.3 + i * 0.48, pz], [0, rotY, 0], [0.5 + (i % 3) * 0.15, 1, 1]);
  }
}

export function serverRack(b: StaticBuilder, m: Mats, x: number, z: number, rotY: number) {
  b.add(new THREE.BoxGeometry(0.7, 2.1, 1.0), m.rack, [x, 1.05, z], [0, rotY, 0]);
  const [fx, fz] = rot(0, 0.51, x, z, rotY);
  for (let i = 0; i < 9; i++) b.add(new THREE.BoxGeometry(0.6, 0.12, 0.01), m.graphite, [fx, 0.3 + i * 0.2, fz], [0, rotY, 0], undefined, { cast: false, receive: false });
}

/** Estúdio: fundo infinito (ciclorama) em L com a curva, câmeras em tripé, luzes com softbox e mesa de podcast. */
export function studioSet(b: StaticBuilder, m: Mats, cx: number, cz: number, w: number) {
  const back = cz - 3.2, h = 3.0, rad = 1.2;
  b.add(new THREE.BoxGeometry(w, h - rad, 0.08), m.cyclorama, [cx, rad + (h - rad) / 2, back], [0, 0, 0]);
  b.add(new THREE.CylinderGeometry(rad, rad, w, 24, 1, true, Math.PI, Math.PI / 2), m.cyclorama, [cx, rad, back + rad], [0, 0, Math.PI / 2]);
  b.add(new THREE.BoxGeometry(w, 0.02, 3.4), m.cyclorama, [cx, 0.01, back + rad + 1.7], undefined, undefined, { cast: false, receive: true });
  // Câmeras em tripé, de frente para o fundo
  for (const [dx, dz] of [[-1.8, 4.6], [1.6, 5.2]] as const) {
    const x = cx + dx, z = cz + dz;
    for (let i = 0; i < 3; i++) {
      const a = (i / 3) * Math.PI * 2;
      b.add(new THREE.CylinderGeometry(0.015, 0.02, 1.45, 6), m.frame, [x + Math.cos(a) * 0.28, 0.7, z + Math.sin(a) * 0.28], [Math.sin(a) * 0.2, 0, -Math.cos(a) * 0.2]);
    }
    b.add(new THREE.BoxGeometry(0.22, 0.2, 0.36), m.bezel, [x, 1.5, z], [0, 0, 0]);
    b.add(new THREE.CylinderGeometry(0.07, 0.08, 0.22, 16), m.bezel, [x, 1.5, z - 0.28], [Math.PI / 2, 0, 0]);
  }
  // Luzes de estúdio (softbox)
  for (const dx of [-3.2, 3.2]) {
    const x = cx + dx, z = cz + 1.8;
    b.add(new THREE.CylinderGeometry(0.02, 0.03, 2.2, 6), m.frame, [x, 1.1, z]);
    b.add(new THREE.BoxGeometry(0.9, 0.9, 0.35), m.graphite, [x, 2.35, z], [0.25, dx < 0 ? 0.6 : -0.6, 0]);
    b.add(new THREE.PlaneGeometry(0.8, 0.8), m.lightPanel, [x + (dx < 0 ? 0.11 : -0.11), 2.32, z - 0.18], [0.25, dx < 0 ? 0.6 + Math.PI : -0.6 + Math.PI, 0], undefined, { cast: false, receive: false });
  }
  // Mesa de podcast com microfones
  const px = cx + 0.2, pz = cz + 1.0;
  b.cyl(0.75, 0.75, 0.05, m.walnut, px, 0.74, pz, 28);
  b.cyl(0.08, 0.1, 0.72, m.frame, px, 0.36, pz, 10);
  for (const a of [0.3, Math.PI - 0.3]) {
    const mx = px + Math.cos(a) * 0.5, mz = pz + Math.sin(a) * 0.4;
    b.add(new THREE.CylinderGeometry(0.01, 0.01, 0.3, 6), m.frame, [mx, 0.92, mz]);
    b.add(new THREE.CapsuleGeometry(0.035, 0.08, 4, 8), m.bezel, [mx, 1.1, mz]);
    chair(b, m, px + Math.cos(a) * 1.1, pz + Math.sin(a) * 0.9, a + Math.PI / 2 + (a > 1 ? Math.PI : 0), m.leather);
  }
}

/** Balcão de café com bancos altos. */
export function coffeeBar(b: StaticBuilder, m: Mats, x: number, z: number, len = 4) {
  b.add(new THREE.BoxGeometry(len, 1.05, 0.7), m.walnut, [x, 0.525, z]);
  b.add(new THREE.BoxGeometry(len + 0.1, 0.05, 0.8), m.white, [x, 1.07, z]);
  b.add(new THREE.BoxGeometry(0.4, 0.45, 0.35), m.graphite, [x - len / 2 + 0.5, 1.32, z - 0.1]); // máquina de café
  for (let i = 0; i < 4; i++) {
    const sx = x - len / 2 + 0.7 + i * ((len - 1.2) / 3);
    b.cyl(0.2, 0.2, 0.05, m.leather, sx, 0.78, z + 0.75, 16);
    b.cyl(0.025, 0.025, 0.76, m.steel, sx, 0.38, z + 0.75, 6);
  }
}

/** Balcão da recepção (curvo, com faixa de luz na cor da marca). */
export function receptionDesk(b: StaticBuilder, m: Mats, x: number, z: number) {
  // Balcão curvo em arco (frente para a entrada, ao sul), montado em segmentos: corpo branco, tampo de nogueira e friso azul.
  const R = 2.5, span = Math.PI * 0.62, N = 18, seg = (R * span) / N;
  for (let i = 0; i < N; i++) {
    const a = -span / 2 + (i + 0.5) * (span / N);
    const px = x + Math.sin(a) * R, pz = z + Math.cos(a) * R;
    b.add(new THREE.BoxGeometry(seg * 1.04, 1.08, 0.5), m.white, [px, 0.54, pz], [0, a, 0]);
    b.add(new THREE.BoxGeometry(seg * 1.06, 0.05, 0.66), m.walnut, [x + Math.sin(a) * (R - 0.05), 1.1, z + Math.cos(a) * (R - 0.05)], [0, a, 0]);
    b.add(new THREE.BoxGeometry(seg * 1.05, 0.05, 0.02), m.brand, [x + Math.sin(a) * (R + 0.26), 0.22, z + Math.cos(a) * (R + 0.26)], [0, a, 0], undefined, { cast: false, receive: false });
  }
  // Área de trabalho interna, mais baixa
  b.add(new THREE.BoxGeometry(2.2, 0.04, 0.6), m.white, [x, 0.74, z + R - 0.62], [0, 0, 0]);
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
    if (vertical) { b.box(size, 0.025, 0.025, m.steel, cx, cy + t, cz + h, 0, { cast: false, receive: false }); b.box(size, 0.025, 0.025, m.steel, cx, cy + t, cz - h, 0, { cast: false, receive: false }); }
    else { b.box(0.025, size, 0.025, m.steel, cx + t, cy, cz + h, 0, { cast: false, receive: false }); b.box(0.025, size, 0.025, m.steel, cx + t, cy, cz - h, 0, { cast: false, receive: false }); }
  }
}

/**
 * Palco de evento: praticável, treliça em pórtico, moving heads e line arrays (desligados) emoldurando o painel da sala,
 * que vira o telão de LED do palco. As mesas dos agentes de Eventos e Mídia ficam de frente, como uma mesa de operação.
 */
export function eventStage(b: StaticBuilder, m: Mats, cx: number, zBack: number) {
  const depth = 3.0, w = 10.4, top = 0.5;
  b.box(w, top, depth, m.graphite, cx, top / 2, zBack + depth / 2);
  b.box(w, 0.05, 0.03, m.brand, cx, top - 0.04, zBack + depth + 0.005, 0, { cast: false, receive: false });
  b.box(1.4, 0.25, 0.55, m.graphite, cx + w / 2 - 1.2, 0.125, zBack + depth + 0.28);
  // Pórtico de treliça
  const zt = zBack + 0.55, hx = 4.1, yTop = 4.15;
  truss(b, m, [cx - hx, top, zt], [cx - hx, yTop, zt]);
  truss(b, m, [cx + hx, top, zt], [cx + hx, yTop, zt]);
  truss(b, m, [cx - hx, yTop, zt], [cx + hx, yTop, zt]);
  // Moving heads pendurados na treliça
  for (let i = 0; i < 5; i++) {
    const x = cx - 3.2 + i * 1.6;
    b.box(0.34, 0.12, 0.24, m.graphite, x, yTop - 0.24, zt + 0.12, 0, { cast: false, receive: false });
    b.cyl(0.11, 0.13, 0.3, m.graphite, x, yTop - 0.48, zt + 0.12, 14, [0.45, 0, 0]);
  }
  // Line arrays nas laterais, em leve curva
  for (const sx of [-1, 1]) for (let i = 0; i < 5; i++) {
    b.add(new THREE.BoxGeometry(0.62, 0.2, 0.46), m.graphite, [cx + sx * (hx + 0.85), 3.75 - i * 0.22, zt + 0.35 + i * 0.03], [0.04 * i, 0, 0]);
  }
  // Retornos de palco
  for (const sx of [-1, 1]) b.add(new THREE.BoxGeometry(0.7, 0.32, 0.45), m.graphite, [cx + sx * 1.6, top + 0.16, zBack + depth - 0.4], [-0.45, 0, 0]);
}
