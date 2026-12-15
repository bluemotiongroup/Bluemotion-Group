import { createHmac } from "node:crypto";
import { expect, test, type Page } from "@playwright/test";
import { login } from "./helpers";

const EVID = "evidence/e2e";
const shot = (page: Page, name: string) => page.screenshot({ path: `${EVID}/${name}.png`, fullPage: true });
const sign = (raw: string) => "sha256=" + createHmac("sha256", "e2e-segredo-whatsapp").update(raw).digest("hex");

test("WhatsApp: webhook assinado, conversa na caixa de entrada, equipe assume e configurações", async ({ page, request }) => {
  // Verificação do webhook pela Meta.
  const ok = await request.get("/api/whatsapp/webhook?hub.mode=subscribe&hub.verify_token=e2e-verifica&hub.challenge=987");
  expect(await ok.text()).toBe("987");
  expect((await request.get("/api/whatsapp/webhook?hub.mode=subscribe&hub.verify_token=errado&hub.challenge=1")).status()).toBe(403);

  const waId = `55199${Date.now().toString().slice(-8)}`;
  const raw = JSON.stringify({ object: "whatsapp_business_account", entry: [{ changes: [{ field: "messages", value: {
    metadata: { phone_number_id: "e2e-phone" }, contacts: [{ wa_id: waId, profile: { name: "Cliente E2E" } }],
    messages: [{ from: waId, id: `wamid.e2e.${Date.now()}`, timestamp: String(Math.floor(Date.now() / 1000)), type: "text", text: { body: "Olá, quero anunciar no painel do shopping" } }],
  } }] }] });
  expect((await request.post("/api/whatsapp/webhook", { data: raw, headers: { "content-type": "application/json", "x-hub-signature-256": "sha256=00" } })).status()).toBe(401);
  const res = await request.post("/api/whatsapp/webhook", { data: raw, headers: { "content-type": "application/json", "x-hub-signature-256": sign(raw) } });
  expect(res.status()).toBe(200);

  await login(page);
  await page.getByRole("link", { name: "WhatsApp" }).click();
  await expect(page.getByRole("heading", { level: 1, name: "WhatsApp" })).toBeVisible();
  // Sem IA no ambiente de teste: a tela diz por que o atendimento automático está parado.
  await expect(page.getByText(/Atendimento automático parado:/)).toBeVisible();
  await page.getByRole("link", { name: "Cliente E2E" }).first().click();
  await expect(page.getByText("Olá, quero anunciar no painel do shopping")).toBeVisible();
  await page.getByRole("button", { name: "Assumir conversa" }).click();
  await expect(page.getByText(/Com a equipe:/)).toBeVisible();
  await expect(page.getByLabel("Sua resposta")).toBeVisible();
  await shot(page, "whatsapp-01-conversa");
  page.once("dialog", (d) => d.accept());
  await page.getByRole("button", { name: "Devolver ao agente" }).click();
  await expect(page.getByRole("button", { name: "Assumir conversa" })).toBeVisible();

  await page.goto("/whatsapp/configuracoes");
  await expect(page.getByText("/api/whatsapp/webhook")).toBeVisible();
  await page.getByLabel("O que o atendimento pode informar").fill("Atendimento de segunda a sexta, das 9h às 18h. Escritório em Sumaré.");
  await page.getByLabel("Teto de gasto por mês (R$)").fill("100,00");
  await page.getByRole("button", { name: "Salvar configuração" }).click();
  await expect(page.getByText("Configuração salva.")).toBeVisible();
  await page.reload();
  await expect(page.getByLabel("Teto de gasto por mês (R$)")).toHaveValue("100,00");
  await shot(page, "whatsapp-02-configuracoes");
});
