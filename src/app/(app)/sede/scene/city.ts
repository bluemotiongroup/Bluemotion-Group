import * as THREE from "three";
import { BUILDING } from "@/lib/hq-layout";
import { AVENUE, CROSS, PARK, PLAZA, SIDEWALK_FAR, SIDEWALK_NEAR, TOWER, cityLots, type Lot } from "@/lib/faria-lima";
import { StaticBuilder, logoPlateTexture, type Mats } from "./common";
import { curtainWall, rng, sedeTex, signTexture, type TexSet } from "./textures";

/**
 * Entorno da sede na Faria Lima: avenida de seis pistas com canteiro central arborizado e ciclovia, calçadas largas,
 * a rua transversal com semáforo, a praça de entrada do empreendimento, a torre corporativa atrás do pavilhão,
 * a praça arborizada do outro lado e as torres de vidro e concreto em volta (com janelas acesas à noite).
 * Tudo estático vai para o StaticBuilder; árvores, postes e poças de luz são instanciados.
 */

export type City = {
  group: THREE.Group;
  /** Materiais que acendem à noite (janelas das torres, luminárias, faróis da praça). */
  night: { mat: THREE.MeshStandardMaterial; max: number }[];
  /** Poças de luz dos postes no chão (aparecem ao anoitecer). */
  pools: THREE.InstancedMesh;
  /** Lâmpadas dos semáforos (vermelho, amarelo, verde) por grupo: avenida e transversal. */
  signals: { avenue: THREE.MeshStandardMaterial[]; cross: THREE.MeshStandardMaterial[] };
  /** Copas das árvores, para o vento. */
  canopies: THREE.InstancedMesh[];
};

const ROAD_Y = -0.15;

/** UV em metros nas faces verticais (u ao longo da face, v na altura) e no topo. */
function uvMeters(g: THREE.BufferGeometry, su: number, sv: number) {
  const pos = g.getAttribute("position"), nor = g.getAttribute("normal");
  const uv = new Float32Array(pos.count * 2);
  for (let i = 0; i < pos.count; i++) {
    const x = pos.getX(i), y = pos.getY(i), z = pos.getZ(i), ax = Math.abs(nor.getX(i)), ay = Math.abs(nor.getY(i));
    let u: number, v: number;
    if (ay > 0.5) { u = x / su; v = z / su; } else if (ax > 0.5) { u = z * Math.sign(nor.getX(i)) / su; v = y / sv; } else { u = -x * Math.sign(nor.getZ(i)) / su; v = y / sv; }
    uv[i * 2] = u; uv[i * 2 + 1] = v;
  }
  g.setAttribute("uv", new THREE.BufferAttribute(uv, 2));
}

/** Copa de árvore em cartões de folhagem cruzados (forma de cúpula), mais um tronco com galhos. */
function canopyGeometry(seed: number, radius: number, height: number) {
  const r = rng(seed), parts: THREE.BufferGeometry[] = [];
  for (let i = 0; i < 34; i++) {
    const a = r() * Math.PI * 2, rr = Math.sqrt(r()) * radius * 0.8, y = height * (0.12 + r() * 0.75);
    const s = radius * (0.45 + r() * 0.35);
    const p = new THREE.PlaneGeometry(s, s * (0.75 + r() * 0.3));
    p.rotateY(r() * Math.PI); p.rotateX((r() - 0.5) * 0.9);
    p.translate(Math.cos(a) * rr, y, Math.sin(a) * rr);
    parts.push(p);
  }
  // Camada horizontal de cima (vista do alto)
  for (let i = 0; i < 4; i++) { const p = new THREE.PlaneGeometry(radius * 1.5, radius * 1.5); p.rotateX(-Math.PI / 2 + (r() - 0.5) * 0.4); p.rotateY(r() * Math.PI); p.translate((r() - 0.5) * radius * 0.6, height * (0.7 + r() * 0.25), (r() - 0.5) * radius * 0.6); parts.push(p); }
  const g = mergeAll(parts);
  return g;
}
function mergeAll(parts: THREE.BufferGeometry[]) {
  // junção simples (todas não indexadas, mesmos atributos)
  const ni = parts.map((p) => (p.index ? p.toNonIndexed() : p));
  let count = 0; for (const p of ni) count += p.getAttribute("position").count;
  const pos = new Float32Array(count * 3), nor = new Float32Array(count * 3), uv = new Float32Array(count * 2);
  let o = 0;
  for (const p of ni) {
    pos.set(p.getAttribute("position").array as Float32Array, o * 3);
    nor.set(p.getAttribute("normal").array as Float32Array, o * 3);
    uv.set(p.getAttribute("uv").array as Float32Array, o * 2);
    o += p.getAttribute("position").count;
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute("position", new THREE.BufferAttribute(pos, 3)); g.setAttribute("normal", new THREE.BufferAttribute(nor, 3)); g.setAttribute("uv", new THREE.BufferAttribute(uv, 2));
  g.computeBoundingSphere();
  return g;
}

export function buildCity(m: Mats, quality: "alta" | "media" | "leve"): City {
  const b = new StaticBuilder();
  const group = new THREE.Group();
  const std = (o: THREE.MeshStandardMaterialParameters, uvScale?: number) => { const x = new THREE.MeshStandardMaterial(o); if (uvScale) x.userData.uvScale = uvScale; return x; };
  const pbr = (t: TexSet, o: THREE.MeshStandardMaterialParameters, uvScale: number) => std({ map: t.map, normalMap: t.normalMap, roughnessMap: t.roughnessMap, roughness: 1, ...o }, uvScale);
  const asphaltM = pbr(sedeTex("asphalt"), { color: "#FFFFFF" }, 7);
  const sidewalkM = pbr(sedeTex("sidewalk"), { color: "#FFFFFF" }, 2.4);
  const curb = std({ color: "#B9B7B1", roughness: 0.85 });
  const marking = std({ color: "#ECECE6", roughness: 0.7 });
  const bike = std({ color: "#9C3B34", roughness: 0.85, map: asphaltM.map, normalMap: asphaltM.normalMap }, 7);
  const urbanGround = std({ color: "#4A4D52", roughness: 1, map: asphaltM.map }, 12);
  const pole = std({ color: "#3A3E45", roughness: 0.45, metalness: 0.6 });
  const night: City["night"] = [];
  const lampHead = std({ color: "#D9DCE0", emissive: new THREE.Color("#FFE3B0"), emissiveIntensity: 0, roughness: 0.3 });
  night.push({ mat: lampHead, max: 4 });

  // ——— Chão da cidade, avenida, canteiro e calçadas ———
  b.add(new THREE.PlaneGeometry(1600, 1600), urbanGround, [0, ROAD_Y - 0.02, 0], [-Math.PI / 2, 0, 0], undefined, { cast: false, receive: true });
  const L = 700;
  const slab = (x0: number, x1: number, z0: number, z1: number, mat: THREE.Material, y0: number, h: number) =>
    b.add(new THREE.BoxGeometry(x1 - x0, h, z1 - z0), mat, [(x0 + x1) / 2, y0 + h / 2, (z0 + z1) / 2], undefined, undefined, { cast: false, receive: true });
  // Pistas (asfalto) ao longo de x, com a rua transversal cortando
  b.add(new THREE.PlaneGeometry(2 * L, AVENUE.z1 - AVENUE.z0), asphaltM, [0, ROAD_Y, (AVENUE.z0 + AVENUE.z1) / 2], [-Math.PI / 2, 0, 0], undefined, { cast: false, receive: true });
  b.add(new THREE.PlaneGeometry(CROSS.x1 - CROSS.x0, 2 * L), asphaltM, [(CROSS.x0 + CROSS.x1) / 2, ROAD_Y - 0.005, 0], [-Math.PI / 2, 0, 0], undefined, { cast: false, receive: true });
  b.add(new THREE.PlaneGeometry(10, 2 * L), asphaltM, [-85, ROAD_Y - 0.005, 0], [-Math.PI / 2, 0, 0], undefined, { cast: false, receive: true });
  // Canteiro central: meio-fio, faixas de jardim e a ciclovia vermelha no meio
  const md = AVENUE.median;
  for (const [x0, x1] of [[-L, CROSS.x0], [CROSS.x1, L]] as const) {
    slab(x0, x1, md.z0, md.z1, curb, ROAD_Y, 0.16);
    b.add(new THREE.PlaneGeometry(x1 - x0, md.bike.z1 - md.bike.z0), bike, [(x0 + x1) / 2, ROAD_Y + 0.165, (md.bike.z0 + md.bike.z1) / 2], [-Math.PI / 2, 0, 0], undefined, { cast: false, receive: true });
    for (const [z0, z1] of [[md.z0 + 0.15, md.bike.z0 - 0.1], [md.bike.z1 + 0.1, md.z1 - 0.15]] as const)
      b.add(new THREE.PlaneGeometry(x1 - x0, z1 - z0), m.lawn, [(x0 + x1) / 2, ROAD_Y + 0.17, (z0 + z1) / 2], [-Math.PI / 2, 0, 0], undefined, { cast: false, receive: true });
    // linhas brancas da ciclovia
    for (const z of [md.bike.z0 + 0.08, md.bike.z1 - 0.08]) b.add(new THREE.PlaneGeometry(x1 - x0, 0.1), marking, [(x0 + x1) / 2, ROAD_Y + 0.172, z], [-Math.PI / 2, 0, 0], undefined, { cast: false, receive: false });
  }
  // Calçadas (com meio-fio) dos dois lados da avenida, interrompidas pelas ruas transversais
  const walkSegs: [number, number][] = [[-L, -90], [-80, CROSS.x0], [CROSS.x1, L]];
  for (const [x0, x1] of walkSegs) {
    slab(x0, x1, SIDEWALK_NEAR.z0, SIDEWALK_NEAR.z1, sidewalkM, ROAD_Y, 0.15);
    slab(x0, x1, SIDEWALK_FAR.z0, SIDEWALK_FAR.z1, sidewalkM, ROAD_Y, 0.15);
    slab(x0, x1, SIDEWALK_NEAR.z1 - 0.3, SIDEWALK_NEAR.z1, curb, ROAD_Y, 0.16);
    slab(x0, x1, SIDEWALK_FAR.z0, SIDEWALK_FAR.z0 + 0.3, curb, ROAD_Y, 0.16);
  }
  // Calçadas da transversal
  for (const [z0, z1] of [[-L, SIDEWALK_NEAR.z0], [SIDEWALK_FAR.z1, L]] as const) {
    slab(CROSS.x0 - 5, CROSS.x0, z0, z1, sidewalkM, ROAD_Y, 0.15);
    slab(CROSS.x1, CROSS.x1 + 5, z0, z1, sidewalkM, ROAD_Y, 0.15);
  }
  // Faixas: tracejadas entre pistas, bordas contínuas, faixas de pedestre e linhas de retenção no cruzamento
  const dash = (x0: number, x1: number, z: number) => { for (let x = x0; x < x1; x += 9) b.add(new THREE.PlaneGeometry(3, 0.14), marking, [x + 1.5, ROAD_Y + 0.006, z], [-Math.PI / 2, 0, 0], undefined, { cast: false, receive: false }); };
  for (const [x0, x1] of [[-L, CROSS.x0 - 6], [CROSS.x1 + 6, L]] as const) {
    dash(x0, x1, 43.5); dash(x0, x1, 47.0); dash(x0, x1, 59.0); dash(x0, x1, 62.5);
    for (const z of [AVENUE.z0 + 0.4, md.z0 - 0.3, md.z1 + 0.3, AVENUE.z1 - 0.4]) b.add(new THREE.PlaneGeometry(x1 - x0, 0.14), marking, [(x0 + x1) / 2, ROAD_Y + 0.006, z], [-Math.PI / 2, 0, 0], undefined, { cast: false, receive: false });
  }
  /** Faixa de pedestres atravessando a avenida (listras ao longo de z). */
  const zebra = (cx: number, z0: number, z1: number) => {
    for (let z = z0 + 0.5; z < z1 - 0.3; z += 1.0) b.add(new THREE.PlaneGeometry(4, 0.5), marking, [cx, ROAD_Y + 0.007, z], [-Math.PI / 2, 0, 0], undefined, { cast: false, receive: false });
  };
  zebra(CROSS.x0 - 2, AVENUE.z0, md.z0); zebra(CROSS.x0 - 2, md.z1, AVENUE.z1);
  zebra(CROSS.x1 + 2, AVENUE.z0, md.z0); zebra(CROSS.x1 + 2, md.z1, AVENUE.z1);
  for (const z of [SIDEWALK_NEAR.z0 - 2.5, SIDEWALK_FAR.z1 + 2.5]) for (let x = CROSS.x0 + 0.5; x < CROSS.x1 - 0.3; x += 1) b.add(new THREE.PlaneGeometry(0.5, 4), marking, [x, ROAD_Y + 0.007, z], [-Math.PI / 2, 0, 0], undefined, { cast: false, receive: false });
  b.add(new THREE.PlaneGeometry(0.4, AVENUE.median.z0 - AVENUE.z0), marking, [CROSS.x1 + 4.6, ROAD_Y + 0.007, (AVENUE.z0 + md.z0) / 2], [-Math.PI / 2, 0, 0], undefined, { cast: false, receive: false });
  b.add(new THREE.PlaneGeometry(0.4, AVENUE.z1 - md.z1), marking, [CROSS.x0 - 4.6, ROAD_Y + 0.007, (md.z1 + AVENUE.z1) / 2], [-Math.PI / 2, 0, 0], undefined, { cast: false, receive: false });

  // ——— Lote do empreendimento: praça de entrada, jardins laterais, acesso de serviço e a torre ———
  const LOT = { x0: -46, x1: 46 };
  slab(LOT.x0, LOT.x1, PLAZA.z0, SIDEWALK_NEAR.z0, m.plaza, ROAD_Y, 0.15);
  slab(LOT.x0, LOT.x1, BUILDING.z0 - 14, BUILDING.z1, m.plaza, ROAD_Y, 0.149);
  for (const sx of [-1, 1]) {
    // jardins laterais com caminho
    b.add(new THREE.PlaneGeometry(9.4, BUILDING.z1 - BUILDING.z0 - 2), m.lawn, [sx * 41.3, 0.006, 0], [-Math.PI / 2, 0, 0], undefined, { cast: false, receive: true });
    // floreiras de pedra com bancos de madeira na praça
    for (const x of [14, 26, 38]) {
      b.box(6.2, 0.5, 2.4, m.stone, sx * x, 0.25, 30.2);
      b.add(new THREE.PlaneGeometry(5.8, 2.0), m.lawn, [sx * x, 0.505, 30.2], [-Math.PI / 2, 0, 0], undefined, { cast: false, receive: true });
      b.box(5.6, 0.06, 0.5, m.oak, sx * x, 0.53, 31.65);
      b.box(5.6, 0.45, 0.06, m.oak, sx * x, 0.78, 31.92);
    }
  }
  // Totem da marca na praça
  b.box(1.1, 3.2, 0.5, m.concreteRaw, -8.5, 1.6, 32.4);
  const totem = new THREE.Mesh(new THREE.PlaneGeometry(1.0, 0.25), new THREE.MeshBasicMaterial({ map: logoPlateTexture(1024, 256, { pad: 22, radius: 10 }) }));
  totem.position.set(-8.5, 2.6, 32.66); group.add(totem);
  // Paraciclos
  for (let i = 0; i < 6; i++) b.add(new THREE.TorusGeometry(0.38, 0.03, 6, 16, Math.PI), m.steel, [10 + i * 0.9, 0.02, 33.2], [0, Math.PI / 2, 0]);

  // Torre do empreendimento (o pavilhão da agência é o embasamento): portaria de vidro, fuste com brises claros e coroamento
  const towerMats = [
    { m: towerMaterial(curtainWall({ glass: "#3E5968", mullion: "#C8CCD0", spandrel: "#2B3640", cols: 8, floors: 8, band: 0.22, seed: 501 }), 0.9), su: 12, sv: 32 },
    { m: towerMaterial(curtainWall({ glass: "#4B6474", mullion: "#E8E9EA", spandrel: "#DDE0E2", cols: 6, floors: 8, band: 0.18, seed: 502, vertical: true }), 0.85), su: 9, sv: 32 },
    { m: towerMaterial(curtainWall({ glass: "#2A343C", mullion: "#B9B4AA", spandrel: "#C9C3B7", cols: 6, floors: 8, band: 0.32, seed: 503, vertical: true, lit: 0.45 }), 0.6), su: 12, sv: 32 },
    { m: towerMaterial(curtainWall({ glass: "#22303A", mullion: "#30363C", spandrel: "#1A1F24", cols: 8, floors: 8, band: 0.36, seed: 504 }), 0.9), su: 12, sv: 32 },
  ];
  towerMats.forEach((t, i) => night.push({ mat: t.m, max: [0.62, 0.55, 0.45, 0.7][i] }));
  const lobbyGlass = towerMaterial(curtainWall({ glass: "#5A7383", mullion: "#22262B", spandrel: "#22262B", cols: 4, floors: 1, band: 0.08, seed: 505, lit: 0.9 }), 0.95);
  night.push({ mat: lobbyGlass, max: 1.1 });
  const roof = std({ color: "#5D6168", roughness: 0.9 });
  const crown = std({ color: "#D9DBDD", roughness: 0.5, metalness: 0.2 });
  const tb = new StaticBuilder(); // torres: UV própria (metros por módulo e por andar)
  const towerBox = (x0: number, x1: number, z0: number, z1: number, y0: number, y1: number, tm: { m: THREE.Material; su: number; sv: number }) => {
    const g = new THREE.BoxGeometry(x1 - x0, y1 - y0, z1 - z0).toNonIndexed();
    g.translate((x0 + x1) / 2, (y0 + y1) / 2, (z0 + z1) / 2);
    uvMeters(g, tm.su, tm.sv);
    tb.add(g, tm.m, [0, 0, 0]);
    b.add(new THREE.PlaneGeometry(x1 - x0 - 0.2, z1 - z0 - 0.2), roof, [(x0 + x1) / 2, y1 + 0.04, (z0 + z1) / 2], [-Math.PI / 2, 0, 0], undefined, { cast: false, receive: true });
  };
  const T = TOWER;
  towerBox(T.x0 + 3, T.x1 - 3, T.z0 + 3, T.z1 - 3, ROAD_Y, 9, { m: lobbyGlass, su: 12, sv: 9.15 });
  b.box(T.x1 - T.x0 + 2, 0.5, T.z1 - T.z0 + 2, crown, (T.x0 + T.x1) / 2, 9.25, (T.z0 + T.z1) / 2);
  towerBox(T.x0, T.x1, T.z0, T.z1, 9.5, T.h, towerMats[1]);
  b.box(T.x1 - T.x0 + 0.6, 5, T.z1 - T.z0 + 0.6, crown, (T.x0 + T.x1) / 2, T.h + 2.5, (T.z0 + T.z1) / 2);
  b.box(14, 6, 10, roof, (T.x0 + T.x1) / 2 - 4, T.h + 8, (T.z0 + T.z1) / 2);
  // Acesso de serviço entre o pavilhão e a torre
  b.add(new THREE.PlaneGeometry(LOT.x1 - LOT.x0, T.z1 - (BUILDING.z0 - 14)), asphaltM, [0, 0.002, (T.z1 + BUILDING.z0 - 14) / 2], [-Math.PI / 2, 0, 0], undefined, { cast: false, receive: true });

  // ——— Torres em volta ———
  // No nível leve, ficam só as quadras próximas (sem o anel de silhuetas do horizonte)
  for (const lot of cityLots()) if (quality !== "leve" || Math.hypot((lot.x0 + lot.x1) / 2, (lot.z0 + lot.z1) / 2) < 200) addTower(lot);
  function addTower(l: Lot) {
    const tm = towerMats[l.style];
    const h = l.h;
    if (l.podium > 0) towerBox(l.x0 - 1.5, l.x1 + 1.5, l.z0 - 1.5, l.z1 + 1.5, ROAD_Y, l.podium, { m: lobbyGlass, su: 12, sv: l.podium + 0.15 });
    const base = l.podium > 0 ? l.podium : ROAD_Y;
    const split = h > 110 ? base + (h - base) * 0.72 : h;
    towerBox(l.x0, l.x1, l.z0, l.z1, base, split, tm);
    if (split < h) towerBox(l.x0 + 2.5, l.x1 - 2.5, l.z0 + 2.5, l.z1 - 2.5, split, h, tm);
    const inset = split < h ? 2.5 : 0;
    b.box(l.x1 - l.x0 - inset * 2 + 0.4, 2.4, l.z1 - l.z0 - inset * 2 + 0.4, crown, (l.x0 + l.x1) / 2, h + 1.2, (l.z0 + l.z1) / 2, 0, { cast: false, receive: false });
  }

  // ——— Praça do outro lado da avenida ———
  const P = PARK;
  slab(P.x0, P.x1, P.z0, P.z1, m.plaza, ROAD_Y, 0.14);
  b.add(new THREE.PlaneGeometry(P.x1 - P.x0 - 6, P.z1 - P.z0 - 6), m.lawn, [(P.x0 + P.x1) / 2, ROAD_Y + 0.145, (P.z0 + P.z1) / 2], [-Math.PI / 2, 0, 0], undefined, { cast: false, receive: true });
  for (const [x, z, w, d] of [[(P.x0 + P.x1) / 2, (P.z0 + P.z1) / 2, P.x1 - P.x0 - 6, 3.2], [-5, (P.z0 + P.z1) / 2, 3.2, P.z1 - P.z0 - 6]] as const)
    b.add(new THREE.PlaneGeometry(w, d), sidewalkM, [x, ROAD_Y + 0.15, z], [-Math.PI / 2, 0, 0], undefined, { cast: false, receive: true });
  for (let i = 0; i < 8; i++) { const x = P.x0 + 8 + i * 9.5; b.box(2.2, 0.45, 0.6, m.concreteRaw, x, ROAD_Y + 0.37, (P.z0 + P.z1) / 2 + 2.6); }

  // ——— Ponto de ônibus ———
  {
    const x = -28, z = SIDEWALK_NEAR.z1 - 1.3;
    for (const sx of [-1.6, 1.6]) b.box(0.08, 2.6, 0.08, pole, x + sx, 1.3, z - 0.9);
    b.add(new THREE.BoxGeometry(3.8, 0.06, 1.9), m.glass, [x, 2.62, z - 0.3]);
    b.box(3.8, 0.08, 0.1, pole, x, 2.6, z + 0.6);
    b.add(new THREE.BoxGeometry(3.4, 1.9, 0.02), m.glass, [x, 1.4, z - 0.92]);
    b.box(2.6, 0.06, 0.4, m.oak, x, 0.48, z - 0.6);
    const ad = new THREE.MeshStandardMaterial({ map: logoPlateTexture(512, 768, { pad: 56, glow: true, tagline: "Marketing · Audiovisual · Eventos" }), emissive: new THREE.Color("#FFFFFF"), emissiveIntensity: 0.25, roughness: 0.3 });
    ad.emissiveMap = ad.map; night.push({ mat: ad, max: 0.9 });
    const adM = new THREE.Mesh(new THREE.BoxGeometry(1.2, 1.8, 0.12), ad); adM.position.set(x + 2.3, 1.15, z - 0.9); group.add(adM);
  }

  // ——— Árvores (sibipirunas e tipuanas: copas largas), instanciadas ———
  const treeSpots: { x: number; z: number; s: number }[] = [];
  const r = rng(77);
  for (const [x0, x1] of walkSegs) for (let x = x0 + 4; x < x1 - 3; x += 8.5 + r() * 3) {
    if (!(x > LOT.x0 - 2 && x < LOT.x1 + 2 && Math.abs(x) < 9)) treeSpots.push({ x, z: SIDEWALK_NEAR.z0 + 1.6, s: 0.85 + r() * 0.35 });
    treeSpots.push({ x: x + 3, z: SIDEWALK_FAR.z1 - 1.6, s: 0.85 + r() * 0.35 });
  }
  for (const [x0, x1] of [[-L, CROSS.x0], [CROSS.x1, L]] as const) for (let x = x0 + 5; x < x1 - 4; x += 11 + r() * 4) { treeSpots.push({ x, z: md.z0 + 0.6, s: 0.8 + r() * 0.3 }); treeSpots.push({ x: x + 5, z: md.z1 - 0.6, s: 0.8 + r() * 0.3 }); }
  for (let i = 0; i < 46; i++) treeSpots.push({ x: P.x0 + 4 + r() * (P.x1 - P.x0 - 8), z: P.z0 + 4 + r() * (P.z1 - P.z0 - 8), s: 0.9 + r() * 0.6 });
  for (const sx of [-1, 1]) for (let z = -20; z <= 20; z += 8) treeSpots.push({ x: sx * (41 + (r() - 0.5) * 3), z, s: 0.75 + r() * 0.3 });
  const keepClear = (p: { x: number; z: number }) => !(p.x > CROSS.x0 - 2 && p.x < CROSS.x1 + 2);
  const spots = treeSpots.filter(keepClear).filter((p) => Math.abs(p.x) < 420);
  const variants = quality === "leve" ? 1 : 3;
  const canopies: THREE.InstancedMesh[] = [];
  const trunkGeo = new THREE.CylinderGeometry(0.14, 0.24, 1, 7); trunkGeo.translate(0, 0.5, 0);
  const trunks = new THREE.InstancedMesh(trunkGeo, m.stem, spots.length);
  trunks.castShadow = true; trunks.receiveShadow = true;
  const mtx = new THREE.Matrix4(), q = new THREE.Quaternion(), v = new THREE.Vector3(), sc = new THREE.Vector3();
  const byVariant: { x: number; z: number; s: number }[][] = Array.from({ length: variants }, () => []);
  spots.forEach((p, i) => {
    mtx.compose(v.set(p.x, p.z > md.z0 - 1 && p.z < md.z1 + 1 ? ROAD_Y + 0.17 : 0, p.z), q.identity(), sc.set(p.s, 4.2 * p.s, p.s));
    trunks.setMatrixAt(i, mtx);
    byVariant[i % variants].push(p);
  });
  group.add(trunks);
  byVariant.forEach((list, vi) => {
    const geo = canopyGeometry(900 + vi * 17, 3.4, 4.4);
    const mat = vi % 2 ? m.leafLight : m.leaf;
    const inst = new THREE.InstancedMesh(geo, mat, list.length);
    inst.castShadow = quality !== "leve"; inst.receiveShadow = false;
    list.forEach((p, i) => {
      const base = p.z > md.z0 - 1 && p.z < md.z1 + 1 ? ROAD_Y + 0.17 : 0;
      mtx.compose(v.set(p.x, base + 3.6 * p.s, p.z), q.setFromAxisAngle(new THREE.Vector3(0, 1, 0), (i * 2.39) % (Math.PI * 2)), sc.set(p.s, p.s, p.s));
      inst.setMatrixAt(i, mtx);
    });
    canopies.push(inst); group.add(inst);
  });

  // ——— Postes de iluminação (calçadas e canteiro) e poças de luz no chão ———
  const posts: { x: number; z: number; dir: number; base: number }[] = [];
  for (const [x0, x1] of walkSegs) for (let x = x0 + 12; x < x1 - 4; x += 26) { posts.push({ x, z: SIDEWALK_NEAR.z1 - 0.7, dir: 1, base: 0 }); posts.push({ x: x + 13, z: SIDEWALK_FAR.z0 + 0.7, dir: -1, base: 0 }); }
  const postsNear = posts.filter((p) => Math.abs(p.x) < 380);
  const poleGeo = new THREE.CylinderGeometry(0.09, 0.13, 9, 8); poleGeo.translate(0, 4.5, 0);
  const armGeo = new THREE.BoxGeometry(0.08, 0.08, 2.4); armGeo.translate(0, 8.9, 1.1);
  const headGeo = new THREE.BoxGeometry(0.42, 0.12, 0.9); headGeo.translate(0, 8.8, 2.2);
  const poles = new THREE.InstancedMesh(poleGeo, pole, postsNear.length), arms = new THREE.InstancedMesh(armGeo, pole, postsNear.length), heads = new THREE.InstancedMesh(headGeo, lampHead, postsNear.length);
  const poolMat = new THREE.MeshBasicMaterial({ color: "#FFD7A0", transparent: true, opacity: 0, depthWrite: false, blending: THREE.AdditiveBlending, map: radialTexture() });
  const pools = new THREE.InstancedMesh(new THREE.PlaneGeometry(14, 14).rotateX(-Math.PI / 2), poolMat, postsNear.length);
  postsNear.forEach((p, i) => {
    mtx.compose(v.set(p.x, ROAD_Y + 0.15, p.z), q.setFromAxisAngle(new THREE.Vector3(0, 1, 0), p.dir > 0 ? 0 : Math.PI), sc.set(1, 1, 1));
    poles.setMatrixAt(i, mtx); arms.setMatrixAt(i, mtx); heads.setMatrixAt(i, mtx);
    mtx.compose(v.set(p.x, ROAD_Y + 0.03, p.z + p.dir * 3.2), q.identity(), sc.set(1, 1, 1));
    pools.setMatrixAt(i, mtx);
  });
  poles.castShadow = arms.castShadow = true;
  pools.renderOrder = 2;
  group.add(poles, arms, heads, pools);

  // ——— Semáforos no cruzamento com a transversal ———
  const lamp = (color: string) => std({ color: "#111", emissive: new THREE.Color(color), emissiveIntensity: 0.05, roughness: 0.3 });
  const avenueLamps = [lamp("#FF3B30"), lamp("#FFB020"), lamp("#36D46A")];
  const crossLamps = [lamp("#FF3B30"), lamp("#FFB020"), lamp("#36D46A")];
  const signalAt = (x: number, z: number, rotY: number, lamps: THREE.MeshStandardMaterial[]) => {
    b.cyl(0.08, 0.1, 4.6, pole, x, ROAD_Y + 2.3, z, 8);
    const head = new THREE.Group();
    const box = new THREE.Mesh(new THREE.BoxGeometry(0.34, 1.0, 0.26), new THREE.MeshStandardMaterial({ color: "#1A1C20", roughness: 0.6 }));
    head.add(box);
    lamps.forEach((lm, i) => { const l = new THREE.Mesh(new THREE.CircleGeometry(0.1, 16), lm); l.position.set(0, 0.3 - i * 0.3, 0.135); head.add(l); });
    head.position.set(x, ROAD_Y + 4.0, z); head.rotation.y = rotY; group.add(head);
  };
  // Avenida: os focos olham para quem chega (sentido -x vem de +x; sentido +x vem de -x); transversal idem em z
  signalAt(CROSS.x1 + 1, SIDEWALK_NEAR.z1 - 0.5, Math.PI / 2, avenueLamps);
  signalAt(CROSS.x1 + 1, AVENUE.median.z0 + 0.3, Math.PI / 2, avenueLamps);
  signalAt(CROSS.x0 - 1, SIDEWALK_FAR.z0 + 0.5, -Math.PI / 2, avenueLamps);
  signalAt(CROSS.x0 - 1, AVENUE.median.z1 - 0.3, -Math.PI / 2, avenueLamps);
  signalAt(CROSS.x0 - 1.2, SIDEWALK_NEAR.z0 + 0.6, Math.PI, crossLamps);
  signalAt(CROSS.x1 + 1.2, SIDEWALK_FAR.z1 - 0.6, 0, crossLamps);

  const built = b.build();
  built.traverse((o) => { o.castShadow = false; }); // o chão e as faixas não projetam sombra
  group.add(built);
  const towers = tb.build();
  towers.traverse((o) => { o.castShadow = true; o.receiveShadow = false; });
  group.add(towers);
  return { group, night, pools, signals: { avenue: avenueLamps, cross: crossLamps }, canopies };
}

function towerMaterial(t: TexSet, env: number) {
  return new THREE.MeshStandardMaterial({ map: t.map, roughnessMap: t.roughnessMap, metalnessMap: t.metalnessMap, emissiveMap: t.emissiveMap, emissive: new THREE.Color("#FFFFFF"), emissiveIntensity: 0, metalness: 1, roughness: 1, envMapIntensity: env });
}

let radial: THREE.Texture | null = null;
function radialTexture() {
  if (radial) return radial;
  const c = document.createElement("canvas"); c.width = c.height = 128;
  const ctx = c.getContext("2d")!, g = ctx.createRadialGradient(64, 64, 0, 64, 64, 64);
  g.addColorStop(0, "rgba(255,255,255,0.75)"); g.addColorStop(0.45, "rgba(255,255,255,0.28)"); g.addColorStop(1, "rgba(255,255,255,0)");
  ctx.fillStyle = g; ctx.fillRect(0, 0, 128, 128);
  radial = new THREE.CanvasTexture(c); radial.colorSpace = THREE.SRGBColorSpace;
  return radial;
}
