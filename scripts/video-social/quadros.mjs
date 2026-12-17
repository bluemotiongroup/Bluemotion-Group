// Revisão: desenha alguns quadros de cada plano (início, meio e fim) para conferir enquadramento e luz.
// Uso: node quadros.mjs [planos separados por vírgula] [frações, ex.: 0,0.5,1]
import { openSede, setTime, step, frame } from "./lib.mjs";
import { SHOTS, camAt } from "./plano.mjs";
import fs from "node:fs";

const OUT = process.env.OUT ?? "/tmp/social";
const only = process.argv[2] ? process.argv[2].split(",") : null;
const fr = (process.argv[3] ?? "0,0.5,1").split(",").map(Number);
fs.mkdirSync(`${OUT}/quadros`, { recursive: true });
const { browser, page } = await openSede({ quality: process.env.Q ?? "alta" });
for (const s of SHOTS) {
  if (s.still || (only && !only.includes(s.key))) continue;
  await setTime(page, s.time);
  for (const u of fr) {
    const c = camAt(s, u);
    await step(page, { ...c, snap: true }, 0);
    for (let i = 0; i < 4; i++) await step(page, c);
    const t0 = Date.now();
    const jpg = await frame(page, c);
    fs.writeFileSync(`${OUT}/quadros/${s.key}-${u}.jpg`, jpg);
    console.log(s.key, u, `${Date.now() - t0} ms`);
  }
}
await browser.close();
