// Montagem do vídeo vertical: planos 3D em sequência (cortes secos no compasso), cartão final sobre a última imagem
// desfocada, correção de cor, letreiros por cima e trilha. Saída: H.264 1080x1920 30 fps + AAC, pronta para Reels/TikTok/Shorts.
import { SHOTS, FPS, DURATION } from "./plano.mjs";
import { spawnSync } from "node:child_process";
import fs from "node:fs";

const DIR = process.env.OUT ?? "/tmp/social";
const out = process.argv[2] ?? `${DIR}/Bluemotion - sede Faria Lima (vertical).mp4`;
const run = (args) => { const r = spawnSync("ffmpeg", ["-y", "-hide_banner", "-loglevel", "error", ...args], { stdio: "inherit" }); if (r.status !== 0) throw new Error("ffmpeg falhou: " + args.join(" ")); };
const ENC = ["-c:v", "libx264", "-preset", "veryfast", "-crf", "14", "-pix_fmt", "yuv420p", "-r", String(FPS)];

const files = [];
SHOTS.forEach((s, k) => {
  const f = `${DIR}/planos/${String(k).padStart(2, "0")}-${s.key}.mp4`;
  if (s.still) {
    // Cartão final: a última imagem do plano anterior, parada, que desfoca e escurece em meio segundo
    const prev = files[files.length - 1];
    const png = `${DIR}/planos/ultimo.png`;
    run(["-sseof", "-0.05", "-i", prev, "-frames:v", "1", "-update", "1", png]);
    const n = s.F1 - s.F0, d = (n / FPS).toFixed(4);
    const tmp = f.replace(".mp4", ".tmp.mp4");
    run(["-framerate", String(FPS), "-i", png, "-filter_complex",
      `[0:v]format=yuv420p,loop=-1:1,trim=duration=${d},split[a][b];[b]gblur=sigma=28,eq=brightness=-0.06:saturation=0.85[bl];[a][bl]xfade=transition=fade:duration=0.5:offset=0,trim=duration=${d}[v]`,
      "-map", "[v]", ...ENC, "-frames:v", String(n), tmp]);
    fs.renameSync(tmp, f);
  }
  if (!fs.existsSync(f)) throw new Error("falta " + f);
  files.push(f);
});

// Sequência sem reencodar (mesmo tamanho, taxa e codificação em todos os planos)
fs.writeFileSync(`${DIR}/lista.txt`, files.map((f) => `file '${f}'`).join("\n"));
run(["-f", "concat", "-safe", "0", "-i", `${DIR}/lista.txt`, "-c", "copy", `${DIR}/fundo.mp4`]);

const grade = "hqdn3d=1.2:1.2:4:4,curves=all='0/0.025 0.25/0.235 0.5/0.5 0.75/0.78 1/0.975',eq=saturation=1.12,colorbalance=bs=0.035:rh=0.02:bh=-0.015";
run(["-i", `${DIR}/fundo.mp4`, "-i", `${DIR}/letreiros.mov`, "-i", `${DIR}/trilha.wav`,
  "-filter_complex", `[0:v]scale=1080:1920:flags=lanczos,${grade},unsharp=5:5:0.35[bg];[bg][1:v]overlay=0:0:format=auto,format=yuv420p[v]`,
  "-map", "[v]", "-map", "2:a", "-t", DURATION.toFixed(4),
  "-c:v", "libx264", "-preset", "medium", "-crf", "18", "-maxrate", "12M", "-bufsize", "24M", "-profile:v", "high", "-level", "4.2", "-r", String(FPS),
  "-c:a", "aac", "-b:a", "192k", "-ar", "48000", "-movflags", "+faststart", out]);
console.log("ok", out);
