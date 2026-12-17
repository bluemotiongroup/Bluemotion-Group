import * as THREE from "three";
import { BUILDING, CEILING_H, ROOF_H, ZONES, computeWalls, type Desk, type ZoneKey } from "@/lib/hq-layout";
import { StaticBuilder, textSprite, logoPlateTexture, type Mats } from "./common";
import {
  acousticPanels, armchair, art, bookshelf, cabinet, chair, coffeeBar, coffeeTable, credenza, domePendant, editSuite, eventStage, floorLamp,
  meetingTable, monitorFrame, phoneBooth, plant, receptionDesk, rug, serverRack, sofa, studioSet, tallPlant, wallScreen, whiteboard, workDesk,
} from "./furniture";

/**
 * O pavilhão da agência (embasamento comercial da torre do empreendimento, de frente para a Faria Lima):
 * pele de vidro do piso ao forro com montantes finos e brises verticais de alumínio por fora, platibanda,
 * marquise com forro de madeira e letreiro, pé-direito de 4,2 m com forro em todas as salas (ripado de madeira,
 * branco acústico com rasgos de luz, ou preto aberto no estúdio e no palco), pilares de concreto embutidos
 * nas divisórias e os interiores de cada sala.
 * Os forros ficam num grupo à parte: a cena os esconde quando a câmera sobe acima do telhado (vista em corte).
 */

export type RoomLight = { x: number; y: number; z: number; zone: ZoneKey | "corredor"; power: number; warm: boolean };

const FACADE_TOP = 4.7;
/** rotY para um móvel em (x,z) ficar de frente para (tx,tz). */
const face = (x: number, z: number, tx: number, tz: number) => Math.atan2(tx - x, tz - z); // vidro do piso até aqui; acima, a platibanda
const FLAT = { cast: false, receive: false };
const NOSHADOW = { cast: false, receive: true };

export function buildArchitecture(m: Mats, desks: Desk[], plannedKeys: Set<string>) {
  const b = new StaticBuilder();
  const cb = new StaticBuilder(); // forros, luminárias embutidas (escondidos na vista de cima)
  const dynamic = new THREE.Group();
  const B = BUILDING;
  const lights: RoomLight[] = [];
  const night: { mat: THREE.MeshStandardMaterial; max: number }[] = [];

  // ——— Pisos ———
  const floor = (x0: number, x1: number, z0: number, z1: number, mat: THREE.Material, y = 0.005) =>
    b.add(new THREE.PlaneGeometry(x1 - x0, z1 - z0), mat, [(x0 + x1) / 2, y, (z0 + z1) / 2], [-Math.PI / 2, 0, 0], undefined, NOSHADOW);
  floor(B.x0, B.x1, -8, -5, m.corridor); floor(B.x0, B.x1, 7, 10, m.corridor);
  floor(B.x0, -33, -5, 7, m.corridor); floor(33, B.x1, -5, 7, m.corridor);
  const floorMat: Record<ZoneKey, THREE.Material> = {
    recepcao: m.concrete, convivencia: m.wood, reunioes: m.carpetCharcoal, operacoes: m.carpetGray,
    comercial: m.carpetGray, atendimento: m.carpetGray, marketing: m.wood, criacao: m.concreteRaw, financeiro: m.carpetCharcoal,
    estudio: m.studioFloor, eventos: m.studioFloor, tecnologia: m.carpetCharcoal, diretoria: m.walnutFloor,
  };
  for (const z of ZONES) floor(z.x0, z.x1, z.z0, z.z1, floorMat[z.key], 0.008);
  // Anel da marca no piso da recepção
  b.add(new THREE.RingGeometry(2.4, 2.5, 96), m.brand, [0, 0.012, 19.8], [-Math.PI / 2, 0, 0], undefined, FLAT);

  // ——— Paredes internas e fachada ———
  const segAngle = (x0: number, z0: number, x1: number, z1: number) => Math.atan2(x1 - x0, z1 - z0) - Math.PI / 2;
  for (const w of computeWalls()) {
    const len = Math.hypot(w.x1 - w.x0, w.z1 - w.z0);
    const ang = segAngle(w.x0, w.z0, w.x1, w.z1);
    const mx = (w.x0 + w.x1) / 2, mz = (w.z0 + w.z1) / 2;
    if (w.kind === "facade") { facadeSegment(w.x0, w.z0, w.x1, w.z1); continue; }
    if (w.kind === "solid") { b.add(new THREE.BoxGeometry(len, CEILING_H, 0.18), m.wallSolid, [mx, CEILING_H / 2, mz], [0, ang, 0]); continue; }
    // Recepção: as duas paredes do fundo, dos lados do telão, são painéis ripados de madeira
    if (Math.abs(w.z0 - 10) < 0.01 && Math.abs(w.z1 - 10) < 0.01 && Math.min(w.x0, w.x1) >= -14 && Math.max(w.x0, w.x1) <= 14) {
      b.add(new THREE.BoxGeometry(len, CEILING_H, 0.16), m.slats, [mx, CEILING_H / 2, mz], [0, ang, 0]);
      continue;
    }
    b.add(new THREE.BoxGeometry(len, CEILING_H - 0.1, 0.02), m.glass, [mx, CEILING_H / 2, mz], [0, ang, 0], undefined, FLAT);
    b.add(new THREE.BoxGeometry(len, 0.08, 0.07), m.frame, [mx, 0.04, mz], [0, ang, 0], undefined, FLAT);
    b.add(new THREE.BoxGeometry(len, 0.07, 0.07), m.frame, [mx, CEILING_H - 0.035, mz], [0, ang, 0], undefined, FLAT);
    const count = Math.max(1, Math.round(len / 1.2));
    for (let i = 0; i <= count; i++) {
      const t = i / count;
      b.add(new THREE.BoxGeometry(0.045, CEILING_H, 0.075), m.frame, [w.x0 + (w.x1 - w.x0) * t, CEILING_H / 2, w.z0 + (w.z1 - w.z0) * t], [0, ang, 0], undefined, FLAT);
    }
    // faixa de vidro jateado na altura dos olhos (segurança e privacidade)
    b.add(new THREE.BoxGeometry(len, 0.12, 0.024), m.white, [mx, 1.35, mz], [0, ang, 0], undefined, FLAT);
  }

  /** Um trecho da fachada: vidro do piso ao forro com montantes a cada 1,5 m, travessa, brises por fora e platibanda. */
  function facadeSegment(x0: number, z0: number, x1: number, z1: number) {
    const len = Math.hypot(x1 - x0, z1 - z0), ang = segAngle(x0, z0, x1, z1);
    const mx = (x0 + x1) / 2, mz = (z0 + z1) / 2;
    const ux = (x1 - x0) / len, uz = (z1 - z0) / len;
    // normal para fora do prédio
    let nx = -uz, nz = ux; if ((mx + nx) ** 2 + (mz + nz) ** 2 < mx * mx + mz * mz) { nx = -nx; nz = -nz; }
    const back = Math.abs(z0 - B.z0) < 0.01 && Math.abs(z1 - B.z0) < 0.01;
    // Fundo do estúdio e do palco: vedação cega (painel composto de alumínio), sem janela
    const blindFrom = back ? Math.max(Math.min(x0, x1), B.x0) : 0, blindTo = back ? Math.min(Math.max(x0, x1), 2) : 0;
    const panels = Math.max(1, Math.round(len / 1.5));
    for (let i = 0; i < panels; i++) {
      const t0 = i / panels, t1 = (i + 1) / panels, tm = (t0 + t1) / 2;
      const px = x0 + (x1 - x0) * tm, pz = z0 + (z1 - z0) * tm, pw = len / panels;
      const blind = back && px > blindFrom && px < blindTo;
      if (blind) b.add(new THREE.BoxGeometry(pw, FACADE_TOP, 0.12), m.graphite, [px, FACADE_TOP / 2, pz], [0, ang, 0]);
      else b.add(new THREE.BoxGeometry(pw, FACADE_TOP - 0.06, 0.024), m.facadeGlass, [px, FACADE_TOP / 2, pz], [0, ang, 0], undefined, FLAT);
    }
    for (let i = 0; i <= panels; i++) {
      const t = i / panels, px = x0 + (x1 - x0) * t, pz = z0 + (z1 - z0) * t;
      b.add(new THREE.BoxGeometry(0.05, FACADE_TOP, 0.14), m.frame, [px, FACADE_TOP / 2, pz], [0, ang, 0], undefined, FLAT);
      // brise vertical de alumínio, afastado da pele de vidro
      b.add(new THREE.BoxGeometry(0.07, ROOF_H, 0.5), m.alu, [px + nx * 0.45, ROOF_H / 2, pz + nz * 0.45], [0, ang, 0], undefined, { cast: true, receive: true });
    }
    b.add(new THREE.BoxGeometry(len, 0.06, 0.12), m.frame, [mx, 3.2, mz], [0, ang, 0], undefined, FLAT);
    b.add(new THREE.BoxGeometry(len, 0.06, 0.16), m.frame, [mx, 0.03, mz], [0, ang, 0], undefined, FLAT);
    b.add(new THREE.BoxGeometry(len + 0.04, ROOF_H - FACADE_TOP, 0.34), m.alu, [mx + nx * 0.1, (FACADE_TOP + ROOF_H) / 2, mz + nz * 0.1], [0, ang, 0]);
    b.add(new THREE.BoxGeometry(len + 0.6, 0.06, 1.1), m.frame, [mx + nx * 0.35, ROOF_H + 0.03, mz + nz * 0.35], [0, ang, 0]);
    void ux;
  }
  // Cantos da platibanda
  for (const [x, z] of [[B.x0, B.z0], [B.x1, B.z0], [B.x0, B.z1], [B.x1, B.z1]] as const) b.box(0.6, ROOF_H, 0.6, m.white, x + Math.sign(x) * 0.2, ROOF_H / 2, z + Math.sign(z) * 0.2);

  // ——— Entrada: marquise com forro ripado, letreiro e portas automáticas ———
  {
    const zf = B.z1, w = 13, d = 6.2;
    b.box(w, 0.34, d, m.white, 0, 4.52, zf + d / 2);
    cb.add(new THREE.PlaneGeometry(w - 0.3, d - 0.3), m.slats, [0, 4.345, zf + d / 2], [Math.PI / 2, 0, 0], undefined, FLAT);
    b.box(w + 0.04, 0.06, 0.06, m.brand, 0, 4.36, zf + d + 0.01, 0, FLAT);
    for (const sx of [-1, 1]) b.cyl(0.09, 0.09, 4.35, m.frame, sx * (w / 2 - 0.5), 2.17, zf + d - 0.5, 14);
    for (let i = 0; i < 6; i++) b.add(new THREE.CircleGeometry(0.08, 16), m.lightStrip, [-5 + i * 2, 4.335, zf + d / 2], [Math.PI / 2, 0, 0], undefined, FLAT);
    // letreiro na platibanda, sobre a marquise (acende à noite)
    // Letreiro luminoso: a logo oficial (wordmark branco) numa placa escura da marca
    const signMat = new THREE.MeshStandardMaterial({ map: logoPlateTexture(1600, 400, { pad: 46, radius: 22, glow: true }), transparent: true, emissive: new THREE.Color("#FFFFFF"), emissiveIntensity: 0.12, roughness: 0.35 });
    signMat.emissiveMap = signMat.map; night.push({ mat: signMat, max: 1.0 });
    const sign = new THREE.Mesh(new THREE.PlaneGeometry(6.6, 1.65), signMat);
    sign.position.set(0, 5.05, zf + 0.29); dynamic.add(sign);
    lights.push({ x: 0, y: 4.0, z: zf + 3, zone: "recepcao", power: 0.5, warm: true });
  }
  const entryDoors: THREE.Mesh[] = [];
  for (const sx of [-1.5, 1.5]) {
    const leaf = new THREE.Mesh(new THREE.BoxGeometry(2.9, 3.18, 0.025), m.facadeGlass);
    leaf.position.set(sx, 1.6, B.z1); leaf.userData.closedX = sx; dynamic.add(leaf); entryDoors.push(leaf);
    const rail = new THREE.Mesh(new THREE.BoxGeometry(2.9, 0.05, 0.04), m.frame); rail.position.set(0, -1.57, 0); leaf.add(rail);
    b.add(new THREE.BoxGeometry(0.06, 3.2, 0.1), m.frame, [sx * 2, 1.6, B.z1], undefined, undefined, FLAT);
  }
  b.add(new THREE.BoxGeometry(6, FACADE_TOP - 3.25, 0.024), m.facadeGlass, [0, (FACADE_TOP + 3.25) / 2, B.z1], undefined, undefined, FLAT);
  b.add(new THREE.BoxGeometry(6.1, 0.12, 0.16), m.frame, [0, 3.24, B.z1], undefined, undefined, FLAT);

  // ——— Pilares de concreto embutidos nas divisórias ———
  const cols: [number, number][] = [[-14, -8], [2, -8], [18, -8], [-17, -5], [-8, -5], [6, -5], [17, -5], [-17, 7], [-8, 7], [6, 7], [17, 7], [-14, 10], [14, 10], [26, 10], [-33, -5], [33, -5], [-33, 7], [33, 7]];
  for (const [x, z] of cols) b.cyl(0.3, 0.3, CEILING_H, m.concreteRaw, x, CEILING_H / 2, z, 24);

  // ——— Forros (por sala) com luminárias embutidas ———
  const ceilingKind: Record<ZoneKey, "slats" | "white" | "dark"> = {
    recepcao: "slats", diretoria: "slats", reunioes: "slats", convivencia: "slats",
    estudio: "dark", eventos: "dark", tecnologia: "dark",
    comercial: "white", atendimento: "white", marketing: "white", criacao: "white", financeiro: "white", operacoes: "white",
  };
  const ceil = (x0: number, x1: number, z0: number, z1: number, mat: THREE.Material) =>
    cb.add(new THREE.PlaneGeometry(x1 - x0, z1 - z0), mat, [(x0 + x1) / 2, CEILING_H, (z0 + z1) / 2], [Math.PI / 2, 0, 0], undefined, { cast: true, receive: false });
  const strip = (x0: number, x1: number, z: number, wdt = 0.07) => cb.add(new THREE.PlaneGeometry(x1 - x0, wdt), m.lightStrip, [(x0 + x1) / 2, CEILING_H - 0.012, z], [Math.PI / 2, 0, 0], undefined, FLAT);
  const downlight = (x: number, z: number, r = 0.08) => cb.add(new THREE.CircleGeometry(r, 18), m.lightStrip, [x, CEILING_H - 0.01, z], [Math.PI / 2, 0, 0], undefined, FLAT);
  for (const z of ZONES) {
    const kind = ceilingKind[z.key];
    ceil(z.x0, z.x1, z.z0, z.z1, kind === "slats" ? m.slats : kind === "dark" ? m.ceilingDark : m.ceiling);
    const w = z.x1 - z.x0, d = z.z1 - z.z0;
    if (kind === "white") { for (let zz = z.z0 + 1.6; zz < z.z1 - 1; zz += 2.6) strip(z.x0 + 1.2, z.x1 - 1.2, zz); }
    else if (kind === "slats") { for (let zz = z.z0 + 2; zz < z.z1 - 1; zz += 3.2) strip(z.x0 + 1.5, z.x1 - 1.5, zz, 0.05); for (let xx = z.x0 + 2; xx < z.x1 - 1; xx += 3) downlight(xx, z.z1 - 1.2); }
    else {
      // forro aberto preto com trilhos e spots
      for (let zz = z.z0 + 2.5; zz < z.z1 - 1; zz += 4) {
        cb.add(new THREE.BoxGeometry(w - 2, 0.04, 0.05), m.blackMatte, [(z.x0 + z.x1) / 2, CEILING_H - 0.3, zz], undefined, undefined, FLAT);
        for (let xx = z.x0 + 2; xx < z.x1 - 1.5; xx += 2.2) { cb.add(new THREE.CylinderGeometry(0.06, 0.07, 0.18, 12), m.blackMatte, [xx, CEILING_H - 0.42, zz], [0.5, 0, 0], undefined, FLAT); cb.add(new THREE.CircleGeometry(0.05, 12), m.lightStrip, [xx, CEILING_H - 0.51, zz + 0.05], [Math.PI / 2 - 0.5, 0, 0], undefined, FLAT); }
        cb.add(new THREE.CylinderGeometry(0.005, 0.005, 0.3, 4), m.blackMatte, [z.x0 + 1, CEILING_H - 0.15, zz], undefined, undefined, FLAT);
      }
      if (z.key === "tecnologia") cb.add(new THREE.PlaneGeometry(w - 1, 0.05), m.brand, [(z.x0 + z.x1) / 2, CEILING_H - 0.02, z.z1 - 0.6], [Math.PI / 2, 0, 0], undefined, FLAT);
    }
    // fontes de luz para o rig da cena: uma por ~70 m², quentes nos ambientes de estar
    const n = Math.max(1, Math.round((w * d) / 110));
    for (let i = 0; i < n; i++) lights.push({ x: z.x0 + (w * (i + 0.5)) / n, y: CEILING_H - 0.5, z: (z.z0 + z.z1) / 2, zone: z.key, power: Math.min(1.4, (w * d) / (n * 120)), warm: kind === "slats" });
  }
  // corredores: forro branco com downlights
  ceil(B.x0, B.x1, -8, -5, m.ceiling); ceil(B.x0, B.x1, 7, 10, m.ceiling); ceil(B.x0, -33, -5, 7, m.ceiling); ceil(33, B.x1, -5, 7, m.ceiling);
  for (let x = B.x0 + 1.5; x < B.x1; x += 3) { downlight(x, -6.5); downlight(x, 8.5); }
  for (let z = -3.5; z < 6; z += 3) { downlight(-34.5, z); downlight(34.5, z); }
  for (const x of [-24, 0, 24]) { lights.push({ x, y: CEILING_H - 0.5, z: -6.5, zone: "corredor", power: 0.5, warm: false }); lights.push({ x, y: CEILING_H - 0.5, z: 8.5, zone: "corredor", power: 0.5, warm: false }); }

  // ——— Mesas dos agentes (as vagas planejadas também têm mesa, reservada) ———
  for (const d of desks) {
    const exec = d.agentKey === "jarvis";
    workDesk(b, m, d.x, d.z, d.rotY, { executive: exec, pendant: d.zone !== "estudio" && d.zone !== "eventos" });
    const fx = Math.sin(d.rotY), fz = Math.cos(d.rotY);
    monitorFrame(b, m, d.x + fx * 0.22, d.z + fz * 0.22, d.rotY + Math.PI, exec ? 0.9 : 0.62, exec ? 0.5 : 0.38);
    if (plannedKeys.has(d.agentKey)) {
      const tag = textSprite("Vaga planejada", { height: 0.3, bg: "rgba(255,255,255,0.85)", color: "#7A8399" });
      tag.position.set(d.x, 1.35, d.z); tag.userData.plannedTag = true; dynamic.add(tag);
    }
  }

  // ——— Molduras dos painéis (as telas são dinâmicas) ———
  for (const z of ZONES) {
    const p = z.panel, fx = Math.sin(p.rotY), fz = Math.cos(p.rotY);
    b.add(new THREE.BoxGeometry(p.w + 0.12, p.h + 0.12, 0.07), m.bezel, [p.x - fx * 0.05, p.y, p.z - fz * 0.05], [0, p.rotY, 0]);
  }

  // ——— Interiores ———
  // Recepção executiva e sala de espera
  receptionDesk(b, m, 0, 15.6);
  rug(b, m, 0, 22.6, 5.4, 2.2, 0, m.carpetCharcoal);
  for (const sx of [-1, 1]) {
    const cx = sx * 9.2;
    rug(b, m, cx, 19.4, 5.0, 3.8, 0, m.rug);
    sofa(b, m, cx, 21.2, Math.PI, 2.6, m.fabricWarm);
    armchair(b, m, cx - 1.9, 18.3, face(cx - 1.9, 18.3, cx, 19.6), m.leather);
    armchair(b, m, cx + 1.9, 18.3, face(cx + 1.9, 18.3, cx, 19.6), m.leather);
    coffeeTable(b, m, cx, 19.6, 0.6);
    floorLamp(b, m, cx + sx * 2.4, 21.4, sx > 0 ? -Math.PI / 2 : Math.PI / 2);
    tallPlant(b, m, sx * 13.2, 23.2); tallPlant(b, m, sx * 13.2, 11.0);
    art(b, m, sx * 10, 2.1, 10.1, 0, 2.2, 1.5, sx > 0 ? 3 : 4);
    plant(b, m, sx * 5.6, 23.3, 1.1);
  }
  domePendant(b, m, -1.6, 15.6, 2.6, 0.34); domePendant(b, m, 1.6, 15.6, 2.6, 0.34);
  // Café e convivência
  coffeeBar(b, m, -30.4, 11.0, 5);
  b.box(4.6, 0.05, 1.1, m.oak, -21.5, 0.75, 13.6);
  for (const sx of [-1.9, 1.9]) b.box(0.08, 0.72, 0.9, m.blackMatte, -21.5 + sx, 0.37, 13.6);
  for (const s of [-1, 1]) b.box(4.4, 0.05, 0.4, m.oak, -21.5, 0.46, 13.6 + s * 0.85);
  for (let i = 0; i < 3; i++) domePendant(b, m, -23.1 + i * 1.6, 13.6, 2.35, 0.24);
  rug(b, m, -25.5, 19.8, 6.4, 4.2, 0, m.rugBlue);
  sofa(b, m, -25.5, 22.2, Math.PI, 3.0, m.fabric); sofa(b, m, -28.9, 19.8, Math.PI / 2, 2.4, m.fabricSage);
  armchair(b, m, -22.3, 18.6, face(-22.3, 18.6, -25.4, 19.8), m.fabricWarm); armchair(b, m, -22.3, 21.0, face(-22.3, 21.0, -25.4, 19.8), m.fabricWarm);
  coffeeTable(b, m, -25.4, 19.8, 0.7);
  bookshelf(b, m, -35.55, 15.6, Math.PI / 2, 2.4);
  floorLamp(b, m, -29.2, 22.4, Math.PI * 0.75);
  for (const [px, pz] of [[-15, 23.2], [-35, 23.2], [-15, 11.2], [-18.6, 23.2]] as const) tallPlant(b, m, px, pz);
  // Sala de reuniões executiva (vista para a avenida)
  meetingTable(b, m, 19.6, 17.0, 7.2, Math.PI / 2, 10);
  for (let i = 0; i < 3; i++) domePendant(b, m, 19.6, 14.6 + i * 2.4, 2.4, 0.3);
  credenza(b, m, 14.5, 17, Math.PI / 2, 2.6);
  plant(b, m, 15, 23.1); plant(b, m, 25, 23.1); plant(b, m, 15, 11.0);
  // Operações: arquivos, impressão e quadro
  for (let i = 0; i < 3; i++) cabinet(b, m, 28.2 + i * 2.2, 10.45, 0, 1.8);
  cabinet(b, m, 34.8, 23.4, Math.PI, 1.4, 1.0);
  b.box(0.8, 1.05, 0.65, m.white, 26.9, 0.52, 23.1); b.box(0.82, 0.12, 0.6, m.graphite, 26.9, 1.1, 23.1);
  whiteboard(b, m, 26.15, 17, Math.PI / 2, 2.2, 10);
  plant(b, m, 35, 11.2, 1.1);
  // Comercial: cabines telefônicas e plantas
  phoneBooth(b, m, -32.1, 2.4, Math.PI / 2); phoneBooth(b, m, -32.1, 4.9, Math.PI / 2);
  plant(b, m, -17.8, 6.2); tallPlant(b, m, -32.2, -4.2);
  // Atendimento
  plant(b, m, -16.2, 6.2); plant(b, m, -8.8, 6.2);
  whiteboard(b, m, -16.85, 1.0, Math.PI / 2, 1.6, 6);
  // Marketing: mural de campanhas, quadro e canto de conversa
  whiteboard(b, m, -7.85, 0.6, Math.PI / 2, 2.6, 18);
  armchair(b, m, 4.6, 5.4, face(4.6, 5.4, 3.3, 4.3), m.fabricSage); armchair(b, m, 4.6, 3.2, face(4.6, 3.2, 3.3, 4.3), m.fabricSage); coffeeTable(b, m, 3.3, 4.3, 0.4);
  tallPlant(b, m, -7.2, 6.2); plant(b, m, 5.2, -4.2);
  // Criação e design: mesa coletiva com monitores grandes, estante de materiais e mural
  b.box(5.6, 0.04, 1.9, m.oak, 11.5, 0.75, 1.4);
  for (const sx of [-2.6, 2.6]) b.box(0.06, 0.73, 1.7, m.blackMatte, 11.5 + sx, 0.365, 1.4);
  for (const sx of [-1.6, 0, 1.6]) {
    monitorFrame(b, m, 11.5 + sx, 0.9, 0, 0.9, 0.52, 1.2);
    b.add(new THREE.PlaneGeometry(0.9, 0.52), m.screenOff, [11.5 + sx, 1.2, 0.915], undefined, undefined, FLAT);
    chair(b, m, 11.5 + sx, 2.75, Math.PI);
  }
  bookshelf(b, m, 16.75, 2.2, -Math.PI / 2, 2.6);
  whiteboard(b, m, 6.15, 1.6, Math.PI / 2, 2.4, 14);
  for (const [px, pz] of [[7, 6.3], [16.2, 6.3]] as const) tallPlant(b, m, px, pz);
  pendantBarRow(11.5, 1.4, 4.4);
  // Financeiro: arquivos e aparador
  for (let i = 0; i < 3; i++) cabinet(b, m, 32.55, -2.6 + i * 2.0, -Math.PI / 2, 1.6);
  plant(b, m, 17.8, 6.2); plant(b, m, 32.2, 6.2);
  // Estúdio: set com ciclorama, ilha de edição e painéis acústicos
  studioSet(b, m, -26, -17, 12);
  editSuite(b, m, -14.65, -19.4, Math.PI / 2, 2);
  acousticPanels(b, m, -14.12, -19.4, -Math.PI / 2, 5, 2);
  rug(b, m, -15.6, -19.4, 1.8, 4.2, 0, m.carpetCharcoal);
  plant(b, m, -35, -9);
  // Eventos e Mídia LED: palco, plateia, cases de equipamento
  eventStage(b, m, -6, -23.95, [-12.4, -11.2]);
  for (let i = 0; i < 4; i++) for (let j = 0; j < 3; j++) b.box(1.0, 0.5, 0.4, i % 2 ? m.blackMatte : m.graphite, -13.2 + i * 1.05, 0.25 + j * 0.5, -20.6 + (i % 2) * 0.5);
  // Tecnologia e IA: sala de servidores envidraçada, piso elevado e telas
  const rackLeds: THREE.Mesh[] = [];
  for (let i = 0; i < 5; i++) {
    const z = -22.8 + i * 1.15;
    serverRack(b, m, 3.3, z, Math.PI / 2);
    const led = new THREE.Mesh(new THREE.BoxGeometry(0.01, 1.7, 0.06), new THREE.MeshStandardMaterial({ color: "#0F172A", emissive: new THREE.Color("#22D3EE"), emissiveIntensity: 0.15 }));
    led.position.set(3.83, 1.1, z + 0.3); dynamic.add(led); rackLeds.push(led);
  }
  for (const [x0, z0, x1, z1] of [[5.0, -24, 5.0, -17.4], [2, -17.4, 5.0, -17.4]] as const) {
    const len = Math.hypot(x1 - x0, z1 - z0), ang = segAngle(x0, z0, x1, z1);
    b.add(new THREE.BoxGeometry(len, CEILING_H - 0.1, 0.02), m.glass, [(x0 + x1) / 2, CEILING_H / 2, (z0 + z1) / 2], [0, ang, 0], undefined, FLAT);
    b.add(new THREE.BoxGeometry(len, 0.07, 0.07), m.frame, [(x0 + x1) / 2, CEILING_H - 0.035, (z0 + z1) / 2], [0, ang, 0], undefined, FLAT);
    b.add(new THREE.BoxGeometry(0.05, CEILING_H, 0.07), m.frame, [x1, CEILING_H / 2, z1], [0, ang, 0], undefined, FLAT);
  }
  wallScreen(b, m, 17.85, 2.0, -18, -Math.PI / 2, 2.4, 1.35);
  plant(b, m, 17.2, -9); plant(b, m, 6, -9);
  // Diretoria: sala de estar executiva, mesa redonda, estante, arte e tapete
  bookshelf(b, m, 18.35, -18, Math.PI / 2, 2.6);
  rug(b, m, 32.4, -11.8, 4.2, 3.6, 0, m.rug);
  sofa(b, m, 34.6, -11.8, -Math.PI / 2, 2.6, m.leather);
  armchair(b, m, 30.9, -10.2, face(30.9, -10.2, 32.8, -11.8), m.fabricWarm); armchair(b, m, 30.9, -13.4, face(30.9, -13.4, 32.8, -11.8), m.fabricWarm);
  coffeeTable(b, m, 32.8, -11.8, 0.55);
  floorLamp(b, m, 35.2, -9.2, Math.PI);
  b.cyl(0.65, 0.65, 0.05, m.walnut, 21.6, 0.74, -20.6, 32);
  b.cyl(0.08, 0.2, 0.72, m.blackMatte, 21.6, 0.36, -20.6, 12);
  for (let i = 0; i < 4; i++) { const a = (i / 4) * Math.PI * 2 + Math.PI / 4; chair(b, m, 21.6 + Math.cos(a) * 1.05, -20.6 + Math.sin(a) * 1.05, Math.atan2(-Math.cos(a), -Math.sin(a)), m.leatherBlack, true); }
  domePendant(b, m, 21.6, -20.6, 2.4, 0.4);
  credenza(b, m, 33.2, -23.5, 0, 2.6);
  tallPlant(b, m, 35.2, -23.2); tallPlant(b, m, 19, -9);
  // Corredores: floreiras junto à fachada e bancos
  for (const z of [-2.6, 3.6]) for (const sx of [-1, 1]) plant(b, m, sx * 35.55, z, 1.05);
  for (const [px, pz] of [[-34.8, -7.6], [34.8, -7.6], [-34.8, 9.6], [34.8, 9.6]] as const) plant(b, m, px, pz, 1.1);

  /** Fileira de pendentes lineares sobre a mesa coletiva da Criação. */
  function pendantBarRow(x: number, z: number, len: number) {
    b.add(new THREE.BoxGeometry(len, 0.05, 0.12), m.cord, [x, 2.55, z], undefined, undefined, FLAT);
    b.add(new THREE.BoxGeometry(len - 0.04, 0.012, 0.08), m.pendant, [x, 2.52, z], undefined, undefined, FLAT);
    for (const s of [-1, 1]) b.add(new THREE.CylinderGeometry(0.003, 0.003, CEILING_H - 2.55, 4), m.cord, [x + s * len * 0.42, (CEILING_H + 2.55) / 2, z], undefined, undefined, FLAT);
  }

  // ——— Placas com o nome das salas e alvos de clique (piso invisível de cada sala) ———
  const labels = new Map<ZoneKey, THREE.Sprite>();
  const floors: THREE.Mesh[] = [];
  const hitMat = new THREE.MeshBasicMaterial({ visible: false });
  for (const z of ZONES) {
    const s = textSprite(z.name, { height: z.key === "recepcao" || z.key === "diretoria" ? 0.95 : 0.78, bg: "rgba(255,255,255,0.9)", font: "display", weight: 600 });
    s.position.set((z.x0 + z.x1) / 2, ROOF_H + 0.6, (z.z0 + z.z1) / 2);
    dynamic.add(s); labels.set(z.key, s);
    const hit = new THREE.Mesh(new THREE.PlaneGeometry(z.x1 - z.x0, z.z1 - z.z0), hitMat);
    hit.rotation.x = -Math.PI / 2; hit.position.set((z.x0 + z.x1) / 2, 0.02, (z.z0 + z.z1) / 2);
    hit.userData.zone = z.key; dynamic.add(hit); floors.push(hit);
  }

  const group = b.build();
  const ceilings = cb.build();
  group.add(dynamic);
  return { group, ceilings, labels, floors, rackLeds, entryDoors, lights, night };
}
