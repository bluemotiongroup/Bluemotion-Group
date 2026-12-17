import * as THREE from "three";
import { mergeGeometries } from "three/addons/utils/BufferGeometryUtils.js";
import { foliage, sedeTex, type TexSet } from "./textures";

/**
 * Base da cena da Sede: paleta de materiais (arquitetura corporativa, sem cara de jogo), texturas procedurais
 * leves (nada é baixado da internet) e o "StaticBuilder", que junta todos os móveis e paredes que não se mexem
 * numa malha por material. Isso derruba o número de chamadas de desenho e mantém a sede leve em notebooks.
 */

export const BRAND = "#2E2EE0";
/** Azul profundo da marca (o azul da logo, #1E1EAF, escurecido para fundos de tela). */
export const STUDIO = "#121262";

export function canvasTexture(w: number, h: number, draw: (ctx: CanvasRenderingContext2D, w: number, h: number) => void, repeat?: [number, number]) {
  const c = document.createElement("canvas");
  c.width = w; c.height = h;
  draw(c.getContext("2d")!, w, h);
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  t.anisotropy = 8;
  if (repeat) { t.wrapS = t.wrapT = THREE.RepeatWrapping; t.repeat.set(repeat[0], repeat[1]); }
  return t;
}

/** Ruído suave determinístico (sem Math.random, para a sede ficar igual em toda abertura). */
function rng(seed: number) { let s = seed >>> 0; return () => ((s = (s * 1664525 + 1013904223) >>> 0) / 4294967296); }

/** Fundo da cena: céu claro de fim de tarde, discreto. */
export function skyTexture() {
  return canvasTexture(16, 512, (ctx, w, h) => {
    const g = ctx.createLinearGradient(0, 0, 0, h);
    // Hora azul: o céu da sede combina com o estúdio à noite do sistema
    g.addColorStop(0, "#03050E"); g.addColorStop(0.5, "#0A1130"); g.addColorStop(0.85, "#1B1F4A"); g.addColorStop(1, "#2E2756");
    ctx.fillStyle = g; ctx.fillRect(0, 0, w, h);
  });
}

/**
 * Logo oficial da Bluemotion (arquivo original em /marca), usada nas telas e nos letreiros da sede.
 * Carrega uma vez; quem desenhar antes do carregamento é chamado de novo quando a imagem chega.
 * O wordmark da logo é branco: sempre vai sobre fundo escuro (placa), nunca recolorido.
 */
let logoImg: HTMLImageElement | null = null;
const logoWaiting: ((img: HTMLImageElement) => void)[] = [];
export function withLogo(draw: (img: HTMLImageElement) => void) {
  if (logoImg && logoImg.complete && logoImg.naturalWidth) { draw(logoImg); return; }
  logoWaiting.push(draw);
  if (!logoImg) {
    const img = new Image();
    logoImg = img;
    img.onload = () => { for (const f of logoWaiting.splice(0)) f(img); };
    img.src = "/marca/bluemotion-logo.png";
  }
}
/** Desenha a logo inteira dentro do retângulo (x, y, w, h), centralizada e sem distorcer. */
export function drawLogo(ctx: CanvasRenderingContext2D, img: HTMLImageElement, x: number, y: number, w: number, h: number) {
  const s = Math.min(w / img.naturalWidth, h / img.naturalHeight);
  const dw = img.naturalWidth * s, dh = img.naturalHeight * s;
  ctx.drawImage(img, x + (w - dw) / 2, y + (h - dh) / 2, dw, dh);
}

/** Placa com a logo oficial: fundo escuro da marca e a logo centralizada (letreiros, totem, abrigo de ônibus). */
export function logoPlateTexture(w: number, h: number, o: { pad?: number; radius?: number; glow?: boolean; tagline?: string } = {}) {
  const c = document.createElement("canvas"); c.width = w; c.height = h;
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 8;
  const ctx = c.getContext("2d")!;
  const paint = (img?: HTMLImageElement) => {
    ctx.clearRect(0, 0, w, h);
    const r = o.radius ?? 0;
    ctx.beginPath(); ctx.roundRect(0, 0, w, h, r);
    const g = ctx.createLinearGradient(0, 0, w, h); g.addColorStop(0, "#06071A"); g.addColorStop(1, STUDIO);
    ctx.fillStyle = g; ctx.fill();
    if (o.glow) { const rg = ctx.createRadialGradient(w * 0.2, h * 0.5, 0, w * 0.2, h * 0.5, Math.max(w, h) * 0.7); rg.addColorStop(0, "rgba(46,46,224,0.35)"); rg.addColorStop(1, "rgba(46,46,224,0)"); ctx.fillStyle = rg; ctx.fill(); }
    const pad = o.pad ?? Math.min(w, h) * 0.14;
    const tagH = o.tagline ? h * 0.12 : 0;
    if (img) drawLogo(ctx, img, pad, pad, w - pad * 2, h - pad * 2 - tagH);
    if (o.tagline) {
      ctx.font = `600 ${Math.round(h * 0.045)}px "Manrope Variable", Manrope, system-ui, sans-serif`; ctx.fillStyle = "#C3C6F2"; ctx.textAlign = "center"; ctx.textBaseline = "middle";
      ctx.fillText(o.tagline, w / 2, h - pad - tagH / 2);
    }
    t.needsUpdate = true;
  };
  paint();
  withLogo(paint);
  return t;
}

export type Mats = ReturnType<typeof createMaterials>;

/**
 * Paleta de materiais físicos (PBR) da sede: cada superfície tem cor, relevo e rugosidade próprios.
 * `userData.uvScale` = metros cobertos por uma repetição da textura; o StaticBuilder projeta as UVs em metros
 * (piso de carvalho com réguas de 20 cm, carpete em placas de 50 cm, concreto em placas de 1,2 m...).
 */
export function createMaterials() {
  const std = (o: THREE.MeshStandardMaterialParameters, uvScale?: number) => { const mm = new THREE.MeshStandardMaterial(o); if (uvScale) mm.userData.uvScale = uvScale; return mm; };
  const pbr = (t: TexSet, o: THREE.MeshStandardMaterialParameters, uvScale: number) => std({ map: t.map, normalMap: t.normalMap, roughnessMap: t.roughnessMap, roughness: 1, ...o }, uvScale);
  const oakT = sedeTex("oak"), walnutT = sedeTex("walnutFloor"), concT = sedeTex("concrete"), corrT = sedeTex("corridor");
  const slats = sedeTex("slats"), feltG = sedeTex("feltGray"), feltW = sedeTex("feltWarm"), feltB = sedeTex("feltBlue"), feltS = sedeTex("feltSage"), feltC = sedeTex("feltCharcoal");
  const plasterW = sedeTex("plaster"), granite = sedeTex("granite"), marbleT = sedeTex("marble"), brushedT = sedeTex("brushed"), grassT = sedeTex("grass"), epoxyT = sedeTex("epoxy");
  const leafTex = foliage();
  return {
    ground: std({ color: "#3C3F45", roughness: 1 }),
    plaza: pbr(granite, { color: "#FFFFFF" }, 2.4),
    lawn: pbr(grassT, { color: "#FFFFFF" }, 3),
    concrete: pbr(concT, { color: "#FFFFFF" }, 2.4),
    corridor: pbr(corrT, { color: "#FFFFFF" }, 2.4),
    wood: pbr(oakT, { color: "#FFFFFF" }, 1.6),
    walnutFloor: pbr(walnutT, { color: "#FFFFFF" }, 1.6),
    carpetGray: pbr(sedeTex("carpetGray"), { color: "#FFFFFF", roughness: 1 }, 2),
    carpetBlue: pbr(sedeTex("carpetBlue"), { color: "#FFFFFF" }, 2),
    carpetCharcoal: pbr(sedeTex("carpetCharcoal"), { color: "#FFFFFF" }, 2),
    studioFloor: pbr(epoxyT, { color: "#FFFFFF" }, 4),
    cyclorama: std({ color: "#F4F4F2", roughness: 0.95 }),
    wall: pbr(plasterW, { color: "#FFFFFF", roughness: 0.92 }, 2),
    /** Caixa acústica do estúdio: feltro grafite (translúcida na visão do alto, para ver o set). */
    wallSolid: pbr(feltC, { color: "#FFFFFF", transparent: true, opacity: 0.35 }, 1),
    glass: new THREE.MeshPhysicalMaterial({ color: "#DCE8F2", roughness: 0.04, metalness: 0, transparent: true, opacity: 0.12, envMapIntensity: 1.6, depthWrite: false, side: THREE.DoubleSide, specularIntensity: 1, ior: 1.5 }),
    /** Vidro da fachada: mais espesso, reflete o entorno (o mapa de reflexo é atualizado pela cena). */
    facadeGlass: new THREE.MeshPhysicalMaterial({ color: "#B9CCD9", roughness: 0.03, metalness: 0.05, transparent: true, opacity: 0.22, envMapIntensity: 2.2, depthWrite: false, side: THREE.DoubleSide, specularIntensity: 1, ior: 1.52 }),
    frame: std({ color: "#1F2228", roughness: 0.35, metalness: 0.75 }),
    steel: pbr(brushedT, { color: "#FFFFFF", metalness: 0.9 }, 0.6),
    deskTop: std({ color: "#F2F1EE", roughness: 0.42 }),
    oak: pbr(sedeTex("veneerOak"), { color: "#FFFFFF" }, 1.8),
    walnut: pbr(sedeTex("veneerWalnut"), { color: "#FFFFFF" }, 1.8),
    graphite: std({ color: "#2A2E36", roughness: 0.5, metalness: 0.15 }),
    fabric: pbr(feltG, { color: "#FFFFFF" }, 0.8),
    fabricWarm: pbr(feltW, { color: "#FFFFFF" }, 0.8),
    fabricBlue: pbr(feltB, { color: "#FFFFFF" }, 0.8),
    fabricSage: pbr(feltS, { color: "#FFFFFF" }, 0.8),
    leather: std({ color: "#7A4E30", roughness: 0.5, normalMap: feltW.normalMap, normalScale: new THREE.Vector2(0.3, 0.3) }, 0.6),
    leatherBlack: std({ color: "#1E1F22", roughness: 0.45, normalMap: feltG.normalMap, normalScale: new THREE.Vector2(0.3, 0.3) }, 0.6),
    white: std({ color: "#F2F2F0", roughness: 0.55 }),
    /** Alumínio dos brises e da platibanda. */
    alu: std({ color: "#B4B8BE", roughness: 0.38, metalness: 0.7 }),
    pot: std({ color: "#D8D2C8", roughness: 0.85, normalMap: plasterW.normalMap }, 0.6),
    potDark: std({ color: "#34373D", roughness: 0.7 }),
    /** Folhagem em cartões com transparência (plantas e árvores). */
    leaf: new THREE.MeshStandardMaterial({ map: leafTex, alphaTest: 0.45, side: THREE.DoubleSide, roughness: 0.7, color: "#FFFFFF" }),
    leafLight: new THREE.MeshStandardMaterial({ map: leafTex, alphaTest: 0.45, side: THREE.DoubleSide, roughness: 0.7, color: "#C9E3BF" }),
    stem: std({ color: "#5A4632", roughness: 0.9 }),
    bezel: std({ color: "#0E1116", roughness: 0.35, metalness: 0.3 }),
    lightPanel: std({ color: "#FFFFFF", emissive: new THREE.Color("#FFF4E2"), emissiveIntensity: 1.6, roughness: 0.4 }),
    /** Pendentes sobre as mesas: só aparecem na altura dos olhos (de cima, viram barras soltas no ar). */
    pendant: std({ color: "#FFFFFF", emissive: new THREE.Color("#FFF2DD"), emissiveIntensity: 1.8, roughness: 0.4 }),
    cord: std({ color: "#1F2228", roughness: 0.6 }),
    brand: std({ color: BRAND, emissive: new THREE.Color(BRAND), emissiveIntensity: 1.2, roughness: 0.4 }),
    brandMatte: std({ color: BRAND, roughness: 0.5 }),
    studioNavy: std({ color: STUDIO, roughness: 0.6 }),
    rack: std({ color: "#15191F", roughness: 0.45, metalness: 0.55 }),
    coffee: std({ color: "#2A1D14", roughness: 0.4 }),
    marble: pbr(marbleT, { color: "#FFFFFF" }, 1.6),
    slats: pbr(slats, { color: "#FFFFFF" }, 0.96),
    ceiling: pbr(plasterW, { color: "#F4F4F2", roughness: 0.95, side: THREE.FrontSide }, 2),
    ceilingDark: std({ color: "#17191D", roughness: 0.9 }),
    /** Rasgos de luz linear no forro (emissivos; a luz em si vem do rig de iluminação da cena). */
    lightStrip: std({ color: "#FFFFFF", emissive: new THREE.Color("#FFF3E0"), emissiveIntensity: 2.2, roughness: 0.5 }),
    concreteRaw: pbr(sedeTex("concreteRaw"), { color: "#FFFFFF", roughness: 0.9 }, 3),
    stone: pbr(sedeTex("stone"), { color: "#FFFFFF" }, 1.2),
    acoustic: pbr(feltG, { color: "#FFFFFF" }, 0.6),
    rug: pbr(feltW, { color: "#E8E0D4" }, 1.2),
    rugBlue: pbr(feltB, { color: "#FFFFFF" }, 1.2),
    screenOff: std({ color: "#07090D", roughness: 0.15, metalness: 0.4 }),
    ceramic: std({ color: "#F5F3EF", roughness: 0.3 }),
    paper: std({ color: "#F4F1EA", roughness: 0.9 }),
    chrome: std({ color: "#E6E8EB", roughness: 0.12, metalness: 1 }),
    blackMatte: std({ color: "#141518", roughness: 0.6 }),
    bookA: std({ color: "#7B3F2A", roughness: 0.8 }), bookB: std({ color: "#2D4A6B", roughness: 0.8 }), bookC: std({ color: "#C9B793", roughness: 0.8 }), bookD: std({ color: "#3E5A44", roughness: 0.8 }),
  };
}

/** UV em metros, projetada pela face dominante (piso/teto: x,z; paredes: ao longo da parede e altura). */
export function worldUV(g: THREE.BufferGeometry, scale: number) {
  const pos = g.getAttribute("position"), nor = g.getAttribute("normal");
  if (!pos || !nor) return;
  const uv = new Float32Array(pos.count * 2);
  for (let i = 0; i < pos.count; i++) {
    const x = pos.getX(i), y = pos.getY(i), z = pos.getZ(i), ax = Math.abs(nor.getX(i)), ay = Math.abs(nor.getY(i)), az = Math.abs(nor.getZ(i));
    let u: number, v: number;
    if (ay >= ax && ay >= az) { u = x; v = z; } else if (ax >= az) { u = z; v = y; } else { u = x; v = y; }
    uv[i * 2] = u / scale; uv[i * 2 + 1] = v / scale;
  }
  g.setAttribute("uv", new THREE.BufferAttribute(uv, 2));
}

/** Junta geometrias estáticas por material e cria uma malha por material no fim. */
export class StaticBuilder {
  private parts = new Map<THREE.Material, THREE.BufferGeometry[]>();
  private shadows = new Map<THREE.Material, { cast: boolean; receive: boolean }>();
  add(geo: THREE.BufferGeometry, mat: THREE.Material, pos: [number, number, number], rot: [number, number, number] = [0, 0, 0], scale?: [number, number, number], shadow = { cast: true, receive: true }) {
    const m = new THREE.Matrix4().compose(new THREE.Vector3(...pos), new THREE.Quaternion().setFromEuler(new THREE.Euler(...rot)), new THREE.Vector3(...(scale ?? [1, 1, 1])));
    const g = (geo.index ? geo.clone() : geo.clone()).applyMatrix4(m);
    if (!this.parts.has(mat)) this.parts.set(mat, []);
    this.parts.get(mat)!.push(g.index ? g.toNonIndexed() : g);
    const prev = this.shadows.get(mat);
    this.shadows.set(mat, { cast: (prev?.cast ?? false) || shadow.cast, receive: (prev?.receive ?? false) || shadow.receive });
  }
  box(w: number, h: number, d: number, mat: THREE.Material, x: number, y: number, z: number, rotY = 0, shadow?: { cast: boolean; receive: boolean }) {
    this.add(new THREE.BoxGeometry(w, h, d), mat, [x, y, z], [0, rotY, 0], undefined, shadow);
  }
  cyl(rt: number, rb: number, h: number, mat: THREE.Material, x: number, y: number, z: number, seg = 20, rot: [number, number, number] = [0, 0, 0]) {
    this.add(new THREE.CylinderGeometry(rt, rb, h, seg), mat, [x, y, z], rot);
  }
  build(): THREE.Group {
    const group = new THREE.Group();
    for (const [mat, geos] of this.parts) {
      const merged = mergeGeometries(geos.map((g) => { if (!g.getAttribute("uv")) g.setAttribute("uv", new THREE.BufferAttribute(new Float32Array(g.getAttribute("position").count * 2), 2)); return g; }), false);
      if (!merged) continue;
      const sc = (mat as THREE.MeshStandardMaterial).userData?.uvScale as number | undefined;
      if (sc) worldUV(merged, sc);
      merged.computeBoundingSphere();
      const mesh = new THREE.Mesh(merged, mat);
      const sh = this.shadows.get(mat)!;
      mesh.castShadow = sh.cast && !(mat as THREE.MeshStandardMaterial).transparent;
      mesh.receiveShadow = sh.receive;
      group.add(mesh);
      for (const g of geos) g.dispose();
    }
    this.parts.clear();
    return group;
  }
}

/** Placa de texto (sprite), nítida e discreta. */
export function textSprite(text: string, o: { height?: number; color?: string; bg?: string; weight?: number; font?: "display" | "sans" } = {}) {
  const px = 56, pad = 26, lineH = 76;
  const family = o.font === "display" ? `"Sora Variable", Sora, Manrope, system-ui, sans-serif` : `"Manrope Variable", Manrope, system-ui, sans-serif`;
  const font = `${o.weight ?? 650} ${px}px ${family}`;
  const c = document.createElement("canvas");
  const ctx = c.getContext("2d")!;
  ctx.font = font;
  const w = Math.ceil(ctx.measureText(text).width + pad * 2);
  c.width = w; c.height = lineH + 16;
  ctx.font = font;
  if (o.bg) { ctx.fillStyle = o.bg; ctx.beginPath(); ctx.roundRect(2, 2, w - 4, c.height - 4, 22); ctx.fill(); }
  ctx.fillStyle = o.color ?? "#141B2D"; ctx.textBaseline = "middle";
  ctx.fillText(text, pad, c.height / 2 + 3);
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace; tex.anisotropy = 4;
  const sprite = new THREE.Sprite(new THREE.SpriteMaterial({ map: tex, transparent: true, depthWrite: false, depthTest: true }));
  const h = o.height ?? 0.5;
  sprite.scale.set((w / c.height) * h, h, 1);
  sprite.renderOrder = 5;
  return sprite;
}

export function disposeTree(root: THREE.Object3D) {
  root.traverse((o) => {
    const m = o as THREE.Mesh;
    m.geometry?.dispose();
    const mat = m.material as THREE.Material | THREE.Material[] | undefined;
    for (const x of Array.isArray(mat) ? mat : mat ? [mat] : []) {
      for (const v of Object.values(x)) if (v instanceof THREE.Texture) v.dispose();
      x.dispose();
    }
  });
}
