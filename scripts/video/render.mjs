// Uso: node render.mjs stills 120,450,...   |   node render.mjs segs 0,2,4
import { openFilm } from "./lib.mjs";
import { SEGS, FPS, N, DURATION, rangeOf, tourTime } from "./edl.mjs";
import fs from "node:fs";
import { spawn } from "node:child_process";
const OUT = process.env.OUT ?? "/tmp/video";

const [mode, list] = process.argv.slice(2);
const quality = process.env.Q ?? "media";
const { browser, page } = await openFilm({ quality });
await page.evaluate((cfg) => { window.__ovcfg = cfg; }, {
  duration: DURATION,
  segs: SEGS.map((s) => ({ key: s.key, t0: s.t0, t1: s.t1, card: s.card ?? null })),
  stmt: [["17", "agentes de IA"], ["11", "departamentos"], ["1", "sede digital"]],
});
await page.addScriptTag({ content: fs.readFileSync(new URL("./overlay.js", import.meta.url), "utf8") });
await page.evaluate(async () => {
  await Promise.all(['700 100px "Sora Variable"', '600 20px "Sora Variable"', '500 20px "Manrope Variable"'].map((f) => document.fonts.load(f)));
  await document.fonts.ready;
});
console.log("fontes:", await page.evaluate(() => [document.fonts.check('700 100px "Sora Variable"'), document.fonts.check('500 20px "Manrope Variable"')]));

const segOf = (f) => { for (let k = SEGS.length - 1; k >= 0; k--) if (f >= SEGS[k].F0) return k; return 0; };
async function draw(T, t, keep, render3d = true) {
  await page.evaluate(([T, t, keep, r]) => {
    window.__bmExperience.seekTime(T, keep);
    window.__overlay(t);
    if (r) window.__vstep(1 / 30);
  }, [T, t, keep, render3d]);
  return page.screenshot({ type: "jpeg", quality: 92 });
}
async function preroll(k, f) {
  for (let i = 10; i >= 1; i--) await page.evaluate(([T, first]) => { window.__bmExperience.seekTime(T, !first); window.__vstep(1 / 30); }, [tourTime(k, f - i), i === 10]);
}

if (mode === "stills") {
  fs.mkdirSync(`${OUT}/stills`, { recursive: true });
  for (const f of list.split(",").map(Number)) {
    const k = segOf(f);
    await preroll(k, f);
    const jpg = await draw(tourTime(k, f), f / FPS, true);
    fs.writeFileSync(`${OUT}/stills/${String(f).padStart(5, "0")}.jpg`, jpg);
    console.log("still", f, SEGS[k].key);
  }
} else {
  fs.mkdirSync(`${OUT}/segs`, { recursive: true });
  for (const k of list.split(",").map(Number)) {
    const out = `${OUT}/segs/${String(k).padStart(2, "0")}.mp4`;
    if (fs.existsSync(out)) { console.log("pronto", k); continue; }
    const tmp = out.replace(".mp4", ".tmp.mp4");
    const ff = spawn("ffmpeg", ["-y", "-loglevel", "error", "-f", "image2pipe", "-c:v", "mjpeg", "-framerate", String(FPS), "-i", "-",
      "-c:v", "libx264", "-preset", "veryfast", "-crf", "14", "-pix_fmt", "yuv420p", "-r", String(FPS), tmp], { stdio: ["pipe", "inherit", "inherit"] });
    const done = new Promise((res) => ff.on("close", res));
    const [a, b] = rangeOf(k);
    const t0 = Date.now();
    if (!SEGS[k].still) await preroll(k, a);
    for (let f = a; f < b; f++) {
      const still = SEGS[k].still && f > a;
      const jpg = await draw(tourTime(k, f), f / FPS, !SEGS[k].still, !still);
      if (!ff.stdin.write(jpg)) await new Promise((r) => ff.stdin.once("drain", r));
      if ((f - a) % 60 === 0) console.log(`seg ${k} ${SEGS[k].key} ${f - a}/${b - a} ${((Date.now() - t0) / Math.max(1, f - a)).toFixed(0)}ms/q`);
    }
    ff.stdin.end();
    const code = await done;
    if (code === 0) fs.renameSync(tmp, out); else console.error("ffmpeg falhou", k, code);
    console.log(`seg ${k} feito em ${((Date.now() - t0) / 1000).toFixed(0)} s`);
  }
}
await browser.close();
