// Regrava as imagens fixas da sede (páginas dos departamentos e fundo do login) a partir da cena 3D:
//   1) suba o sistema (next start) com qualquer banco; 2) BASE=http://localhost:3300 node scripts/sede-imagens.mjs
// Usa o gancho __bmOffice.capture (sem agentes, sem números, painéis com a tela da marca) na luz da tarde.
import { chromium } from "playwright";
import fs from "node:fs";
import path from "node:path";
const root = path.resolve(path.dirname(new URL(import.meta.url).pathname), "..");
const BASE = process.env.BASE ?? "http://localhost:3300";
const EMAIL = process.env.EMAIL ?? "admin.e2e@teste.bluemotion.local", SENHA = process.env.SENHA ?? "Teste-E2E-2026";
const rooms = ["atendimento", "comercial", "criacao", "diretoria", "estudio", "eventos", "financeiro", "marketing", "operacoes", "tecnologia"];
const browser = await chromium.launch({ executablePath: process.env.PW_CHROME_PATH || undefined, args: ["--enable-unsafe-swiftshader", "--use-angle=swiftshader", "--ignore-gpu-blocklist"] });
const ctx = await browser.newContext({ viewport: { width: 1600, height: 900 } });
await ctx.addInitScript(() => { try { localStorage.setItem("bm-sede-qualidade", "alta"); } catch { /* */ } });
const page = await ctx.newPage();
await page.goto(BASE + "/login");
await page.getByLabel("E-mail").fill(EMAIL); await page.getByLabel("Senha").fill(SENHA);
await page.getByRole("button", { name: "Entrar" }).click();
await page.waitForURL((u) => !u.pathname.startsWith("/login"), { timeout: 120000 });
await page.getByRole("button", { name: "Pular abertura" }).click({ timeout: 15000 }).catch(() => undefined);
await page.locator('[data-testid="office-canvas"][data-ready="true"]').waitFor({ timeout: 240000 });
await page.evaluate(() => window.__bmOffice.setTime("tarde"));
await page.waitForTimeout(8000); // texturas e reflexos
const save = (file, url) => fs.writeFileSync(path.join(root, "public/sede", file), Buffer.from(url.split(",")[1], "base64"));
for (const r of rooms) { save(`salas/${r}.jpg`, await page.evaluate((k) => window.__bmOffice.capture(k, 2000, 760), r)); console.log("ok", r); }
save("sede-aerea.jpg", await page.evaluate(() => window.__bmOffice.capture("aerea", 1920, 1080)));
console.log("ok aérea");
await browser.close();
