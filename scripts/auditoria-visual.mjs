// Auditoria visual e técnica: abre todas as telas do sistema em computador, tablet e celular, com um usuário
// administrador de teste, e registra erros de console, falhas de rede, tempo de carregamento e uma captura de cada.
// Uso: BASE=http://localhost:3300 OUT=/tmp/auditoria node scripts/auditoria-visual.mjs [desktop,tablet,mobile]
// Só para ambiente de teste (o login usa as credenciais do banco *_e2e).
import { chromium } from "../node_modules/playwright/index.mjs";
import fs from "node:fs";

const BASE = process.env.BASE ?? "http://localhost:3300";
const OUT = process.env.OUT ?? "/tmp/auditoria";
const VIEWPORTS = { desktop: { width: 1440, height: 900 }, tablet: { width: 834, height: 1194 }, mobile: { width: 390, height: 844 } };
const only = (process.argv[2] ?? "desktop,tablet,mobile").split(",");
fs.mkdirSync(`${OUT}/capturas`, { recursive: true });

const STATIC = [
  "/", "/sede", "/diretoria", "/empresa", "/empresa/autonomia", "/empresa/escritorio", "/jarvis", "/tarefas", "/aprovacoes", "/automacoes", "/notificacoes",
  "/clientes", "/clientes/novo", "/comercial", "/comercial/nova", "/comercial/etapas", "/comercial/importar", "/comercial/resultados",
  "/propostas", "/propostas/nova", "/propostas/servicos", "/projetos", "/projetos/novo", "/projetos/importar",
  "/historico", "/historico/conferencia", "/historico/despesas", "/historico/importar", "/historico/projetos", "/historico/socios",
  "/midia", "/midia/regras", "/whatsapp", "/whatsapp/configuracoes",
  "/configuracoes", "/configuracoes/auditoria", "/configuracoes/custos-ia", "/configuracoes/integracoes", "/configuracoes/memoria",
  "/configuracoes/perfis", "/configuracoes/sistema", "/configuracoes/usuarios", "/sem-acesso",
  "/departamentos/comercial", "/departamentos/marketing", "/departamentos/estudio", "/departamentos/eventos", "/departamentos/financeiro", "/departamentos/tecnologia", "/departamentos/diretoria",
  "/rota-que-nao-existe",
];
// Telas com id: o primeiro link encontrado na lista correspondente
const DYNAMIC = [
  { list: "/clientes", re: /^\/clientes\/[0-9a-f-]{36}$/, extra: ["/editar"] },
  { list: "/comercial", re: /^\/comercial\/[0-9a-f-]{36}$/, extra: ["/editar"] },
  { list: "/propostas", re: /^\/propostas\/[0-9a-f-]{36}$/, extra: ["/editar"] },
  { list: "/projetos", re: /^\/projetos\/[0-9a-f-]{36}$/, extra: ["/editar"] },
  { list: "/empresa", re: /^\/empresa\/agentes\/[a-z0-9-]+$/ },
  { list: "/tarefas", re: /^\/empresa\/tarefas\/[0-9a-f-]{36}$/ },
  { list: "/midia", re: /^\/midia\/telas\/[0-9a-f-]{36}$/ },
  { list: "/midia", re: /^\/midia\/reservas\/[0-9a-f-]{36}$/ },
  { list: "/whatsapp", re: /^\/whatsapp\/[0-9a-f-]{36}$/ },
  { list: "/projetos/importar", re: /^\/projetos\/importar\/[0-9a-f-]{36}$/ },
];
const PUBLIC = ["/login", "/redefinir-senha/token-invalido", "/anuncie", "/anuncie/termos"];

const browser = await chromium.launch({ executablePath: process.env.PW_CHROME_PATH || undefined, args: ["--enable-unsafe-swiftshader", "--use-angle=swiftshader", "--ignore-gpu-blocklist"] });
const report = [];

async function visit(page, url, vp, slug, log) {
  log.length = 0;
  const t0 = Date.now();
  let status = 0;
  try {
    const r = await page.goto(BASE + url, { waitUntil: "load", timeout: 60_000 });
    status = r?.status() ?? 0;
  } catch (e) { log.push({ type: "navegação", text: String(e).slice(0, 200) }); }
  const loadMs = Date.now() - t0;
  await page.waitForLoadState("networkidle", { timeout: 8000 }).catch(() => undefined);
  await page.waitForTimeout(url === "/" || url === "/sede" ? 2500 : 700);
  const nav = await page.evaluate(() => { const n = performance.getEntriesByType("navigation")[0]; return n ? { ttfb: Math.round(n.responseStart), dcl: Math.round(n.domContentLoadedEventEnd), load: Math.round(n.loadEventEnd) } : null; }).catch(() => null);
  // Sinais de quebra visual: rolagem horizontal da página (no celular) e textos fora da tela
  const layout = await page.evaluate(() => ({ overflowX: document.documentElement.scrollWidth - window.innerWidth, h: document.documentElement.scrollHeight })).catch(() => null);
  const file = `${OUT}/capturas/${vp}-${slug}.jpg`;
  await page.screenshot({ path: file, type: "jpeg", quality: 70, fullPage: vp !== "desktop" && (layout?.h ?? 0) < 6000 }).catch(() => undefined);
  report.push({ vp, url, status, loadMs, nav, overflowX: layout?.overflowX ?? null, issues: [...log] });
  console.log(`${vp.padEnd(7)} ${String(status).padEnd(4)} ${String(loadMs).padStart(5)} ms  ${url}${log.length ? "  ⚠ " + log.length : ""}${layout && layout.overflowX > 1 ? "  ↔ " + layout.overflowX : ""}`);
}

for (const vp of only) {
  const ctx = await browser.newContext({ viewport: VIEWPORTS[vp], deviceScaleFactor: 1, locale: "pt-BR", timezoneId: "America/Sao_Paulo", isMobile: vp === "mobile", hasTouch: vp !== "desktop" });
  await ctx.addInitScript(() => { try { localStorage.setItem("bm-sede-intro-off", "1"); } catch {} });
  const page = await ctx.newPage();
  const log = [];
  page.on("console", (m) => { if (m.type() === "error") log.push({ type: "console", text: m.text().slice(0, 300) }); });
  page.on("pageerror", (e) => log.push({ type: "pageerror", text: String(e.message).slice(0, 300) }));
  page.on("response", (r) => { const u = r.url(); if (r.status() >= 400 && u.startsWith(BASE) && !u.includes("rota-que-nao-existe") && !u.includes("token-invalido")) log.push({ type: "http", text: `${r.status()} ${u.replace(BASE, "")}` }); });
  for (const url of PUBLIC) await visit(page, url, vp, "publico" + url.replace(/\//g, "_"), log);
  await page.goto(BASE + "/login");
  await page.getByLabel("E-mail").fill("admin.e2e@teste.bluemotion.local");
  await page.getByLabel("Senha").fill("Teste-E2E-2026");
  await page.getByRole("button", { name: "Entrar" }).click();
  await page.waitForURL((u) => !u.pathname.startsWith("/login"), { timeout: 30_000 });
  for (const url of STATIC) await visit(page, url, vp, url === "/" ? "inicio" : url.slice(1).replace(/\//g, "_"), log);
  for (const d of DYNAMIC) {
    await page.goto(BASE + d.list, { waitUntil: "load" }).catch(() => undefined);
    const href = await page.evaluate((src) => { const re = new RegExp(src); return [...document.querySelectorAll("a[href]")].map((a) => a.getAttribute("href")).find((h) => h && re.test(h.split("?")[0])) ?? null; }, d.re.source);
    if (!href) { console.log(`${vp.padEnd(7)} --   sem registro para ${d.re}`); continue; }
    const base = href.split("?")[0];
    for (const suffix of ["", ...(d.extra ?? [])]) await visit(page, base + suffix, vp, (base + suffix).slice(1).replace(/\//g, "_").replace(/[0-9a-f-]{36}/, "id"), log);
  }
  await ctx.close();
}
await browser.close();
fs.writeFileSync(`${OUT}/relatorio.json`, JSON.stringify(report, null, 2));
const bad = report.filter((r) => r.issues.length || (r.status >= 400 && !r.url.includes("rota-que-nao-existe")) || (r.overflowX ?? 0) > 1);
console.log(`\n${report.length} telas abertas · ${bad.length} com algo a ver`);
for (const r of bad) console.log(`- [${r.vp}] ${r.url} (${r.status})${(r.overflowX ?? 0) > 1 ? ` rolagem lateral ${r.overflowX}px` : ""}\n    ${r.issues.map((i) => `${i.type}: ${i.text}`).join("\n    ")}`);
