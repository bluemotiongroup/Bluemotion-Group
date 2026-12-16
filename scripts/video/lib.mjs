// Gravação quadro a quadro da Bluemotion Experience: abre o filme, congela o relógio da página e desenha
// só os quadros pedidos (tempo virtual), com a interface do filme escondida e uma camada de letreiros própria.
import { chromium } from "../../node_modules/playwright/index.mjs";

export const BASE = process.env.BASE ?? "http://localhost:3300";
export const W = 1920, H = 1080;

export async function openFilm({ headless = true, w = W, h = H, quality = "alta", brand = true } = {}) {
  const browser = await chromium.launch({
    headless, executablePath: process.env.PW_CHROME_PATH || undefined,
    args: ["--enable-unsafe-swiftshader", "--use-angle=swiftshader", "--ignore-gpu-blocklist", "--autoplay-policy=no-user-gesture-required", "--mute-audio"],
  });
  const ctx = await browser.newContext({ viewport: { width: w, height: h }, deviceScaleFactor: 1, locale: "pt-BR", timezoneId: "America/Sao_Paulo" });
  const page = await ctx.newPage();
  page.on("pageerror", (e) => console.error("pageerror:", e.message));
  await page.goto(BASE + "/login");
  await page.getByLabel("E-mail").fill("admin.e2e@teste.bluemotion.local");
  await page.getByLabel("Senha").fill("Teste-E2E-2026");
  await page.getByRole("button", { name: "Entrar" }).click();
  await page.waitForURL((u) => !u.pathname.startsWith("/login"));
  await page.goto(BASE + "/");
  await page.getByRole("button", { name: "Pular abertura" }).click({ timeout: 8000 }).catch(() => undefined);
  await page.getByTestId("office-canvas").and(page.locator('[data-ready="true"]')).waitFor({ timeout: 90_000 });
  await page.getByRole("button", { name: /Conheça a Bluemotion/ }).dispatchEvent("click", undefined, { timeout: 60_000 });
  await page.waitForFunction(() => !!window.__bmExperience?.state(), null, { timeout: 60_000 });
  await page.waitForTimeout(1500);
  await page.evaluate(() => {
    window.__bmExperience.pause();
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
    const css = document.createElement("style");
    css.textContent = `[data-testid=experience] > * { display: none !important; }`;
    document.head.appendChild(css);
  });
  // a fila de quadros passa para o relógio virtual
  await page.waitForTimeout(400);
  await page.evaluate(([q, b]) => { if (b) window.__bmOffice.brandPanels(); window.__bmOffice.setQuality(q); window.__vstep(0); window.__vstep(0); }, [quality, brand]);
  return { browser, page };
}

/** Desenha o instante T do filme (tempo do roteiro), avançando dtOut no relógio da página. */
export async function frameAt(page, T, dtOut, overlay) {
  await page.evaluate(([T, dt, ov]) => {
    window.__bmExperience.seekTime(T, true);
    if (window.__overlay) window.__overlay(ov);
    window.__vstep(dt);
  }, [T, dtOut, overlay ?? null]);
  return page.screenshot({ type: "jpeg", quality: 92 });
}
