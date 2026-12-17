// Grava os planos 3D, cada um num MP4 próprio (mesmo tamanho, taxa e codificação), sem letreiros.
// Uso: node render.mjs avenida,entrada,...   (RW/RH: tamanho do desenho; a montagem leva a 1080x1920)
import { openSede, setTime, step, frame, FPS, W, H } from "./lib.mjs";
import { SHOTS, camOfFrame } from "./plano.mjs";
import fs from "node:fs";
import { spawn } from "node:child_process";

const OUT = process.env.OUT ?? "/tmp/social";
const list = process.argv[2].split(",");
fs.mkdirSync(`${OUT}/planos`, { recursive: true });
const { browser, page } = await openSede({ quality: process.env.Q ?? "media", scene: process.env.SCENE ?? "media" });
for (const key of list) {
  const k = SHOTS.findIndex((s) => s.key === key);
  const s = SHOTS[k];
  const out = `${OUT}/planos/${String(k).padStart(2, "0")}-${key}.mp4`;
  if (fs.existsSync(out)) { console.log("pronto", key); continue; }
  const tmp = out.replace(".mp4", ".tmp.mp4");
  const ff = spawn("ffmpeg", ["-y", "-loglevel", "error", "-f", "image2pipe", "-c:v", "mjpeg", "-framerate", String(FPS), "-i", "-",
    "-vf", `scale=${W}:${H}`, "-c:v", "libx264", "-preset", "veryfast", "-crf", "14", "-pix_fmt", "yuv420p", "-r", String(FPS), tmp], { stdio: ["pipe", "inherit", "inherit"] });
  const done = new Promise((res) => ff.on("close", res));
  await setTime(page, s.time);
  const c0 = camOfFrame(k, s.F0);
  await step(page, { ...c0, snap: true }, 0);
  await step(page, c0, 0);
  const t0 = Date.now();
  for (let f = s.F0; f < s.F1; f++) {
    const jpg = await frame(page, camOfFrame(k, f));
    if (!ff.stdin.write(jpg)) await new Promise((r) => ff.stdin.once("drain", r));
    if ((f - s.F0) % 30 === 0) console.log(`${key} ${f - s.F0}/${s.F1 - s.F0} ${((Date.now() - t0) / Math.max(1, f - s.F0)).toFixed(0)} ms/q`);
  }
  ff.stdin.end();
  const code = await done;
  if (code === 0) fs.renameSync(tmp, out); else console.error("ffmpeg falhou", key, code);
  console.log(`${key} feito em ${((Date.now() - t0) / 1000).toFixed(0)} s`);
}
await browser.close();
