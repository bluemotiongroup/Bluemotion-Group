import { expect, test, type Page } from "@playwright/test";
import { abrir, login } from "./helpers";

const EVID = "evidence/e2e";
const shot = (page: Page, name: string) => page.screenshot({ path: `${EVID}/${name}.png`, fullPage: true });

test("Mídia LED: cadastrar tela com preço, página pública, player com 'Anuncie aqui' e regras", async ({ page, browser }) => {
  const nome = `Entrada principal ${Date.now().toString().slice(-4)}`;
  await login(page);
  await abrir(page, "Eventos e Mídia LED", "Mídia LED");
  await expect(page.getByRole("heading", { level: 1, name: "Mídia LED" })).toBeVisible();
  // Ambiente de teste sem Asaas nem IA: a tela diz por que as vendas estão fechadas.
  await expect(page.getByText(/Vendas fechadas:/)).toBeVisible();
  await expect(page.getByText(/cobrança \(Asaas\) não configurada/)).toBeVisible();

  await page.getByLabel("Ponto").selectOption({ label: "Shopping ParkCity Sumaré" });
  await page.getByLabel("Nome da tela").fill(nome);
  await page.getByLabel("Preço por semana (R$)").fill("450,00");
  await page.getByLabel("Largura (px)").fill("1920");
  await page.getByLabel("Altura (px)").fill("1080");
  await page.getByRole("button", { name: "Cadastrar tela" }).click();
  await expect(page.getByText(/Tela cadastrada/)).toBeVisible();
  await page.reload();
  await expect(page.getByRole("link", { name: nome })).toBeVisible();
  await expect(page.getByText("Nunca conectou").first()).toBeVisible();
  await shot(page, "midia-01-painel");

  await page.getByRole("link", { name: nome }).click();
  const url = await page.locator("code").first().innerText();
  const path = new URL(url, "http://x").pathname;

  // Player: abre sem login, mostra o "Anuncie aqui" com QR e marca a tela como conectada.
  const ctx = await browser.newContext({ viewport: { width: 1280, height: 720 } });
  const player = await ctx.newPage();
  await player.goto(path);
  await expect(player.getByText("Sua marca")).toBeVisible();
  await expect(player.locator("svg").first()).toBeVisible();
  await player.screenshot({ path: `${EVID}/midia-02-player.png` });

  // Página pública: a tela aparece com o preço; sem Asaas/IA, as reservas ainda não abrem.
  await player.goto("/anuncie");
  await expect(player.getByRole("heading", { level: 1 })).toContainText("telas de LED");
  await expect(player.getByText(nome)).toBeVisible();
  await expect(player.getByText(/R\$\s450,00\/semana/).first()).toBeVisible();
  await expect(player.getByText("As reservas online abrem em breve.", { exact: false })).toBeVisible();
  await expect(player.getByText("alimentos, bebidas e qualquer produto de supermercado")).toBeVisible();
  await player.screenshot({ path: `${EVID}/midia-03-pagina-publica.png`, fullPage: true });
  await player.goto("/anuncie/termos");
  await expect(player.getByRole("heading", { level: 1, name: /Termos de veiculação/ })).toBeVisible();
  await ctx.close();

  await page.goto("/midia");
  await expect(page.getByText("Conectada").first()).toBeVisible();
  await page.getByRole("link", { name: "Regras de conteúdo" }).click();
  await expect(page.getByLabel("Itens proibidos nos shoppings")).toContainText("academias de ginástica");
  await shot(page, "midia-04-regras");
});
