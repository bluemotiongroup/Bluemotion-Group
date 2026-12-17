// Roteiro do vídeo vertical (Reels, TikTok, Shorts): planos de câmera na sede da Faria Lima, cada um com duração
// inteira em compassos da trilha (104 BPM), para os cortes caírem no tempo forte. Coordenadas da cena: +z aponta
// para a avenida, x para o oeste; o prédio vai de x -36 a 36 e de z -24 a 24 (fachada em z 24).
export const FPS = 30;
export const BPM = 104;
export const BAR = (60 / BPM) * 4; // 2,3077 s

const ACC = { diretoria: "#3D66F5", marketing: "#EC4899", criacao: "#A855F7", estudio: "#8B5CF6", eventos: "#F97316", tecnologia: "#06B6D4" };

export const SHOTS = [
  { key: "avenida", bars: 2, time: "fim-de-tarde", ease: "linear",
    keys: [{ p: [140, 15, 50], l: [20, 9, 36], fov: 62 }, { p: [78, 9, 47], l: [-8, 7, 34], fov: 64 }] },
  { key: "fachada", bars: 2, time: "fim-de-tarde", ease: "linear",
    keys: [{ p: [-24, 2.4, 43], l: [-2, 4.5, 24], fov: 70 }, { p: [-7, 1.9, 35.5], l: [0, 3.6, 24], fov: 72 }] },
  { key: "entrada", bars: 2, time: "fim-de-tarde", ease: "linear",
    keys: [{ p: [0, 1.75, 32], l: [0, 2.4, 10.45], fov: 74 }, { p: [0, 1.85, 18.8], l: [0, 2.35, 10.45], fov: 74 }] },
  { key: "maquete", bars: 2, time: "fim-de-tarde", ease: "linear",
    keys: [{ p: [-38, 30, 40], l: [0, 0, -2], fov: 62 }, { p: [-22, 36, 44], l: [2, 0, -4], fov: 62 }] },
  { key: "diretoria", bars: 2, time: "fim-de-tarde", ease: "linear", accent: ACC.diretoria,
    keys: [{ p: [32.6, 1.7, -20.2], l: [27.5, 1.1, -14.6], fov: 66 }, { p: [30.8, 1.55, -19.3], l: [27.2, 1.15, -14], fov: 66 }] },
  { key: "marketing", bars: 2, time: "fim-de-tarde", ease: "linear", accent: ACC.marketing,
    keys: [{ p: [4.2, 1.75, 5.2], l: [-1.5, 1.0, -1.5], fov: 72 }, { p: [2.0, 1.45, 2.2], l: [-1, 1.3, -4.6], fov: 72 }] },
  { key: "estudio", bars: 2, time: "fim-de-tarde", ease: "linear", accent: ACC.estudio,
    keys: [{ p: [-19.5, 2.0, -9.6], l: [-26, 1.4, -18], fov: 72 }, { p: [-22.2, 1.9, -10.2], l: [-26.6, 1.4, -18.3], fov: 72 }] },
  { key: "eventos", bars: 2, time: "fim-de-tarde", ease: "linear", accent: ACC.eventos,
    keys: [{ p: [-6, 1.6, -10.5], l: [-6, 2.2, -23], fov: 74 }, { p: [-6.8, 1.9, -14.5], l: [-6, 2.1, -23.6], fov: 74 }] },
  { key: "tecnologia", bars: 2, time: "fim-de-tarde", ease: "linear", accent: ACC.tecnologia,
    keys: [{ p: [3.5, 1.8, -9.8], l: [10, 1.2, -16], fov: 72 }, { p: [7.5, 1.6, -11.5], l: [10, 1.5, -22], fov: 72 }] },
  { key: "noite", bars: 2, time: "noite", ease: "linear",
    keys: [{ p: [20, 12, 47], l: [0, 5, 22], fov: 64 }, { p: [85, 18, 53], l: [0, 8, 20], fov: 64 }] },
  { key: "subida", bars: 3, time: "noite", ease: "out",
    keys: [{ p: [-10, 14, 48], l: [0, 2, 10], fov: 60 }, { p: [-30, 62, 70], l: [0, 0, 0], fov: 60 }] },
  { key: "fim", bars: 2, still: true },
];

// Quadros de cada plano (acumulados em compassos, arredondados para o quadro mais próximo)
{
  let cum = 0;
  for (const s of SHOTS) { s.F0 = Math.round(cum * BAR * FPS); cum += s.bars; s.F1 = Math.round(cum * BAR * FPS); s.t0 = s.F0 / FPS; s.t1 = s.F1 / FPS; }
}
export const N = SHOTS[SHOTS.length - 1].F1;
export const DURATION = N / FPS;

const lerp = (a, b, t) => a + (b - a) * t;
const ease = { linear: (u) => u, out: (u) => 1 - Math.pow(1 - u, 2.2), inout: (u) => 0.5 - Math.cos(Math.PI * u) / 2 };

/** Curva Catmull-Rom (centrípeta) pelos pontos; t ∈ [0,1] distribuído pelo comprimento de cada trecho. */
function spline(pts, t) {
  if (pts.length === 1) return pts[0];
  const seg = pts.slice(1).map((p, i) => Math.hypot(p[0] - pts[i][0], p[1] - pts[i][1], p[2] - pts[i][2]) || 1e-6);
  const total = seg.reduce((a, b) => a + b, 0);
  let d = t * total, i = 0;
  while (i < seg.length - 1 && d > seg[i]) { d -= seg[i]; i++; }
  const u = Math.min(1, d / seg[i]);
  const p0 = pts[Math.max(0, i - 1)], p1 = pts[i], p2 = pts[i + 1], p3 = pts[Math.min(pts.length - 1, i + 2)];
  const u2 = u * u, u3 = u2 * u;
  return [0, 1, 2].map((k) => 0.5 * ((2 * p1[k]) + (-p0[k] + p2[k]) * u + (2 * p0[k] - 5 * p1[k] + 4 * p2[k] - p3[k]) * u2 + (-p0[k] + 3 * p1[k] - 3 * p2[k] + p3[k]) * u3));
}

/** Câmera do plano `s` na fração u (0 = primeiro quadro, 1 = último). */
export function camAt(s, u) {
  const e = (ease[s.ease] ?? ease.linear)(Math.max(0, Math.min(1, u)));
  const p = spline(s.keys.map((k) => k.p), e), l = spline(s.keys.map((k) => k.l), e);
  const n = s.keys.length - 1, x = e * n, i = Math.min(n - 1, Math.floor(x)), f = n ? x - i : 0;
  const a = s.keys[i], b = s.keys[Math.min(n, i + 1)];
  return { x: p[0], y: p[1], z: p[2], tx: l[0], ty: l[1], tz: l[2], fov: lerp(a.fov ?? 60, b.fov ?? 60, f), roll: lerp(a.roll ?? 0, b.roll ?? 0, f) };
}

/** Câmera no quadro global f (dentro do plano k). */
export function camOfFrame(k, f) {
  const s = SHOTS[k];
  return camAt(s, (f - s.F0) / Math.max(1, s.F1 - s.F0 - 1));
}
