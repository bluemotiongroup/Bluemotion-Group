// Camada de letreiros (1080x1920, fundo transparente): `mov` grava todos os quadros num .mov com transparência;
// `stills 120,300` grava PNGs desses quadros para revisão.
import { chromium } from "../../node_modules/playwright/index.mjs";
import { SHOTS, FPS, N, DURATION } from "./plano.mjs";
import fs from "node:fs";
import { spawn } from "node:child_process";

const OUT = process.env.OUT ?? "/tmp/social";
const [mode, list] = process.argv.slice(2);
const font = (p) => "data:font/woff2;base64," + fs.readFileSync(new URL(`../../node_modules/@fontsource-variable/${p}`, import.meta.url)).toString("base64");

// Textos do vídeo. A sede da Faria Lima é a sede digital (o prédio não existe): os textos dizem isso com clareza.
export const TEXTS = {
  avenida: { kind: "statement", lines: [{ text: "Essa é a nova sede", at: 0 }, { text: "da ~Bluemotion.", at: 0.28 }] },
  fachada: { kind: "statement", eyebrow: "Avenida Faria Lima · São Paulo", lines: [{ text: "Só tem um detalhe:", at: 0.25 }, { text: "ela não está", at: 1.2 }, { text: "~no ~mapa.", at: 1.32 }] },
  entrada: { kind: "statement", lines: [{ text: "Ela existe dentro", at: 0 }, { text: "do ~BluemotionOS,", at: 0.3 }, { text: "o nosso sistema.", at: 1.1 }] },
  maquete: { kind: "statement", lines: [{ text: "Cada sala é um", at: 0 }, { text: "departamento.", at: 0.12 }, { text: "Cada mesa, um", at: 1.25 }, { text: "~agente ~de ~IA.", at: 1.37 }] },
  diretoria: { kind: "card", eyebrow: "Diretoria", title: "Jarvis", sub: "Nosso agente de IA que coordena a operação" },
  marketing: { kind: "card", eyebrow: "O que entregamos · 01", title: "Marketing", sub: "Estratégia, conteúdo e campanhas" },
  estudio: { kind: "card", eyebrow: "O que entregamos · 02", title: "Audiovisual", sub: "Roteiro, gravação e edição" },
  eventos: { kind: "card", eyebrow: "O que entregamos · 03", title: "Eventos e mídia LED", sub: "Feiras, ativações, som, luz e telas de LED" },
  tecnologia: { kind: "card", eyebrow: "O que entregamos · 04", title: "Tecnologia e IA", sub: "17 agentes de IA trabalhando juntos" },
  noite: { kind: "statement", lines: [{ text: "De dia ou de noite,", at: 0 }, { text: "a operação continua.", at: 0.7 }] },
  subida: { kind: "statement", lines: [{ text: "Se construímos", at: 0 }, { text: "isso para nós,", at: 0.15 }, { text: "imagine o que", at: 2.1 }, { text: "fazemos pela", at: 2.22 }, { text: "~sua ~marca.", at: 2.34 }] },
  fim: { tag1: "Marketing · Audiovisual · Eventos", tag2: "Mídia · Tecnologia · IA", cta: "Fale com a gente" },
};

const CSS = `
@font-face { font-family: Sora; src: url(${font("sora/files/sora-latin-wght-normal.woff2")}) format("woff2"); font-weight: 100 800; }
@font-face { font-family: Sora; src: url(${font("sora/files/sora-latin-ext-wght-normal.woff2")}) format("woff2"); font-weight: 100 800; unicode-range: U+0100-024F; }
@font-face { font-family: Manrope; src: url(${font("manrope/files/manrope-latin-wght-normal.woff2")}) format("woff2"); font-weight: 200 800; }
html, body { margin: 0; background: transparent; }
#root { position: relative; width: 1080px; height: 1920px; overflow: hidden; color: #fff; -webkit-font-smoothing: antialiased; }
.scrim { position: absolute; left: 0; right: 0; opacity: 0; }
.scrim.top { top: 0; height: 980px; background: linear-gradient(180deg, rgba(3,6,16,.72) 0%, rgba(3,6,16,.5) 38%, rgba(3,6,16,0) 100%); }
.scrim.bot { bottom: 0; height: 1060px; background: linear-gradient(0deg, rgba(3,6,16,.86) 0%, rgba(3,6,16,.62) 42%, rgba(3,6,16,0) 100%); }
.veil { position: absolute; inset: 0; background: #050814; opacity: 0; }
.bug { position: absolute; left: 84px; top: 150px; font: 600 36px/1 Sora; letter-spacing: -0.03em; opacity: 0; }
.dot { color: #5C80FF; }
.block { position: absolute; left: 84px; width: 860px; display: none; }
.block.statement { top: 300px; }
.block.card { top: 1180px; padding-left: 34px; }
.line { display: block; }
.w { display: inline-block; margin-right: .26em; will-change: transform, opacity; }
.hl { color: #8EA7FF; }
.big { font: 700 76px/1.1 Sora; letter-spacing: -0.035em; text-shadow: 0 2px 30px rgba(0,0,0,.35); margin-top: 6px; }
.statement .eyebrow { font: 600 27px/1.2 Sora; letter-spacing: .16em; text-transform: uppercase; color: #C9D3F2; margin-bottom: 22px; }
.card .bar { position: absolute; left: 0; top: 8px; width: 8px; height: calc(100% - 16px); border-radius: 4px; background: var(--acc); transform-origin: 50% 0; transform: scaleY(0); box-shadow: 0 0 24px var(--acc); }
.card .eyebrow { font: 600 27px/1.2 Sora; letter-spacing: .16em; text-transform: uppercase; color: var(--acc); filter: brightness(1.35); margin-bottom: 14px; }
.card .title { font: 700 104px/1.02 Sora; letter-spacing: -0.04em; text-shadow: 0 2px 30px rgba(0,0,0,.4); }
.card .sub { font: 600 42px/1.25 Manrope; color: #E3E9FB; margin-top: 18px; text-shadow: 0 2px 18px rgba(0,0,0,.5); }
.final { position: absolute; inset: 0; display: none; flex-direction: column; align-items: center; justify-content: center; padding-bottom: 140px; box-sizing: border-box; }
.final .logo { font: 600 168px/1 Sora; letter-spacing: -0.045em; text-shadow: 0 6px 60px rgba(61,102,245,.45); }
.final .tag { font: 600 44px/1.38 Manrope; color: #D6DEF7; }
.final .tag:first-of-type { margin-top: 44px; }
.final .cta { margin-top: 64px; font: 600 38px/1 Sora; letter-spacing: -0.01em; padding: 28px 54px; border-radius: 999px; border: 2px solid #5C80FF; background: rgba(61,102,245,.22); box-shadow: 0 0 40px rgba(61,102,245,.35); }
`;

const browser = await chromium.launch({ executablePath: process.env.PW_CHROME_PATH || undefined });
const page = await browser.newPage({ viewport: { width: 1080, height: 1920 }, deviceScaleFactor: 1 });
await page.setContent(`<!doctype html><html lang="pt-BR"><head><meta charset="utf-8"><style>${CSS}</style></head><body><div id="root"></div></body></html>`);
await page.evaluate((cfg) => { window.__cfg = cfg; }, {
  duration: DURATION,
  shots: SHOTS.map((s) => ({ key: s.key, t0: s.t0, t1: s.t1, accent: s.accent ?? null })),
  texts: TEXTS,
});
await page.addScriptTag({ content: fs.readFileSync(new URL("./letreiros.js", import.meta.url), "utf8") });
await page.evaluate(async () => { await Promise.all(['700 80px Sora', '600 40px Manrope'].map((f) => document.fonts.load(f))); await document.fonts.ready; });
console.log("fontes:", await page.evaluate(() => [document.fonts.check("700 80px Sora"), document.fonts.check("600 40px Manrope")]));

const shoot = async (f) => { await page.evaluate((t) => window.__draw(t), f / FPS); return page.screenshot({ type: "png", omitBackground: true }); };

if (mode === "stills") {
  fs.mkdirSync(`${OUT}/letreiros`, { recursive: true });
  for (const f of list.split(",").map(Number)) fs.writeFileSync(`${OUT}/letreiros/${String(f).padStart(5, "0")}.png`, await shoot(f));
} else {
  const out = `${OUT}/letreiros.mov`, tmp = `${OUT}/letreiros.tmp.mov`;
  const ff = spawn("ffmpeg", ["-y", "-loglevel", "error", "-f", "image2pipe", "-c:v", "png", "-framerate", String(FPS), "-i", "-",
    "-c:v", "png", "-pix_fmt", "rgba", "-r", String(FPS), "-f", "mov", tmp], { stdio: ["pipe", "inherit", "inherit"] });
  const done = new Promise((res) => ff.on("close", res));
  const t0 = Date.now();
  for (let f = 0; f < N; f++) {
    const png = await shoot(f);
    if (!ff.stdin.write(png)) await new Promise((r) => ff.stdin.once("drain", r));
    if (f % 150 === 0) console.log(`letreiros ${f}/${N} ${((Date.now() - t0) / Math.max(1, f)).toFixed(0)} ms/q`);
  }
  ff.stdin.end();
  if ((await done) === 0) fs.renameSync(tmp, out); else console.error("ffmpeg falhou");
}
await browser.close();
