import * as THREE from "three";

/**
 * Texturas PBR procedurais da sede (cor, relevo e rugosidade), todas desenhadas aqui: nada é baixado de terceiros,
 * não há licença de imagem envolvida e o resultado é igual em toda abertura (ruído determinístico).
 * Cada conjunto devolve `map` (sRGB), `normalMap` (relevo calculado a partir de um mapa de altura) e
 * `roughnessMap`; as fachadas das torres trazem também `metalnessMap` e `emissiveMap` (janelas acesas à noite).
 */

export type TexSet = {
  map: THREE.Texture; normalMap?: THREE.Texture; roughnessMap?: THREE.Texture; metalnessMap?: THREE.Texture; emissiveMap?: THREE.Texture;
};

let ANISO = 8;
let BIG = 1024; // conjuntos principais (pisos); "leve" usa 512
export function configureTextures(o: { anisotropy: number; big: number }) { ANISO = o.anisotropy; BIG = o.big; }

export function rng(seed: number) { let s = seed >>> 0 || 1; return () => ((s = (s * 1664525 + 1013904223) >>> 0) / 4294967296); }

/** Ruído de valor 2D periódico (emenda sem costura na repetição da textura). */
function makeNoise(seed: number, period: number) {
  const r = rng(seed);
  const grid = new Float32Array(period * period);
  for (let i = 0; i < grid.length; i++) grid[i] = r();
  const at = (x: number, y: number) => grid[(((y % period) + period) % period) * period + (((x % period) + period) % period)];
  return (x: number, y: number) => {
    const xi = Math.floor(x), yi = Math.floor(y), xf = x - xi, yf = y - yi;
    const u = xf * xf * (3 - 2 * xf), v = yf * yf * (3 - 2 * yf);
    const a = at(xi, yi), b = at(xi + 1, yi), c = at(xi, yi + 1), d = at(xi + 1, yi + 1);
    return a + (b - a) * u + (c - a) * v + (a - b - c + d) * u * v;
  };
}
/** fbm periódico: x,y em [0,1); base = número de células na primeira oitava. */
function fbm(seed: number, base: number, octaves = 4) {
  const ns = Array.from({ length: octaves }, (_, i) => makeNoise(seed + i * 101, base << i));
  return (x: number, y: number) => {
    let s = 0, a = 0.5, norm = 0;
    for (let i = 0; i < octaves; i++) { s += ns[i](x * (base << i), y * (base << i)) * a; norm += a; a *= 0.5; }
    return s / norm;
  };
}

type Px = (x: number, y: number) => [number, number, number] | number;
function canvasOf(size: number, w = size) { const c = document.createElement("canvas"); c.width = w; c.height = size; return c; }
/** Preenche um canvas pixel a pixel (u,v em [0,1)). Valor único = cinza. */
function paint(c: HTMLCanvasElement, fn: Px) {
  const ctx = c.getContext("2d")!, W = c.width, H = c.height;
  const img = ctx.createImageData(W, H), d = img.data;
  for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
    const v = fn(x / W, y / H), i = (y * W + x) * 4;
    if (typeof v === "number") { const g = Math.max(0, Math.min(255, v * 255)); d[i] = d[i + 1] = d[i + 2] = g; }
    else { d[i] = Math.max(0, Math.min(255, v[0])); d[i + 1] = Math.max(0, Math.min(255, v[1])); d[i + 2] = Math.max(0, Math.min(255, v[2])); }
    d[i + 3] = 255;
  }
  ctx.putImageData(img, 0, 0);
  return c;
}
/** Mapa normal a partir da altura (Sobel, com emenda periódica). */
function normalFrom(height: HTMLCanvasElement, strength: number) {
  const W = height.width, H = height.height;
  const src = height.getContext("2d")!.getImageData(0, 0, W, H).data;
  const h = (x: number, y: number) => src[((((y % H) + H) % H) * W + (((x % W) + W) % W)) * 4] / 255;
  const c = canvasOf(H, W), ctx = c.getContext("2d")!, img = ctx.createImageData(W, H), d = img.data;
  for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
    const dx = (h(x + 1, y - 1) + 2 * h(x + 1, y) + h(x + 1, y + 1)) - (h(x - 1, y - 1) + 2 * h(x - 1, y) + h(x - 1, y + 1));
    const dy = (h(x - 1, y + 1) + 2 * h(x, y + 1) + h(x + 1, y + 1)) - (h(x - 1, y - 1) + 2 * h(x, y - 1) + h(x + 1, y - 1));
    let nx = -dx * strength, ny = dy * strength, nz = 1;
    const l = Math.hypot(nx, ny, nz); nx /= l; ny /= l; nz /= l;
    const i = (y * W + x) * 4;
    d[i] = (nx * 0.5 + 0.5) * 255; d[i + 1] = (ny * 0.5 + 0.5) * 255; d[i + 2] = (nz * 0.5 + 0.5) * 255; d[i + 3] = 255;
  }
  ctx.putImageData(img, 0, 0);
  return c;
}
function tex(c: HTMLCanvasElement, srgb: boolean, repeat?: [number, number]) {
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = srgb ? THREE.SRGBColorSpace : THREE.NoColorSpace;
  t.anisotropy = ANISO;
  t.wrapS = t.wrapT = THREE.RepeatWrapping;
  if (repeat) t.repeat.set(repeat[0], repeat[1]);
  return t;
}
function set(albedo: HTMLCanvasElement, height: HTMLCanvasElement | null, rough: HTMLCanvasElement | null, strength: number, repeat?: [number, number]): TexSet {
  return {
    map: tex(albedo, true, repeat),
    normalMap: height ? tex(normalFrom(height, strength), false, repeat) : undefined,
    roughnessMap: rough ? tex(rough, false, repeat) : undefined,
  };
}
const mix = (a: number, b: number, t: number) => a + (b - a) * t;
const rgb = (hex: string): [number, number, number] => { const n = parseInt(hex.slice(1), 16); return [(n >> 16) & 255, (n >> 8) & 255, n & 255]; };
const shade = (c: [number, number, number], k: number): [number, number, number] => [c[0] * k, c[1] * k, c[2] * k];

/** Concreto polido em placas (juntas finas a cada 1/`cells` da textura). */
export function concretePolished(tone = "#C9C9C4", cells = 2): TexSet {
  const S = BIG, n = fbm(3, 4, 5), sp = fbm(9, 64, 2), base = rgb(tone);
  const joint = (u: number, v: number) => { const a = (u * cells) % 1, b = (v * cells) % 1; return Math.min(a, 1 - a, b, 1 - b) * S / cells; };
  const albedo = paint(canvasOf(S), (u, v) => {
    const k = 0.92 + (n(u, v) - 0.5) * 0.22 + (sp(u, v) > 0.78 ? -0.12 : 0) + (sp(u, v) < 0.18 ? 0.06 : 0);
    return shade(base, joint(u, v) < 1.2 ? k * 0.78 : k);
  });
  const height = paint(canvasOf(S / 2), (u, v) => (joint(u, v) < 1.2 ? 0.2 : 0.6 + (sp(u, v) - 0.5) * 0.08));
  const rough = paint(canvasOf(S / 2), (u, v) => (joint(u, v) < 1.2 ? 0.8 : 0.28 + n(u, v) * 0.22));
  return set(albedo, height, rough, 2.2);
}

/** Assoalho de madeira em réguas compridas (carvalho claro por padrão; tom escuro para nogueira). */
export function woodPlanks(tone = "#B8875A", seed = 7, rows = 8): TexSet {
  const S = BIG, r = rng(seed), base = rgb(tone), grain = fbm(seed + 1, 8, 4), fine = fbm(seed + 2, 64, 2);
  const offsets = Array.from({ length: rows }, () => r()), tones = Array.from({ length: rows * 3 }, () => 0.82 + r() * 0.32);
  const lenSplit = Array.from({ length: rows }, () => 0.35 + r() * 0.4);
  const info = (u: number, v: number) => {
    const row = Math.floor(v * rows), fy = (v * rows) % 1;
    const x = (u + offsets[row]) % 1, seg = x < lenSplit[row] ? 0 : 1;
    const edge = Math.min(fy, 1 - fy) * (S / rows), endEdge = Math.min(Math.abs(x - lenSplit[row]), x, 1 - x) * S;
    return { row, seg, fy, x, gap: edge < 1.1 || endEdge < 1.1 };
  };
  const albedo = paint(canvasOf(S), (u, v) => {
    const p = info(u, v);
    const g = Math.sin((p.fy * 6 + grain(u * 0.5, v) * 9 + p.x * 2) * Math.PI * 2) * 0.5 + 0.5;
    const k = tones[p.row * 3 + p.seg] * (0.86 + g * 0.16 + (fine(u, v) - 0.5) * 0.1);
    return shade(base, p.gap ? k * 0.5 : k);
  });
  const height = paint(canvasOf(S / 2), (u, v) => { const p = info(u, v); return p.gap ? 0.1 : 0.55 + (fine(u, v) - 0.5) * 0.15; });
  const rough = paint(canvasOf(S / 2), (u, v) => { const p = info(u, v); return p.gap ? 0.9 : 0.42 + grain(u, v) * 0.2; });
  return set(albedo, height, rough, 2.6);
}

/** Lâmina de madeira contínua (tampos de mesa, estantes, aparadores): veio longo, sem emendas de assoalho. */
export function woodVeneer(tone = "#B8875A", seed = 31): TexSet {
  const S = 512, base = rgb(tone), g = fbm(seed, 4, 4), fine = fbm(seed + 1, 64, 2), fig = fbm(seed + 2, 2, 3);
  const albedo = paint(canvasOf(S), (u, v) => {
    const w = Math.sin((v * 14 + g(u * 0.3, v) * 5 + fig(u, v) * 2) * Math.PI * 2) * 0.5 + 0.5;
    return shade(base, 0.86 + w * 0.14 + (fine(u, v) - 0.5) * 0.08);
  });
  const rough = paint(canvasOf(256), (u, v) => 0.38 + g(u, v) * 0.18);
  const height = paint(canvasOf(256), (u, v) => fine(u, v) * 0.5 + 0.25);
  return set(albedo, height, rough, 0.8);
}

/** Carpete em placas de 50 cm com veio alternado (padrão "quarter turn"). */
export function carpetTiles(tone = "#7D8794", tiles = 4, seed = 23): TexSet {
  const S = 512, base = rgb(tone), n = fbm(seed, 128, 2), mott = fbm(seed + 5, 4, 3), r = rng(seed);
  const tt = Array.from({ length: tiles * tiles }, () => 0.93 + r() * 0.12);
  const f = (u: number, v: number) => {
    const tx = Math.floor(u * tiles), ty = Math.floor(v * tiles), rot = (tx + ty) % 2;
    const lu = (u * tiles) % 1, lv = (v * tiles) % 1;
    const stripe = Math.sin(((rot ? lu : lv) * 90) * Math.PI) * 0.5 + 0.5;
    const edge = Math.min(lu, 1 - lu, lv, 1 - lv) * (S / tiles);
    return { k: tt[ty * tiles + tx], stripe, edge };
  };
  const albedo = paint(canvasOf(S), (u, v) => { const p = f(u, v); return shade(base, p.k * (0.9 + p.stripe * 0.08 + (n(u, v) - 0.5) * 0.18 + (mott(u, v) - 0.5) * 0.1) * (p.edge < 1 ? 0.88 : 1)); });
  const height = paint(canvasOf(S), (u, v) => { const p = f(u, v); return 0.5 + (n(u, v) - 0.5) * 0.6 + p.stripe * 0.15; });
  return set(albedo, height, null, 1.4, undefined);
}

/** Piso de resina escura (estúdio, palco). */
export function epoxyDark(): TexSet {
  const S = 512, n = fbm(41, 4, 4), fl = fbm(43, 128, 1);
  const albedo = paint(canvasOf(S), (u, v) => { const k = 0.9 + (n(u, v) - 0.5) * 0.2; const f = fl(u, v) > 0.83 ? 1.7 : 1; return shade([46, 49, 56], k * f); });
  const rough = paint(canvasOf(256), (u, v) => 0.22 + n(u, v) * 0.25);
  return set(albedo, null, rough, 0);
}

/** Mármore claro com veios (balcões, recepção). */
export function marble(tone = "#ECEAE6", vein = "#9B9DA3", seed = 51): TexSet {
  const S = 1024, n = fbm(seed, 3, 6), base = rgb(tone), vc = rgb(vein);
  const albedo = paint(canvasOf(S), (u, v) => {
    const t = Math.abs(Math.sin((u * 2 + v * 1.2 + n(u, v) * 3.2) * Math.PI));
    const w = Math.pow(1 - t, 18) * 0.9 + Math.pow(1 - t, 4) * 0.12;
    return [mix(base[0], vc[0], w), mix(base[1], vc[1], w), mix(base[2], vc[2], w)];
  });
  const rough = paint(canvasOf(256), (u, v) => 0.12 + n(u, v) * 0.1);
  return set(albedo, null, rough, 0);
}

/** Granito escuro em placas de 60 cm (praça e calçada do empreendimento). */
export function granitePavers(tone = "#5E6168", cells = 4, seed = 61): TexSet {
  const S = BIG, base = rgb(tone), sp = fbm(seed, 256, 1), n = fbm(seed + 3, 4, 4), r = rng(seed);
  const tt = Array.from({ length: cells * cells }, () => 0.9 + r() * 0.18);
  const f = (u: number, v: number) => { const a = (u * cells) % 1, b = (v * cells) % 1; return { edge: Math.min(a, 1 - a, b, 1 - b) * (S / cells), k: tt[Math.floor(v * cells) * cells + Math.floor(u * cells)] }; };
  const albedo = paint(canvasOf(S), (u, v) => {
    const p = f(u, v), s = sp(u, v);
    const k = p.k * (0.92 + (n(u, v) - 0.5) * 0.14) * (s > 0.7 ? 1.35 : s < 0.25 ? 0.7 : 1);
    return p.edge < 1.6 ? shade(base, 0.45) : shade(base, k);
  });
  const height = paint(canvasOf(S / 2), (u, v) => (f(u, v).edge < 1.6 ? 0.15 : 0.6 + (sp(u, v) - 0.5) * 0.1));
  const rough = paint(canvasOf(S / 2), (u, v) => (f(u, v).edge < 1.6 ? 0.95 : 0.55 + (sp(u, v) - 0.5) * 0.3));
  return set(albedo, height, rough, 2.0);
}

/** Asfalto com agregado e manchas de uso. */
export function asphalt(): TexSet {
  const S = BIG, ag = fbm(71, 256, 1), n = fbm(73, 3, 5), st = fbm(75, 6, 3);
  const albedo = paint(canvasOf(S), (u, v) => { const a = ag(u, v), k = 0.88 + (n(u, v) - 0.5) * 0.22 + (a - 0.5) * 0.22 - (st(u, v) > 0.68 ? 0.1 : 0); return shade([62, 64, 68], k); });
  const height = paint(canvasOf(S / 2), (u, v) => 0.5 + (ag(u, v) - 0.5) * 0.35);
  const rough = paint(canvasOf(S / 2), (u, v) => 0.82 + (ag(u, v) - 0.5) * 0.12 - (st(u, v) > 0.68 ? 0.15 : 0));
  return set(albedo, height, rough, 0.9);
}

/** Calçada de concreto em placas (padrão das calçadas largas da Faria Lima). */
export function sidewalk(): TexSet {
  const S = 512, cells = 2, n = fbm(81, 4, 5), sp = fbm(83, 128, 1), stain = fbm(85, 3, 3);
  const edge = (u: number, v: number) => { const a = (u * cells) % 1, b = (v * cells) % 1; return Math.min(a, 1 - a, b, 1 - b) * (S / cells); };
  const albedo = paint(canvasOf(S), (u, v) => { const k = 0.9 + (n(u, v) - 0.5) * 0.18 + (sp(u, v) > 0.8 ? -0.1 : 0) - (stain(u, v) > 0.7 ? 0.08 : 0); return shade([178, 176, 170], edge(u, v) < 1.4 ? k * 0.7 : k); });
  const height = paint(canvasOf(S), (u, v) => (edge(u, v) < 1.4 ? 0.2 : 0.6 + (sp(u, v) - 0.5) * 0.12));
  const rough = paint(canvasOf(256), (u, v) => 0.78 + (n(u, v) - 0.5) * 0.2);
  return set(albedo, height, rough, 1.8);
}

/** Ripado de madeira (forros e paredes de destaque). Ripas verticais (ao longo de v). */
export function woodSlats(tone = "#A9784E", slats = 16, seed = 91): TexSet {
  const S = 512, base = rgb(tone), g = fbm(seed, 8, 4), r = rng(seed), tt = Array.from({ length: slats }, () => 0.85 + r() * 0.3);
  const f = (u: number) => { const i = Math.floor(u * slats), fx = (u * slats) % 1; return { i, gap: fx > 0.78 }; };
  const albedo = paint(canvasOf(S), (u, v) => { const p = f(u); if (p.gap) return shade(base, 0.18); const gr = Math.sin((v * 10 + g(u, v) * 6) * Math.PI * 2) * 0.5 + 0.5; return shade(base, tt[p.i] * (0.85 + gr * 0.15)); });
  const height = paint(canvasOf(S), (u) => (f(u).gap ? 0 : 0.8));
  const rough = paint(canvasOf(256), (u, v) => (f(u).gap ? 1 : 0.55 + g(u, v) * 0.15));
  return set(albedo, height, rough, 4.5);
}

/** Feltro acústico / tecido. */
export function felt(tone = "#4A5262", seed = 101): TexSet {
  const S = 512, base = rgb(tone), n = fbm(seed, 128, 2), m = fbm(seed + 1, 6, 3);
  const albedo = paint(canvasOf(S), (u, v) => shade(base, 0.9 + (n(u, v) - 0.5) * 0.22 + (m(u, v) - 0.5) * 0.08));
  const height = paint(canvasOf(S), (u, v) => n(u, v));
  return set(albedo, height, null, 1.2);
}

/** Pintura/gesso com textura quase imperceptível (paredes e forros). */
export function plaster(tone = "#F1F0EC", seed = 111): TexSet {
  const S = 512, base = rgb(tone), n = fbm(seed, 32, 3), m = fbm(seed + 1, 3, 3);
  const albedo = paint(canvasOf(S), (u, v) => shade(base, 0.97 + (m(u, v) - 0.5) * 0.05 + (n(u, v) - 0.5) * 0.02));
  const height = paint(canvasOf(S), (u, v) => n(u, v));
  return set(albedo, height, null, 0.6);
}

/** Metal escovado (perfis, puxadores, luminárias). */
export function brushed(tone = "#A8ADB4", seed = 121): TexSet {
  const S = 512, base = rgb(tone), r = rng(seed), lines = Array.from({ length: S }, () => r());
  const albedo = paint(canvasOf(S), (_u, v) => shade(base, 0.9 + lines[Math.floor(v * S)] * 0.16));
  const rough = paint(canvasOf(S), (_u, v) => 0.28 + lines[Math.floor(v * S)] * 0.18);
  return set(albedo, null, rough, 0);
}

/** Grama de jardim (praças e canteiros). */
export function grass(): TexSet {
  const S = 512, n = fbm(131, 128, 2), m = fbm(133, 4, 4);
  const albedo = paint(canvasOf(S), (u, v) => { const k = 0.75 + n(u, v) * 0.45, t = m(u, v); return [mix(58, 92, t) * k, mix(92, 118, t) * k, mix(42, 52, t) * k]; });
  const height = paint(canvasOf(S), (u, v) => n(u, v));
  return set(albedo, height, null, 1.5);
}

/**
 * Fachada de torre corporativa (pele de vidro). A textura cobre `cols` módulos × `floors` andares; a geometria
 * das torres usa UV em metros para que cada módulo tenha a largura e o andar a altura certos.
 * Vidro: metalness alta e rugosidade baixa (espelha o céu); montantes de alumínio; faixa opaca na laje.
 * emissiveMap: janelas acesas à noite, com variação de tom e de andar (escritórios vazios ficam escuros).
 */
export function curtainWall(o: { glass: string; mullion: string; spandrel: string; cols: number; floors: number; band: number; seed: number; lit?: number; vertical?: boolean }): TexSet {
  const W = 512, H = 512, r = rng(o.seed), g = rgb(o.glass), mu = rgb(o.mullion), sp = rgb(o.spandrel), n = fbm(o.seed, 4, 3);
  const cell = (u: number, v: number) => {
    const cx = (u * o.cols) % 1, cy = (v * o.floors) % 1;
    const mw = o.vertical ? 0.08 : 0.04;
    return { mull: cx < mw || cx > 1 - mw * 0.4, slab: cy > 1 - o.band, cx, cy, col: Math.floor(u * o.cols), fl: Math.floor(v * o.floors) };
  };
  const tint = Array.from({ length: o.cols * o.floors }, () => 0.85 + r() * 0.3);
  const albedo = paint(canvasOf(H, W), (u, v) => {
    const c = cell(u, v);
    if (c.mull) return mu;
    if (c.slab) return shade(sp, 0.95 + (n(u, v) - 0.5) * 0.1);
    const k = tint[c.fl * o.cols + c.col] * (0.85 + (1 - c.cy) * 0.25);
    return shade(g, k);
  });
  const rough = paint(canvasOf(H / 2, W / 2), (u, v) => { const c = cell(u, v); return c.mull ? 0.38 : c.slab ? 0.7 : 0.04 + (n(u, v) - 0.5) * 0.04; });
  const metal = paint(canvasOf(H / 2, W / 2), (u, v) => { const c = cell(u, v); return c.mull ? 0.7 : c.slab ? 0.05 : 0.92; });
  const litP = o.lit ?? 0.42;
  const on = Array.from({ length: o.cols * o.floors }, () => (r() < litP ? 0.25 + r() * 0.75 : r() < 0.15 ? 0.08 : 0));
  const warm = Array.from({ length: o.cols * o.floors }, () => r());
  const emis = paint(canvasOf(H / 2, W / 2), (u, v) => {
    const c = cell(u, v);
    if (c.mull || c.slab) return [0, 0, 0];
    const k = on[c.fl * o.cols + c.col] * (0.75 + c.cy * 0.25);
    const w = warm[c.fl * o.cols + c.col];
    return w < 0.65 ? [255 * k, 236 * k, 205 * k] : [215 * k, 230 * k, 255 * k];
  });
  return { map: tex(albedo, true), roughnessMap: tex(rough, false), metalnessMap: tex(metal, false), emissiveMap: tex(emis, true) };
}

/** Cachos de folhas com transparência (copas das árvores e plantas internas), desenhados como cartões cruzados. */
export function foliage(seed = 141, palette = ["#2F5E35", "#3E7343", "#4C8549", "#2A4F2E", "#5B9150"]): THREE.Texture {
  const S = 512, c = canvasOf(S), ctx = c.getContext("2d")!, r = rng(seed);
  ctx.clearRect(0, 0, S, S);
  for (let i = 0; i < 2200; i++) {
    const a = r() * Math.PI * 2, rad = Math.pow(r(), 0.6) * S * 0.47;
    const x = S / 2 + Math.cos(a) * rad, y = S / 2 + Math.sin(a) * rad;
    const len = 6 + r() * 9, wid = len * (0.4 + r() * 0.2);
    ctx.save(); ctx.translate(x, y); ctx.rotate(r() * Math.PI * 2);
    const col = rgb(palette[Math.floor(r() * palette.length)]), k = 0.75 + r() * 0.45;
    ctx.fillStyle = `rgb(${col[0] * k},${col[1] * k},${col[2] * k})`;
    ctx.beginPath(); ctx.ellipse(0, 0, len, wid, 0, 0, Math.PI * 2); ctx.fill();
    ctx.strokeStyle = `rgba(20,40,20,0.35)`; ctx.lineWidth = 1; ctx.beginPath(); ctx.moveTo(-len, 0); ctx.lineTo(len, 0); ctx.stroke();
    ctx.restore();
  }
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = ANISO;
  return t;
}

/** Quadros abstratos (arte nas paredes), cada semente gera uma composição diferente com a paleta da marca. */
export function artwork(seed: number, w = 512, h = 640): THREE.Texture {
  const c = canvasOf(h, w), ctx = c.getContext("2d")!, r = rng(seed);
  const palettes = [["#0E1A3B", "#2F5BFF", "#F2EDE4", "#C9A27A", "#E8B04A"], ["#F3EFE8", "#1D2B4F", "#B4532A", "#D9C3A5", "#3C6E71"], ["#101214", "#F5F2EC", "#2F5BFF", "#8C8F94", "#E2D7C6"]];
  const p = palettes[seed % palettes.length];
  ctx.fillStyle = p[seed % 2 ? 2 : 0]; ctx.fillRect(0, 0, w, h);
  const kind = seed % 3;
  if (kind === 0) {
    for (let i = 0; i < 5; i++) { ctx.fillStyle = p[(i + 1) % p.length]; ctx.globalAlpha = 0.85; ctx.fillRect(r() * w * 0.5, r() * h * 0.6, w * (0.25 + r() * 0.5), h * (0.1 + r() * 0.35)); }
  } else if (kind === 1) {
    for (let i = 0; i < 4; i++) { ctx.fillStyle = p[(i + 2) % p.length]; ctx.globalAlpha = 0.9; ctx.beginPath(); ctx.arc(w * (0.2 + r() * 0.6), h * (0.2 + r() * 0.6), w * (0.1 + r() * 0.3), 0, Math.PI * 2); ctx.fill(); }
  } else {
    ctx.lineWidth = 6;
    for (let i = 0; i < 26; i++) { ctx.strokeStyle = p[(i % (p.length - 1)) + 1]; ctx.globalAlpha = 0.8; ctx.beginPath(); const y = (i / 26) * h; ctx.moveTo(0, y); ctx.bezierCurveTo(w * 0.3, y + (r() - 0.5) * 120, w * 0.7, y + (r() - 0.5) * 120, w, y + (r() - 0.5) * 40); ctx.stroke(); }
  }
  ctx.globalAlpha = 1;
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = ANISO;
  return t;
}

/** Placa de texto genérica (sinalização), sem marca de terceiros. */
export function signTexture(text: string, o: { w?: number; h?: number; bg: string; fg: string; font?: string }): THREE.Texture {
  const w = o.w ?? 512, h = o.h ?? 128, c = canvasOf(h, w), ctx = c.getContext("2d")!;
  ctx.fillStyle = o.bg; ctx.fillRect(0, 0, w, h);
  ctx.fillStyle = o.fg; ctx.font = o.font ?? `700 ${Math.round(h * 0.5)}px "Manrope Variable", Manrope, system-ui, sans-serif`;
  ctx.textAlign = "center"; ctx.textBaseline = "middle"; ctx.fillText(text, w / 2, h / 2 + 2);
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = ANISO;
  return t;
}

/**
 * Conjuntos com nome, gerados uma vez por `scripts/sede-texturas.mjs` como arquivos em /public/sede/tex/
 * (o navegador só baixa e decodifica, sem travar a página para desenhar). As funções acima continuam sendo
 * a fonte: para mudar uma textura, altere aqui e rode o script de novo.
 */
export const TEX_SETS = {
  oak: () => woodPlanks("#B98A5C", 7),
  walnutFloor: () => woodPlanks("#6B4630", 17),
  concrete: () => concretePolished("#C8C7C1"),
  corridor: () => concretePolished("#D9D8D3", 1),
  concreteRaw: () => concretePolished("#A9A8A3", 1),
  slats: () => woodSlats("#A97A50"),
  feltGray: () => felt("#4B5262"),
  feltWarm: () => felt("#B8A58A", 103),
  feltBlue: () => felt("#2E4472", 105),
  feltSage: () => felt("#7E8C7A", 107),
  feltCharcoal: () => felt("#3C3F46", 109),
  plaster: () => plaster(),
  granite: () => granitePavers(),
  stone: () => granitePavers("#7A7C80", 1, 63),
  marble: () => marble(),
  brushed: () => brushed(),
  grass: () => grass(),
  epoxy: () => epoxyDark(),
  carpetGray: () => carpetTiles("#7E8794"),
  carpetBlue: () => carpetTiles("#56688F", 4, 27),
  carpetCharcoal: () => carpetTiles("#4A4E57", 4, 29),
  veneerOak: () => woodVeneer("#BE9166", 31),
  veneerWalnut: () => woodVeneer("#5E3D28", 37),
  asphalt: () => asphalt(),
  sidewalk: () => sidewalk(),
} as const;
export type TexName = keyof typeof TEX_SETS;

/** Quais mapas cada conjunto tem (o script de geração confere). */
export const TEX_MAPS: Record<TexName, { normal: boolean; rough: boolean }> = {
  oak: { normal: true, rough: true }, walnutFloor: { normal: true, rough: true },
  concrete: { normal: true, rough: true }, corridor: { normal: true, rough: true }, concreteRaw: { normal: true, rough: true },
  slats: { normal: true, rough: true },
  feltGray: { normal: true, rough: false }, feltWarm: { normal: true, rough: false }, feltBlue: { normal: true, rough: false }, feltSage: { normal: true, rough: false }, feltCharcoal: { normal: true, rough: false },
  plaster: { normal: true, rough: false }, granite: { normal: true, rough: true }, stone: { normal: true, rough: true },
  marble: { normal: false, rough: true }, brushed: { normal: false, rough: true }, grass: { normal: true, rough: false }, epoxy: { normal: false, rough: true },
  carpetGray: { normal: true, rough: false }, carpetBlue: { normal: true, rough: false }, carpetCharcoal: { normal: true, rough: false },
  veneerOak: { normal: true, rough: true }, veneerWalnut: { normal: true, rough: true },
  asphalt: { normal: true, rough: true }, sidewalk: { normal: true, rough: true },
};

const loader = typeof window !== "undefined" ? new THREE.TextureLoader() : null;
const fileCache = new Map<string, THREE.Texture>();
let LIGHT = false;
/** Nível leve: só a cor (sem relevo e rugosidade), para poupar memória de vídeo. */
export function lightTextures(on: boolean) { LIGHT = on; }
function fileTex(url: string, srgb: boolean) {
  let t = fileCache.get(url);
  if (!t) {
    t = loader!.load(url);
    t.colorSpace = srgb ? THREE.SRGBColorSpace : THREE.NoColorSpace;
    t.wrapS = t.wrapT = THREE.RepeatWrapping;
    fileCache.set(url, t);
  }
  t.anisotropy = ANISO;
  return t;
}
/** Conjunto pronto, carregado dos arquivos gerados (instantâneo; a imagem chega em segundo plano). */
export function sedeTex(name: TexName): TexSet {
  const has = TEX_MAPS[name], base = `/sede/tex/${name}`;
  return {
    map: fileTex(`${base}-cor.jpg`, true),
    normalMap: has.normal && !LIGHT ? fileTex(`${base}-relevo.jpg`, false) : undefined,
    roughnessMap: has.rough && !LIGHT ? fileTex(`${base}-rugosidade.jpg`, false) : undefined,
  };
}
