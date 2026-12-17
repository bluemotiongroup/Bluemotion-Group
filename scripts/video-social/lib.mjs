// Vídeo vertical para redes sociais: abre a sede 3D em 1080x1920, congela o relógio da página e desenha só os
// quadros pedidos, com a câmera conduzida de fora (__bmOffice.shot). A imagem sai direto do canvas (sem interface).
import { chromium } from "../../node_modules/playwright/index.mjs";

export const BASE = process.env.BASE ?? "http://localhost:3300";
export const W = Number(process.env.RW ?? 1080), H = Number(process.env.RH ?? 1920), FPS = 30;

export async function openSede({ quality = "alta", scene = process.env.SCENE ?? "alta" } = {}) {
  const browser = await chromium.launch({
    headless: true, executablePath: process.env.PW_CHROME_PATH || undefined,
    args: ["--enable-unsafe-swiftshader", "--use-angle=swiftshader", "--ignore-gpu-blocklist", "--mute-audio"],
  });
  const ctx = await browser.newContext({ viewport: { width: W, height: H }, deviceScaleFactor: 1, locale: "pt-BR", timezoneId: "America/Sao_Paulo" });
  const page = await ctx.newPage();
  page.on("pageerror", (e) => console.error("pageerror:", e.message));
  // A montagem da cena (sombras, luzes internas, reflexo, torres do horizonte) segue o nível pedido, não o detectado
  await page.addInitScript((q) => { try { localStorage.setItem("bm-sede-hora", "fim-de-tarde"); localStorage.setItem("bm-sede-qualidade", q); } catch {} }, scene);
  await page.goto(BASE + "/login");
  await page.getByLabel("E-mail").fill("admin.e2e@teste.bluemotion.local");
  await page.getByLabel("Senha").fill("Teste-E2E-2026");
  await page.getByRole("button", { name: "Entrar" }).click();
  await page.waitForURL((u) => !u.pathname.startsWith("/login"));
  await page.goto(BASE + "/");
  await page.getByRole("button", { name: "Pular abertura" }).click({ timeout: 8000 }).catch(() => undefined);
  await page.getByTestId("office-canvas").and(page.locator('[data-ready="true"]')).waitFor({ timeout: 120_000 });
  // O canvas ocupa a tela inteira (o ResizeObserver da cena ajusta o desenho para 1080x1920)
  await page.addStyleTag({ content: `[data-testid=office-canvas]{position:fixed!important;inset:0!important;width:${W}px!important;height:${H}px!important;z-index:2147483000!important}` });
  await page.waitForTimeout(800);
  await page.evaluate(() => {
    const realNow = performance.now.bind(performance);
    let vnow = realNow();
    performance.now = () => vnow;
    let seq = 0; let queue = new Map();
    window.requestAnimationFrame = (cb) => { const id = ++seq; queue.set(id, cb); return id; };
    window.cancelAnimationFrame = (id) => { queue.delete(id); };
    window.__vstep = (dt) => {
      vnow += dt * 1000;
      const q = queue; queue = new Map();
      for (const cb of q.values()) { try { cb(vnow); } catch (e) { console.error(e); } }
      return q.size;
    };
  });
  await page.waitForTimeout(400);
  await page.evaluate((q) => { window.__bmOffice.brandPanels(); window.__bmOffice.setQuality(q); window.__vstep(0); window.__vstep(0); }, quality);
  const size = await page.evaluate(() => { const c = document.querySelector("[data-testid=office-canvas] canvas"); return [c.width, c.height]; });
  if (size[0] !== W || size[1] !== H) throw new Error("canvas com tamanho inesperado: " + size.join("x"));
  return { browser, page };
}

/** Hora do dia do plano (refaz o céu, a luz e o reflexo). */
export async function setTime(page, preset) {
  await page.evaluate((p) => { window.__bmOffice.setTime(p); window.__vstep(0); }, preset);
}

/** Avança o relógio sem guardar a imagem (aquece trânsito, portas e exposição antes do corte). */
export async function step(page, cam, dt = 1 / FPS) {
  await page.evaluate(([c, dt]) => { window.__bmOffice.shot(c); window.__vstep(dt); }, [cam, dt]);
}

/** Desenha um quadro com a câmera `cam` e devolve o JPEG (direto do canvas, no mesmo passo do desenho). */
export async function frame(page, cam, dt = 1 / FPS) {
  const b64 = await page.evaluate(([c, dt]) => {
    window.__bmOffice.shot(c);
    window.__vstep(dt);
    return document.querySelector("[data-testid=office-canvas] canvas").toDataURL("image/jpeg", 0.93).slice(23);
  }, [cam, dt]);
  return Buffer.from(b64, "base64");
}
