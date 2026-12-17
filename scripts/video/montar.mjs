// Montagem final: junta os trechos com transições de 1/3 s nos cortes (que caem no compasso da trilha),
// aplica a correção de cor e coloca a trilha. Saída: H.264 1080p30 + AAC.
import { SEGS, FPS, H } from "./edl.mjs";
import { spawnSync } from "node:child_process";
import fs from "node:fs";

const DIR = process.env.OUT ?? "/tmp/video";
const out = process.argv[2] ?? `${DIR}/Bluemotion - apresentacao.mp4`;
const files = SEGS.map((_, k) => `${DIR}/segs/${String(k).padStart(2, "0")}.mp4`);
for (const f of files) if (!fs.existsSync(f)) throw new Error("falta " + f);
const d = (2 * H) / FPS;
const parts = [];
let prev = "0:v";
for (let k = 1; k < SEGS.length; k++) {
  const off = ((SEGS[k].F0 - H) / FPS).toFixed(4);
  const lab = k === SEGS.length - 1 ? "vx" : `v${k}`;
  parts.push(`[${prev}][${k}:v]xfade=transition=fade:duration=${d.toFixed(4)}:offset=${off}[${lab}]`);
  prev = lab;
}
const grade = "hqdn3d=1.5:1.5:5:5,curves=all='0/0.02 0.25/0.21 0.5/0.49 0.75/0.79 1/0.97',eq=saturation=1.15,colorbalance=bs=0.04:rh=0.025:bh=-0.02,format=yuv420p";
parts.push(`[vx]${grade}[v]`);
const args = ["-y", "-hide_banner", "-loglevel", "error"];
for (const f of files) args.push("-i", f);
args.push("-i", `${DIR}/trilha.wav`, "-filter_complex", parts.join(";"), "-map", "[v]", "-map", `${files.length}:a`,
  "-c:v", "libx264", "-preset", "medium", "-crf", "20", "-maxrate", "10M", "-bufsize", "20M", "-profile:v", "high", "-r", String(FPS),
  "-c:a", "aac", "-b:a", "192k", "-shortest", "-movflags", "+faststart", out);
const r = spawnSync("ffmpeg", args, { stdio: "inherit" });
process.exit(r.status ?? 1);
