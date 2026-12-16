import * as THREE from "three";
import { mergeGeometries } from "three/addons/utils/BufferGeometryUtils.js";

/**
 * Base da cena da Sede: paleta de materiais (arquitetura corporativa, sem cara de jogo), texturas procedurais
 * leves (nada é baixado da internet) e o "StaticBuilder", que junta todos os móveis e paredes que não se mexem
 * numa malha por material. Isso derruba o número de chamadas de desenho e mantém a sede leve em notebooks.
 */

export const BRAND = "#2F5BFF";
export const STUDIO = "#0E1A3B";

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

export function woodTexture() {
  return canvasTexture(512, 512, (ctx, w, h) => {
    const r = rng(7);
    ctx.fillStyle = "#B88B5E"; ctx.fillRect(0, 0, w, h);
    const plank = 64;
    for (let y = 0; y < h; y += plank) {
      const tone = 0.9 + r() * 0.2;
      ctx.fillStyle = `rgb(${Math.round(184 * tone)},${Math.round(139 * tone)},${Math.round(94 * tone)})`;
      ctx.fillRect(0, y, w, plank - 2);
      for (let i = 0; i < 18; i++) {
        ctx.strokeStyle = `rgba(90,58,30,${0.05 + r() * 0.07})`; ctx.lineWidth = 1 + r() * 2;
        ctx.beginPath(); const yy = y + r() * plank; ctx.moveTo(0, yy); ctx.bezierCurveTo(w * 0.3, yy + (r() - 0.5) * 8, w * 0.7, yy + (r() - 0.5) * 8, w, yy); ctx.stroke();
      }
      ctx.fillStyle = "rgba(60,40,20,0.35)"; ctx.fillRect(0, y + plank - 2, w, 2);
      const cut = r() * w; ctx.fillRect(cut, y, 2, plank - 2);
    }
  }, [6, 6]);
}

export function concreteTexture() {
  return canvasTexture(512, 512, (ctx, w, h) => {
    const r = rng(11);
    ctx.fillStyle = "#D7DADF"; ctx.fillRect(0, 0, w, h);
    for (let i = 0; i < 2600; i++) {
      const g = 200 + Math.round(r() * 30);
      ctx.fillStyle = `rgba(${g},${g},${g + 4},${0.15 + r() * 0.2})`;
      const s = 1 + r() * 3; ctx.fillRect(r() * w, r() * h, s, s);
    }
    ctx.strokeStyle = "rgba(120,126,136,0.25)"; ctx.lineWidth = 2;
    ctx.strokeRect(0, 0, w, h);
  }, [10, 10]);
}

export function carpetTexture(hex: string) {
  return canvasTexture(256, 256, (ctx, w, h) => {
    const r = rng(23);
    ctx.fillStyle = hex; ctx.fillRect(0, 0, w, h);
    for (let i = 0; i < 4000; i++) { ctx.fillStyle = `rgba(0,0,0,${r() * 0.05})`; ctx.fillRect(r() * w, r() * h, 1, 1); }
    for (let i = 0; i < 2000; i++) { ctx.fillStyle = `rgba(255,255,255,${r() * 0.05})`; ctx.fillRect(r() * w, r() * h, 1, 1); }
  }, [8, 8]);
}

/** Fundo da cena: céu claro de fim de tarde, discreto. */
export function skyTexture() {
  return canvasTexture(16, 512, (ctx, w, h) => {
    const g = ctx.createLinearGradient(0, 0, 0, h);
    // Hora azul: o céu da sede combina com o estúdio à noite do sistema
    g.addColorStop(0, "#03050E"); g.addColorStop(0.5, "#0A1130"); g.addColorStop(0.85, "#1B1F4A"); g.addColorStop(1, "#2E2756");
    ctx.fillStyle = g; ctx.fillRect(0, 0, w, h);
  });
}

/** Logotipo em texto (wordmark), usado na recepção e na fachada. */
export function wordmarkTexture(light = false) {
  return canvasTexture(1024, 256, (ctx, w, h) => {
    ctx.clearRect(0, 0, w, h);
    ctx.font = `700 150px "Sora Variable", Sora, Manrope, system-ui, sans-serif`;
    ctx.textBaseline = "middle";
    const text = "bluemotion";
    const tw = ctx.measureText(text).width;
    const x = (w - tw) / 2 - 20;
    ctx.fillStyle = light ? "#FFFFFF" : STUDIO;
    ctx.fillText(text, x, h / 2 + 6);
    ctx.fillStyle = BRAND;
    ctx.beginPath(); ctx.arc(x + tw + 34, h / 2 + 40, 18, 0, Math.PI * 2); ctx.fill();
  });
}

export type Mats = ReturnType<typeof createMaterials>;

export function createMaterials() {
  const std = (o: THREE.MeshStandardMaterialParameters) => new THREE.MeshStandardMaterial(o);
  return {
    ground: std({ color: "#1B2133", roughness: 1 }),
    plaza: std({ color: "#7B8396", map: concreteTexture(), roughness: 0.9 }),
    lawn: std({ color: "#4E6A4C", roughness: 1 }),
    concrete: std({ color: "#FFFFFF", map: concreteTexture(), roughness: 0.82 }),
    corridor: std({ color: "#ECEEF1", roughness: 0.55, metalness: 0.02 }),
    wood: std({ color: "#FFFFFF", map: woodTexture(), roughness: 0.62 }),
    carpetGray: std({ color: "#FFFFFF", map: carpetTexture("#C9CED6"), roughness: 1 }),
    carpetBlue: std({ color: "#FFFFFF", map: carpetTexture("#B9C6E4"), roughness: 1 }),
    studioFloor: std({ color: "#2B2F38", roughness: 0.7 }),
    cyclorama: std({ color: "#F7F7F5", roughness: 0.95 }),
    wall: std({ color: "#F3F4F6", roughness: 0.9 }),
    /** Paredes sólidas ficam translúcidas na visão geral (raio X) e opacas quando se entra na sala. */
    wallSolid: std({ color: "#EEF0F3", roughness: 0.9, transparent: true, opacity: 0.35 }),
    glass: new THREE.MeshPhysicalMaterial({ color: "#CFE0F2", roughness: 0.06, metalness: 0, transparent: true, opacity: 0.16, envMapIntensity: 1.4, depthWrite: false, side: THREE.DoubleSide }),
    frame: std({ color: "#2A2F3A", roughness: 0.35, metalness: 0.6 }),
    steel: std({ color: "#AEB4BD", roughness: 0.3, metalness: 0.85 }),
    deskTop: std({ color: "#F4F3F0", roughness: 0.38 }),
    oak: std({ color: "#C9A27A", roughness: 0.5 }),
    walnut: std({ color: "#6E4B32", roughness: 0.45 }),
    graphite: std({ color: "#2B303A", roughness: 0.5, metalness: 0.2 }),
    fabric: std({ color: "#3A4250", roughness: 0.95 }),
    fabricWarm: std({ color: "#B79770", roughness: 0.92 }),
    fabricBlue: std({ color: "#2D4A8A", roughness: 0.92 }),
    leather: std({ color: "#5A3E2B", roughness: 0.55 }),
    white: std({ color: "#FAFAFA", roughness: 0.6 }),
    pot: std({ color: "#E5E2DD", roughness: 0.8 }),
    potDark: std({ color: "#3B3F46", roughness: 0.7 }),
    leaf: std({ color: "#3E7B4F", roughness: 0.85 }),
    leafLight: std({ color: "#5E9B5B", roughness: 0.85 }),
    bezel: std({ color: "#11151C", roughness: 0.4, metalness: 0.3 }),
    lightPanel: std({ color: "#FFFFFF", emissive: new THREE.Color("#FFF6E8"), emissiveIntensity: 1.25, roughness: 0.4 }),
    /** Pendentes sobre as mesas: só aparecem na altura dos olhos (de cima, viram barras soltas no ar). */
    pendant: std({ color: "#FFFFFF", emissive: new THREE.Color("#FFF6E8"), emissiveIntensity: 1.25, roughness: 0.4 }),
    cord: std({ color: "#2A2F3A", roughness: 0.6 }),
    brand: std({ color: BRAND, emissive: new THREE.Color(BRAND), emissiveIntensity: 0.8, roughness: 0.4 }),
    brandMatte: std({ color: BRAND, roughness: 0.5 }),
    studioNavy: std({ color: STUDIO, roughness: 0.6 }),
    rack: std({ color: "#1A1F28", roughness: 0.45, metalness: 0.5 }),
    coffee: std({ color: "#2A1D14", roughness: 0.4 }),
  };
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
      const merged = mergeGeometries(geos, false);
      if (!merged) continue;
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
