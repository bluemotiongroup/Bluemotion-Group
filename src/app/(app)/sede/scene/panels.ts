import * as THREE from "three";
import type { Panel, Tone } from "@/server/hq/state";
import { STUDIO, withLogo, drawLogo } from "./common";

/**
 * Telas das salas: cada painel é desenhado num canvas com os números reais do sistema (nada animado sem dado).
 * Estilo: vidro escuro da marca (navy), título em Sora, números grandes, barras do funil, lista de eventos e nota.
 */

const TONE: Record<Tone, string> = { ok: "#4ADE80", warn: "#FBBF24", bad: "#F87171", muted: "#94A3B8", brand: "#8FA8FF" };
const DISPLAY = `"Sora Variable", Sora, Manrope, system-ui, sans-serif`;
const SANS = `"Manrope Variable", Manrope, system-ui, sans-serif`;

function fit(ctx: CanvasRenderingContext2D, text: string, max: number) {
  if (ctx.measureText(text).width <= max) return text;
  let t = text;
  while (t.length > 1 && ctx.measureText(`${t}…`).width > max) t = t.slice(0, -1);
  return `${t}…`;
}

function wrap(ctx: CanvasRenderingContext2D, text: string, max: number, maxLines: number) {
  const words = text.split(" ");
  const lines: string[] = [];
  let cur = "";
  for (const w of words) {
    const tryLine = cur ? `${cur} ${w}` : w;
    if (ctx.measureText(tryLine).width > max && cur) { lines.push(cur); cur = w; } else cur = tryLine;
  }
  if (cur) lines.push(cur);
  if (lines.length > maxLines) { lines.length = maxLines; lines[maxLines - 1] = fit(ctx, `${lines[maxLines - 1]}…`, max); }
  return lines;
}

export function drawPanel(ctx: CanvasRenderingContext2D, W: number, H: number, p: Panel, accent: string, at: string, opts: { wordmark?: boolean; logo?: HTMLImageElement } = {}) {
  const u = Math.min(W / 100, H / 56.25); // unidade relativa: painéis muito largos não espremem o conteúdo na vertical
  const g = ctx.createLinearGradient(0, 0, W, H);
  g.addColorStop(0, "#06071A"); g.addColorStop(1, STUDIO);
  ctx.fillStyle = g; ctx.fillRect(0, 0, W, H);
  // luz da lua no canto, como no símbolo da logo
  const rg = ctx.createRadialGradient(W * 0.85, H * 0.1, 0, W * 0.85, H * 0.1, W * 0.6);
  rg.addColorStop(0, "rgba(46,46,224,0.28)"); rg.addColorStop(1, "rgba(46,46,224,0)");
  ctx.fillStyle = rg; ctx.fillRect(0, 0, W, H);
  ctx.fillStyle = accent; ctx.fillRect(0, 0, W, u * 0.6);

  const pad = u * 4;
  let y = pad + u * 2;
  ctx.textBaseline = "alphabetic";
  if (opts.wordmark && opts.logo) {
    // logo oficial no topo do painel da recepção
    drawLogo(ctx, opts.logo, pad, y - u * 1.2, u * 34, u * 8);
    ctx.font = `500 ${u * 2.4}px ${SANS}`; ctx.fillStyle = "#A9B6DA";
    ctx.fillText("Marketing · Audiovisual · Eventos · Mídia · Tecnologia", pad, y + u * 9);
    y += u * 14;
  } else {
    ctx.font = `600 ${u * 4.2}px ${DISPLAY}`; ctx.fillStyle = "#FFFFFF";
    ctx.fillText(fit(ctx, p.title, W * 0.7), pad, y + u * 2.5);
    y += u * 7;
  }
  // relógio "ao vivo" no canto: hora do último dado, não animação
  const time = new Intl.DateTimeFormat("pt-BR", { hour: "2-digit", minute: "2-digit", timeZone: "America/Sao_Paulo" }).format(new Date(at));
  ctx.font = `600 ${u * 2.2}px ${SANS}`; ctx.fillStyle = "#A9B6DA"; ctx.textAlign = "right";
  ctx.fillText(`dados de ${time}`, W - pad, pad + u * 3.2);
  ctx.fillStyle = "#4ADE80"; ctx.beginPath(); ctx.arc(W - pad - ctx.measureText(`dados de ${time}`).width - u * 1.6, pad + u * 2.5, u * 0.7, 0, Math.PI * 2); ctx.fill();
  ctx.textAlign = "left";

  // KPIs em grade
  const kpis = p.kpis.slice(0, 6);
  const cols = kpis.length <= 2 ? kpis.length : kpis.length === 4 ? 2 : 3;
  const gap = u * 1.6;
  const cardW = (W - pad * 2 - gap * (cols - 1)) / Math.max(1, cols);
  const cardH = u * 12;
  kpis.forEach((k, i) => {
    const cx = pad + (i % cols) * (cardW + gap), cy = y + Math.floor(i / cols) * (cardH + gap);
    ctx.fillStyle = "rgba(255,255,255,0.06)"; ctx.beginPath(); ctx.roundRect(cx, cy, cardW, cardH, u * 1.2); ctx.fill();
    ctx.font = `600 ${u * 2.05}px ${SANS}`; ctx.fillStyle = "#A9B6DA";
    ctx.fillText(fit(ctx, k.label, cardW - u * 3), cx + u * 1.5, cy + u * 3.4);
    ctx.font = `700 ${u * (k.value.length > 14 ? 3.4 : 4.6)}px ${DISPLAY}`; ctx.fillStyle = k.tone ? TONE[k.tone] : "#FFFFFF";
    ctx.fillText(fit(ctx, k.value, cardW - u * 3), cx + u * 1.5, cy + u * 8.6);
    if (k.hint) { ctx.font = `500 ${u * 1.75}px ${SANS}`; ctx.fillStyle = "#7F8DB5"; ctx.fillText(fit(ctx, k.hint, cardW - u * 3), cx + u * 1.5, cy + u * 10.9); }
  });
  y += Math.ceil(kpis.length / Math.max(1, cols)) * (cardH + gap) + u * 1;

  const bottomReserve = p.note ? u * 7 : u * 2;
  // Barras (funil) ou lista (eventos)
  if (p.bars && p.bars.length) {
    const bars = p.bars.slice(0, 9);
    const max = Math.max(1, ...bars.map((b) => b.value));
    const room = H - y - bottomReserve;
    const rowH = Math.min(u * 4, room / bars.length);
    bars.forEach((b, i) => {
      const by = y + i * rowH;
      ctx.font = `600 ${Math.min(u * 2, rowH * 0.5)}px ${SANS}`; ctx.fillStyle = "#C7D0EA";
      ctx.fillText(fit(ctx, b.label, W * 0.3), pad, by + rowH * 0.62);
      const bx = pad + W * 0.32, bw = (W - pad - bx - u * 6) * (b.value / max);
      ctx.fillStyle = "rgba(255,255,255,0.08)"; ctx.fillRect(bx, by + rowH * 0.25, W - pad - bx - u * 6, rowH * 0.5);
      ctx.fillStyle = accent; ctx.fillRect(bx, by + rowH * 0.25, Math.max(b.value ? u * 0.6 : 0, bw), rowH * 0.5);
      ctx.fillStyle = "#FFFFFF"; ctx.textAlign = "right"; ctx.fillText(String(b.value), W - pad, by + rowH * 0.62); ctx.textAlign = "left";
    });
  } else if (p.feed && p.feed.length) {
    const room = H - y - bottomReserve;
    const rowH = Math.min(u * 4.2, room / Math.min(p.feed.length, 6));
    p.feed.slice(0, Math.max(1, Math.floor(room / rowH))).forEach((f, i) => {
      const fy = y + i * rowH;
      ctx.fillStyle = f.tone ? TONE[f.tone] : "#8FA8FF"; ctx.beginPath(); ctx.arc(pad + u * 0.8, fy + rowH * 0.45, u * 0.55, 0, Math.PI * 2); ctx.fill();
      ctx.font = `500 ${Math.min(u * 2.1, rowH * 0.5)}px ${SANS}`; ctx.fillStyle = "#DCE3F5";
      ctx.fillText(fit(ctx, f.text, W - pad * 2 - u * 3), pad + u * 2.6, fy + rowH * 0.6);
    });
  }
  if (p.note) {
    ctx.font = `500 ${u * 1.9}px ${SANS}`; ctx.fillStyle = "#94A3C9";
    const lines = wrap(ctx, p.note, W - pad * 2, 2);
    lines.forEach((l, i) => ctx.fillText(l, pad, H - pad - (lines.length - 1 - i) * u * 2.6));
  }
}

export class LivePanel {
  readonly mesh: THREE.Mesh;
  private canvas: HTMLCanvasElement;
  private texture: THREE.CanvasTexture;
  constructor(public zone: string, w: number, h: number, private accent: string, private wordmark = false) {
    this.canvas = document.createElement("canvas");
    this.canvas.width = 1280; this.canvas.height = Math.round(1280 * (h / w));
    this.texture = new THREE.CanvasTexture(this.canvas);
    this.texture.colorSpace = THREE.SRGBColorSpace; this.texture.anisotropy = 8;
    const mat = new THREE.MeshStandardMaterial({ map: this.texture, emissive: new THREE.Color("#FFFFFF"), emissiveMap: this.texture, emissiveIntensity: 0.85, roughness: 0.35 });
    this.mesh = new THREE.Mesh(new THREE.PlaneGeometry(w, h), mat);
    this.mesh.userData.panelZone = zone;
  }
  /** Tela neutra da marca (usada nas imagens fixas das salas, que não podem congelar números de um momento). */
  blank() {
    const ctx = this.canvas.getContext("2d")!, W = this.canvas.width, H = this.canvas.height;
    const paint = (logo?: HTMLImageElement) => {
      const g = ctx.createLinearGradient(0, 0, W, H); g.addColorStop(0, "#06071A"); g.addColorStop(1, STUDIO);
      ctx.fillStyle = g; ctx.fillRect(0, 0, W, H);
      const rg = ctx.createRadialGradient(W * 0.8, H * 0.15, 0, W * 0.8, H * 0.15, W * 0.7);
      rg.addColorStop(0, "rgba(46,46,224,0.32)"); rg.addColorStop(1, "rgba(46,46,224,0)");
      ctx.fillStyle = rg; ctx.fillRect(0, 0, W, H);
      ctx.fillStyle = this.accent; ctx.fillRect(0, 0, W, Math.max(4, H * 0.01));
      if (logo) drawLogo(ctx, logo, W * 0.2, H * 0.3, W * 0.6, H * 0.4);
      this.texture.needsUpdate = true;
    };
    this.last = null;
    paint();
    withLogo((img) => { if (!this.last) paint(img); });
  }
  private last: { p: Panel; at: string } | null = null;
  draw(p: Panel, at: string) {
    this.last = { p, at };
    const paint = (logo?: HTMLImageElement) => {
      if (this.last?.p !== p) return; // já chegou um dado mais novo
      drawPanel(this.canvas.getContext("2d")!, this.canvas.width, this.canvas.height, p, this.accent, at, { wordmark: this.wordmark, logo });
      this.texture.needsUpdate = true;
    };
    paint();
    if (this.wordmark) withLogo(paint);
  }
}
