// Gera as texturas PBR da sede 3D (cor, relevo e rugosidade) a partir de src/app/(app)/sede/scene/textures.ts
// e grava em public/sede/tex/<nome>-{cor,relevo,rugosidade}.jpg. Rode depois de mudar uma textura:
//   PW_CHROME_PATH=/usr/bin/google-chrome node scripts/sede-texturas.mjs
// Usa o Chrome (o desenho é feito em <canvas>, como no navegador) e o esbuild para empacotar o módulo.
import { build } from "esbuild";
import { chromium } from "playwright";
import fs from "node:fs";
import path from "node:path";

const root = path.resolve(path.dirname(new URL(import.meta.url).pathname), "..");
const out = path.join(root, "public/sede/tex");
fs.mkdirSync(out, { recursive: true });
const entry = `
import { TEX_SETS, TEX_MAPS, configureTextures } from "./src/app/(app)/sede/scene/textures";
configureTextures({ anisotropy: 1, big: 1024 });
window.__gerar = (name) => {
  const t = TEX_SETS[name]();
  const has = TEX_MAPS[name];
  if (!!t.normalMap !== has.normal || !!t.roughnessMap !== has.rough) throw new Error("TEX_MAPS não confere com " + name);
  const url = (tx, q) => tx ? tx.image.toDataURL("image/jpeg", q) : null;
  return { cor: url(t.map, 0.9), relevo: url(t.normalMap, 0.92), rugosidade: url(t.roughnessMap, 0.88) };
};
window.__nomes = Object.keys(TEX_SETS);
`;
const bundle = await build({ stdin: { contents: entry, resolveDir: root, loader: "ts" }, bundle: true, format: "iife", write: false, alias: { "@": path.join(root, "src") } });
const browser = await chromium.launch({ executablePath: process.env.PW_CHROME_PATH || undefined });
const page = await browser.newPage();
await page.setContent("<html><body></body></html>");
await page.addScriptTag({ content: bundle.outputFiles[0].text });
const names = await page.evaluate(() => window.__nomes);
let bytes = 0;
for (const name of names) {
  const r = await page.evaluate((n) => window.__gerar(n), name);
  for (const [k, v] of Object.entries(r)) {
    if (!v) continue;
    const buf = Buffer.from(v.split(",")[1], "base64");
    fs.writeFileSync(path.join(out, `${name}-${k}.jpg`), buf);
    bytes += buf.length;
  }
  console.log("ok", name);
}
console.log(`${names.length} conjuntos, ${(bytes / 1024 / 1024).toFixed(1)} MB em ${path.relative(root, out)}`);
await browser.close();
