// Gera src/server/brand/logo.ts a partir de public/marca/bluemotion-logo.png (logo oficial embutida para o PDF).
import fs from "node:fs";
const png = fs.readFileSync(new URL("../public/marca/bluemotion-logo.png", import.meta.url));
const src = fs.readFileSync(new URL("../src/server/brand/logo.ts", import.meta.url), "utf8");
fs.writeFileSync(new URL("../src/server/brand/logo.ts", import.meta.url), src.replace(/LOGO_PNG_BASE64 = "[^"]*"/, `LOGO_PNG_BASE64 = "${png.toString("base64")}"`));
console.log("ok", png.length, "bytes");
