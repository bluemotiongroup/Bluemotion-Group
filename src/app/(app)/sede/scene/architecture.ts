import * as THREE from "three";
import { BUILDING, WALL_H, ZONES, computeWalls, type Desk, type ZoneKey } from "@/lib/hq-layout";
import { StaticBuilder, textSprite, wordmarkTexture, type Mats } from "./common";
import { bookshelf, chair, coffeeBar, coffeeTable, meetingTable, monitorFrame, plant, receptionDesk, serverRack, sofa, studioSet, tallPlant, workDesk, eventStage } from "./furniture";

/**
 * Arquitetura da sede: pisos, paredes de vidro com caixilhos, fachada, entrada com marquise, praça externa
 * e o interior de cada sala. Tudo o que não se mexe vai para o StaticBuilder.
 * Devolve também os objetos que a cena precisa manipular (placas de nome, alvos de clique das salas,
 * LEDs dos servidores e material das paredes sólidas).
 */
export function buildArchitecture(m: Mats, desks: Desk[], plannedKeys: Set<string>) {
  const b = new StaticBuilder();
  const dynamic = new THREE.Group();
  const B = BUILDING;
  const cx = (B.x0 + B.x1) / 2, cz = (B.z0 + B.z1) / 2;

  // Terreno, praça de entrada e jardins
  b.add(new THREE.PlaneGeometry(260, 220), m.ground, [cx, -0.02, cz + 10], [-Math.PI / 2, 0, 0], undefined, { cast: false, receive: true });
  b.add(new THREE.PlaneGeometry(B.x1 - B.x0 + 16, 22), m.plaza, [cx, -0.01, B.z1 + 11], [-Math.PI / 2, 0, 0], undefined, { cast: false, receive: true });
  for (const sx of [-1, 1]) {
    b.box(18, 0.4, 7, m.lawn, sx * 20, 0.2, B.z1 + 12);
    for (let i = 0; i < 4; i++) tallPlant(b, m, sx * (13 + i * 4.5), B.z1 + 12);
  }
  // Laje do prédio
  b.box(B.x1 - B.x0 + 0.6, 0.3, B.z1 - B.z0 + 0.6, m.graphite, cx, -0.15, cz, 0, { cast: false, receive: true });

  // Pisos: corredores e salas
  const floor = (x0: number, x1: number, z0: number, z1: number, mat: THREE.Material, y = 0.005) =>
    b.add(new THREE.PlaneGeometry(x1 - x0, z1 - z0), mat, [(x0 + x1) / 2, y, (z0 + z1) / 2], [-Math.PI / 2, 0, 0], undefined, { cast: false, receive: true });
  floor(B.x0, B.x1, -8, -5, m.corridor); floor(B.x0, B.x1, 7, 10, m.corridor);
  floor(B.x0, -33, -5, 7, m.corridor); floor(33, B.x1, -5, 7, m.corridor);
  const floorMat: Record<ZoneKey, THREE.Material> = {
    recepcao: m.concrete, convivencia: m.wood, reunioes: m.carpetBlue, operacoes: m.carpetGray,
    comercial: m.carpetGray, atendimento: m.carpetGray, marketing: m.wood, criacao: m.concrete, financeiro: m.carpetGray,
    estudio: m.studioFloor, eventos: m.concrete, tecnologia: m.corridor, diretoria: m.wood,
  };
  for (const z of ZONES) floor(z.x0, z.x1, z.z0, z.z1, floorMat[z.key], 0.008);
  // Anel da marca no piso da recepção
  b.add(new THREE.RingGeometry(3.6, 3.75, 64), m.brand, [0, 0.012, 17.5], [-Math.PI / 2, 0, 0], undefined, { cast: false, receive: false });

  // Paredes internas (vidro com caixilho; o estúdio é de alvenaria) e fachada
  for (const w of computeWalls()) {
    const len = Math.hypot(w.x1 - w.x0, w.z1 - w.z0);
    const ang = Math.atan2(w.x1 - w.x0, w.z1 - w.z0) - Math.PI / 2; // largura do box ao longo do segmento
    const mx = (w.x0 + w.x1) / 2, mz = (w.z0 + w.z1) / 2;
    const h = w.kind === "facade" ? 3.8 : WALL_H;
    if (w.kind === "solid") {
      b.add(new THREE.BoxGeometry(len, h, 0.18), m.wallSolid, [mx, h / 2, mz], [0, ang, 0]);
      continue;
    }
    b.add(new THREE.BoxGeometry(len, h - 0.12, 0.03), m.glass, [mx, h / 2, mz], [0, ang, 0], undefined, { cast: false, receive: false });
    // Caixilhos: base, topo e montantes
    b.add(new THREE.BoxGeometry(len, 0.06, 0.08), m.frame, [mx, 0.03, mz], [0, ang, 0], undefined, { cast: false, receive: false });
    b.add(new THREE.BoxGeometry(len, 0.08, 0.08), m.frame, [mx, h - 0.04, mz], [0, ang, 0]);
    const step = w.kind === "facade" ? 3 : 2.4;
    const count = Math.max(1, Math.round(len / step));
    for (let i = 0; i <= count; i++) {
      const t = i / count;
      b.add(new THREE.BoxGeometry(0.06, h, 0.09), m.frame, [w.x0 + (w.x1 - w.x0) * t, h / 2, w.z0 + (w.z1 - w.z0) * t], [0, ang, 0]);
    }
  }
  // Coroamento da fachada e pilares
  const band = 0.35;
  for (const [x0, z0, x1, z1] of [[B.x0, B.z0, B.x1, B.z0], [B.x0, B.z1, B.x1, B.z1], [B.x0, B.z0, B.x0, B.z1], [B.x1, B.z0, B.x1, B.z1]] as const) {
    const len = Math.hypot(x1 - x0, z1 - z0), ang = Math.atan2(x1 - x0, z1 - z0) - Math.PI / 2;
    b.add(new THREE.BoxGeometry(len + 0.4, band, 0.4), m.white, [(x0 + x1) / 2, 3.8 + band / 2, (z0 + z1) / 2], [0, ang, 0]);
  }
  for (const x of [-24, -12, 12, 24]) for (const z of [-6.5, 8.5]) b.cyl(0.24, 0.24, 3.2, m.white, x, 1.6, z, 20);

  // Entrada: marquise, letreiro e portas de vidro
  b.box(10, 0.28, 5, m.white, 0, 3.6, B.z1 + 2.4);
  // Filete de luz azul só na borda da marquise (a face de baixo fica branca)
  b.box(10.12, 0.06, 0.06, m.brand, 0, 3.47, B.z1 + 4.92, 0, { cast: false, receive: false });
  for (const sx of [-5.03, 5.03]) b.box(0.06, 0.06, 5.0, m.brand, sx, 3.47, B.z1 + 2.4, 0, { cast: false, receive: false });
  for (const sx of [-4.6, 4.6]) b.cyl(0.12, 0.12, 3.5, m.frame, sx, 1.75, B.z1 + 4.6, 12);
  const sign = new THREE.Mesh(new THREE.PlaneGeometry(6.4, 1.6), new THREE.MeshBasicMaterial({ map: wordmarkTexture(false), transparent: true, depthWrite: false }));
  sign.position.set(0, 4.35, B.z1 + 0.25); dynamic.add(sign);
  // Portas automáticas de vidro: abrem quando alguém (ou a câmera) se aproxima da entrada
  const entryDoors: THREE.Mesh[] = [];
  for (const sx of [-1.5, 1.5]) {
    const leaf = new THREE.Mesh(new THREE.BoxGeometry(2.9, 3.2, 0.03), m.glass);
    leaf.position.set(sx, 1.6, B.z1); leaf.userData.closedX = sx; dynamic.add(leaf); entryDoors.push(leaf);
    b.add(new THREE.BoxGeometry(0.06, 3.2, 0.08), m.frame, [sx * 2, 1.6, B.z1]);
  }

  // Mesas dos agentes (as vagas planejadas também têm mesa, reservada)
  for (const d of desks) {
    workDesk(b, m, d.x, d.z, d.rotY, { executive: d.agentKey === "jarvis" });
    const fx = Math.sin(d.rotY), fz = Math.cos(d.rotY);
    monitorFrame(b, m, d.x + fx * 0.22, d.z + fz * 0.22, d.rotY + Math.PI, d.agentKey === "jarvis" ? 0.9 : 0.62, d.agentKey === "jarvis" ? 0.5 : 0.38);
    if (plannedKeys.has(d.agentKey)) {
      const tag = textSprite("Vaga planejada", { height: 0.3, bg: "rgba(255,255,255,0.85)", color: "#7A8399" });
      tag.position.set(d.x, 1.35, d.z); tag.userData.plannedTag = true; dynamic.add(tag);
    }
  }

  // Molduras dos painéis (as telas são dinâmicas)
  for (const z of ZONES) {
    const p = z.panel;
    const fx = Math.sin(p.rotY), fz = Math.cos(p.rotY);
    b.add(new THREE.BoxGeometry(p.w + 0.16, p.h + 0.16, 0.08), m.bezel, [p.x - fx * 0.05, p.y, p.z - fz * 0.05], [0, p.rotY, 0]);
  }

  // Interiores
  // Recepção
  receptionDesk(b, m, 0, 14.2);
  chair(b, m, -0.8, 13.0, 0); chair(b, m, 0.8, 13.0, 0);
  for (const sx of [-1, 1]) {
    sofa(b, m, sx * 9, 20.5, Math.PI, 2.6, m.fabricWarm);
    sofa(b, m, sx * 11.6, 18.2, sx > 0 ? -Math.PI / 2 : Math.PI / 2, 2.2, m.fabricWarm);
    coffeeTable(b, m, sx * 9, 18.3, 0.6);
    tallPlant(b, m, sx * 12.8, 22.6); tallPlant(b, m, sx * 6.2, 11.2);
  }
  // Convivência: café, sofás, estante e plantas
  coffeeBar(b, m, -30, 11.4, 5);
  sofa(b, m, -24, 20, Math.PI, 2.8, m.fabric); sofa(b, m, -24, 15.6, 0, 2.8, m.fabric);
  coffeeTable(b, m, -24, 17.8, 0.7);
  sofa(b, m, -31.5, 19.8, Math.PI / 2, 2.4, m.fabricBlue);
  coffeeTable(b, m, -29.6, 19.8, 0.45);
  bookshelf(b, m, -35.6, 15.5, Math.PI / 2, 2.4);
  for (const [px, pz] of [[-15, 23], [-35, 23], [-15, 11.2], [-20, 23]] as const) tallPlant(b, m, px, pz);
  for (let i = 0; i < 3; i++) { b.box(0.9, 0.75, 0.9, m.oak, -18 - i * 1.4, 0.375, 18.5 + (i % 2) * 1.2); }
  // Sala de reuniões
  meetingTable(b, m, 19.8, 17.4, 6.4, Math.PI / 2, 10);
  plant(b, m, 15, 23); plant(b, m, 25, 23); plant(b, m, 15, 11.2);
  // Operações: estantes de arquivo
  for (let i = 0; i < 3; i++) bookshelf(b, m, 28.5 + i * 2.2, 23.6, Math.PI, 2);
  // Comercial, Atendimento, Marketing, Financeiro: plantas nos cantos; Marketing com mural de campanhas
  for (const k of ["comercial", "atendimento", "marketing", "financeiro"] as ZoneKey[]) {
    const z = ZONES.find((zz) => zz.key === k)!;
    plant(b, m, z.x0 + 0.8, z.z1 - 0.8); plant(b, m, z.x1 - 0.8, z.z1 - 0.8);
  }
  for (let i = 0; i < 6; i++) {
    const colors = [m.brandMatte, m.fabricWarm, m.leafLight, m.studioNavy, m.oak, m.fabricBlue];
    b.box(0.03, 0.55, 0.8, colors[i], -7.9 + 0.02, 1.2 + (i % 2) * 0.7, -2 + Math.floor(i / 2) * 1.0, 0, { cast: false, receive: false });
  }
  // Criação e design: mesa coletiva com monitores grandes e quadro de referências
  b.box(5.2, 0.05, 1.8, m.deskTop, 11.5, 0.75, 1.2);
  for (const sx of [-1.5, 0, 1.5]) { monitorFrame(b, m, 11.5 + sx, 0.75, 0, 0.9, 0.52, 1.2); chair(b, m, 11.5 + sx, 2.6, Math.PI); }
  for (const sx of [-2.6, 2.6]) b.box(0.05, 0.73, 1.6, m.frame, 11.5 + sx, 0.365, 1.2);
  b.box(4.6, 1.6, 0.04, m.white, 11.5, 1.6, -4.85, 0, { cast: false, receive: true });
  for (let i = 0; i < 10; i++) {
    const colors = [m.brandMatte, m.fabricWarm, m.leafLight, m.oak, m.fabricBlue];
    b.box(0.5, 0.36, 0.02, colors[i % 5], 9.6 + (i % 5) * 0.95, 1.2 + Math.floor(i / 5) * 0.7, -4.82, 0, { cast: false, receive: false });
  }
  tallPlant(b, m, 16.2, 6.2); tallPlant(b, m, 6.8, 6.2);
  // Estúdio audiovisual
  studioSet(b, m, -26, -17, 12);
  for (const [px, pz] of [[-35, -9], [-15, -23]] as const) plant(b, m, px, pz);
  // Eventos e Mídia LED: palco com treliça, luz e som em volta do painel da sala (o "telão") e cases de equipamento
  eventStage(b, m, -6, -23.95);
  for (let i = 0; i < 4; i++) for (let j = 0; j < 3; j++) b.box(1.0, 0.5, 0.4, i % 2 ? m.graphite : m.frame, -12 + i * 1.15 + j * 0.2, 0.25 + j * 0.5, -12.5 + (i % 2) * 0.6);
  for (let i = 0; i < 3; i++) b.box(1.2, 0.9, 0.8, m.graphite, 0.6 - i * 1.3, 0.45, -10.2);
  // Tecnologia e IA: fileira de racks (os LEDs são dinâmicos e só piscam quando o worker está rodando)
  const rackLeds: THREE.Mesh[] = [];
  for (let i = 0; i < 5; i++) {
    const z = -22.8 + i * 1.15;
    serverRack(b, m, 3.4, z, Math.PI / 2);
    const led = new THREE.Mesh(new THREE.BoxGeometry(0.01, 1.7, 0.06), new THREE.MeshStandardMaterial({ color: "#0F172A", emissive: new THREE.Color("#22D3EE"), emissiveIntensity: 0.15 }));
    led.position.set(3.76, 1.1, z + 0.32); dynamic.add(led); rackLeds.push(led);
  }
  plant(b, m, 17.2, -9); plant(b, m, 2.8, -9);
  // Diretoria: estante, sala de estar executiva e mesa redonda
  bookshelf(b, m, 18.4, -18, Math.PI / 2, 2.6);
  sofa(b, m, 34.2, -11.8, -Math.PI / 2, 2.6, m.leather);
  b.box(0.9, 0.42, 0.9, m.leather, 31.2, 0.25, -10.4); b.box(0.9, 0.42, 0.9, m.leather, 31.2, 0.25, -13.2);
  coffeeTable(b, m, 32.6, -11.8, 0.55);
  b.cyl(0.6, 0.6, 0.05, m.walnut, 21.6, 0.74, -20.6, 24);
  b.cyl(0.06, 0.08, 0.72, m.frame, 21.6, 0.36, -20.6, 10);
  for (let i = 0; i < 4; i++) { const a = (i / 4) * Math.PI * 2 + Math.PI / 4; chair(b, m, 21.6 + Math.cos(a) * 1.0, -20.6 + Math.sin(a) * 1.0, Math.atan2(-Math.cos(a), -Math.sin(a)), m.leather); }
  tallPlant(b, m, 35, -23); tallPlant(b, m, 19, -9);
  // Corredores: plantas nas esquinas
  for (const [px, pz] of [[-34.8, -7.6], [34.8, -7.6], [-34.8, 9.6], [34.8, 9.6]] as const) plant(b, m, px, pz, 1.1);

  // Placas com o nome das salas e alvos de clique (piso invisível de cada sala)
  const labels = new Map<ZoneKey, THREE.Sprite>();
  const floors: THREE.Mesh[] = [];
  const hitMat = new THREE.MeshBasicMaterial({ visible: false });
  for (const z of ZONES) {
    const s = textSprite(z.name, { height: z.key === "recepcao" || z.key === "diretoria" ? 0.95 : 0.78, bg: "rgba(255,255,255,0.9)", font: "display", weight: 600 });
    s.position.set((z.x0 + z.x1) / 2, 4.6, (z.z0 + z.z1) / 2);
    dynamic.add(s); labels.set(z.key, s);
    const hit = new THREE.Mesh(new THREE.PlaneGeometry(z.x1 - z.x0, z.z1 - z.z0), hitMat);
    hit.rotation.x = -Math.PI / 2; hit.position.set((z.x0 + z.x1) / 2, 0.02, (z.z0 + z.z1) / 2);
    hit.userData.zone = z.key; dynamic.add(hit); floors.push(hit);
  }

  const group = b.build();
  group.add(dynamic);
  return { group, labels, floors, rackLeds, entryDoors };
}
