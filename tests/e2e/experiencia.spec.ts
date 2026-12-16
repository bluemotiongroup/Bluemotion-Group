import { expect, test, type Page } from "@playwright/test";
import { login } from "./helpers";

const EVID = "evidence/e2e";
/** Os controles do filme somem com o mouse parado; como uma pessoa, mexe o mouse até o botão e clica. */
async function ctl(page: Page, name: string) {
  const b = page.getByRole("button", { name, exact: true }).first();
  const box = (await b.boundingBox())!;
  await page.mouse.move(box.x + box.width / 2 - 6, box.y + box.height / 2, { steps: 3 });
  await page.waitForTimeout(250);
  await page.mouse.move(box.x + box.width / 2, box.y + box.height / 2, { steps: 2 });
  await b.click();
}
const shot = (page: Page, name: string) => page.screenshot({ path: `${EVID}/${name}.png` });
type Snap = { state: { t: number; duration: number; playing: boolean; scene: number; exploring: boolean }; audio: { running: boolean; muted: boolean; level: number }; dives: { t0: number; t1: number; label: string }[] };
/** Retrato do estado da experiência (câmera, áudio e mergulhos), lido dos ganchos de teste da página. */
const snap = (page: Page) => page.evaluate(() => {
  const x = (window as unknown as { __bmExperience: { state(): unknown; audio(): unknown; dives(): unknown } }).__bmExperience;
  return { state: x.state(), audio: x.audio(), dives: x.dives() };
}) as Promise<Snap>;

/**
 * BLUEMOTION EXPERIENCE — o filme da sede dentro do sistema: começa pela sede, a câmera voa sozinha, os controles
 * respondem, a trilha toca, a câmera atravessa telas e revela as telas reais, a exploração livre devolve a câmera
 * à pessoa, o filme termina com o cartão final e "Voltar ao sistema" devolve a navegação normal.
 */
test("Bluemotion Experience: filme, telas reais, controles, áudio, exploração livre e volta ao sistema", async ({ page }) => {
  test.setTimeout(480_000);
  await login(page);
  const skip = page.getByRole("button", { name: "Pular abertura" });
  await skip.click({ timeout: 3000 }).catch(() => undefined);
  const canvas = page.getByTestId("office-canvas");
  await expect(canvas).toHaveAttribute("data-ready", "true", { timeout: 30_000 });

  // Começa o filme
  await page.getByRole("button", { name: /Conheça a Bluemotion/ }).click();
  const film = page.getByTestId("experience");
  await expect(film).toHaveAttribute("data-mode", "film");
  await expect.poll(() => page.evaluate(() => !!(window as unknown as { __bmExperience?: unknown }).__bmExperience)).toBe(true);
  await expect.poll(async () => (await snap(page)).state.playing).toBe(true);
  await expect.poll(async () => (await snap(page)).audio.running).toBe(true);
  await expect.poll(async () => (await snap(page)).audio.level, { timeout: 15_000 }).toBeGreaterThan(0.002); // a trilha está tocando
  const duration = (await snap(page)).state.duration;
  expect(duration).toBeGreaterThan(180);
  await expect.poll(async () => (await snap(page)).state.t).toBeGreaterThan(0.5); // a câmera está voando
  await shot(page, "experiencia-01-abertura");

  // Pausar e continuar
  await ctl(page, "Pausar");
  const t1 = (await snap(page)).state.t;
  await page.waitForTimeout(800);
  expect((await snap(page)).state.t).toBeCloseTo(t1, 3);
  await ctl(page, "Continuar");
  await expect.poll(async () => (await snap(page)).state.t).toBeGreaterThan(t1 + 0.2);

  // Avançar e voltar capítulos
  await ctl(page, "Próximo capítulo");
  await expect(film).toHaveAttribute("data-chapter", "1");
  await ctl(page, "Próximo capítulo");
  await expect(film).toHaveAttribute("data-chapter", "2");
  await ctl(page, "Capítulo anterior");
  await expect(film).toHaveAttribute("data-chapter", "1");

  // Atravessar a tela: Diretoria → painel executivo real; Comercial → monitor do agente → funil real (CRM)
  const dives = (await snap(page)).dives;
  expect(dives.map((d) => d.label)).toEqual(["Painel executivo", "Funil comercial (CRM)", "Sala de Marketing", "Sala de Criação e design", "Estúdio audiovisual", "Mídia LED", "Visão financeira", "Agentes de IA"]);
  await page.evaluate(() => (window as unknown as { __bmExperience: { pause(): void } }).__bmExperience.pause());
  const realScreen = page.frameLocator('iframe[title="Tela real do sistema"]');
  await page.evaluate((t) => (window as unknown as { __bmExperience: { seekTime(t: number): void } }).__bmExperience.seekTime(t), dives[0].t0 + (dives[0].t1 - dives[0].t0) * 0.5);
  await expect(page.getByText("Tela real · Painel executivo")).toBeVisible();
  await expect(page.locator('iframe[title="Tela real do sistema"]')).toHaveAttribute("src", "/diretoria");
  await expect(realScreen.getByRole("heading", { level: 1 })).toHaveText(/(Bom dia|Boa tarde|Boa noite)/, { timeout: 30_000 });
  await page.waitForTimeout(1500);
  await shot(page, "experiencia-02-tela-real-diretoria");
  await page.evaluate((t) => (window as unknown as { __bmExperience: { seekTime(t: number): void } }).__bmExperience.seekTime(t), dives[1].t0 + (dives[1].t1 - dives[1].t0) * 0.07);
  await expect(page.locator('iframe[title="Tela real do sistema"]')).toHaveAttribute("src", "/comercial");
  await expect(realScreen.getByRole("heading", { level: 1, name: "Comercial" })).toBeVisible({ timeout: 30_000 });
  await page.waitForTimeout(1500);
  await shot(page, "experiencia-03-atravessando-o-monitor");
  await page.evaluate((t) => (window as unknown as { __bmExperience: { seekTime(t: number): void } }).__bmExperience.seekTime(t), dives[1].t0 + (dives[1].t1 - dives[1].t0) * 0.5);
  await page.waitForTimeout(1200);
  await shot(page, "experiencia-04-crm-real");

  // Áudio liga e desliga
  await ctl(page, "Desativar áudio");
  expect((await snap(page)).audio.muted).toBe(true);
  await ctl(page, "Ativar áudio");
  expect((await snap(page)).audio.muted).toBe(false);

  // Exploração livre: a pessoa assume a câmera, escolhe uma sala e volta ao filme
  await ctl(page, "Explorar livremente");
  await expect(film).toHaveAttribute("data-mode", "explore");
  const rooms = page.getByRole("navigation", { name: "Salas da sede" });
  await expect(rooms).toBeVisible();
  await rooms.getByRole("button", { name: /^Estúdio audiovisual/ }).click();
  await expect(page.getByTestId("office-panel")).toContainText("Estúdio audiovisual");
  await expect(page.getByTestId("office-panel").getByRole("button", { name: "Entrar em Estúdio audiovisual" })).toBeVisible();
  await page.waitForTimeout(1500);
  await shot(page, "experiencia-05-exploracao-livre");
  await page.getByRole("button", { name: "Voltar ao filme" }).click();
  await expect(film).toHaveAttribute("data-mode", "film");
  await expect.poll(async () => (await snap(page)).state.exploring).toBe(false);

  // Fim do filme: cartão final e volta ao sistema
  await page.evaluate((t) => (window as unknown as { __bmExperience: { seekTime(t: number): void } }).__bmExperience.seekTime(t), duration - 0.01);
  await expect(page.getByRole("button", { name: "Assistir de novo" }).first()).toBeVisible();
  await page.waitForTimeout(1200);
  await shot(page, "experiencia-06-final");
  await page.getByRole("button", { name: "Voltar ao sistema" }).click();
  await expect(film).toHaveCount(0);
  await expect(page.getByRole("heading", { level: 1 })).toHaveText(/(Bom dia|Boa tarde|Boa noite)/);
  await expect(page.getByRole("navigation", { name: "Departamentos da agência" })).toBeVisible();

  // Acesso pelo menu: Recepção › Conheça a Bluemotion abre o convite e o filme começa no clique
  const rail = page.getByRole("navigation", { name: "Departamentos da agência" });
  await rail.getByRole("link", { name: "Conheça a Bluemotion", exact: true }).click();
  await expect(page).toHaveURL(/experiencia=1/);
  await page.getByRole("button", { name: "Começar" }).click();
  await expect(film).toHaveAttribute("data-mode", "film");
  await ctl(page, "Sair da apresentação");
  await expect(film).toHaveCount(0);
  await expect(page).toHaveURL(/\/$/);
});
