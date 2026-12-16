import { expect, test, type Page } from "@playwright/test";
import { abrir, login } from "./helpers";

const EVID = "evidence/e2e";
const shot = (page: Page, name: string) => page.screenshot({ path: `${EVID}/${name}.png`, fullPage: true });

/** Planilha de teste com empresas fictícias (a lista real de prospecção não fica no repositório). */
function planilha(tag: string) {
  const linhas = [
    ["Empresa", "Segmento", "Cidade", "UF", "Gatilho", "Oferta", "Argumento", "Frentes", "Potencial", "Prioridade", "Próxima ação", "Data da próxima ação", "Fonte"],
    [`Supermercado Teste ${tag}`, "Supermercados", "Sumaré", "SP", "Duas lojas novas", "Inauguração completa", "Produtora local", "eventos, audiovisual", "Alto", "1", "Localizar canal de marketing", "16/12/2026", "https://exemplo.com/a"],
    [`Incorporadora Teste ${tag}`, "Incorporadora", "Hortolândia", "SP", "Lançamento em maio", "Lançamento imobiliário 360", "Obra em vídeo", "audiovisual", "Alto", "1", "", "", "https://exemplo.com/b"],
  ];
  return Buffer.from("﻿" + linhas.map((l) => l.join(";")).join("\r\n"), "utf-8");
}

test("Operação comercial: importar prospecção, ver resultados por etapa, metas e pesquisa web desligada", async ({ page }) => {
  const tag = Date.now().toString().slice(-5);
  await login(page);

  await abrir(page, "Comercial", "Resultados e metas");
  await expect(page.getByRole("heading", { level: 1, name: "Resultados comerciais" })).toBeVisible();
  await expect(page.getByText("Do esforço ao dinheiro")).toBeVisible();
  await expect(page.getByText("6 · Dinheiro recebido")).toBeVisible();
  await expect(page.getByText("Meta não definida").first()).toBeVisible(); // sem meta, nada é inventado
  await page.getByLabel("Novas oportunidades").fill("20");
  await page.getByLabel("Contratos fechados").fill("2");
  await page.getByRole("button", { name: "Salvar metas do mês" }).click();
  await expect(page.getByText("Metas do mês salvas.")).toBeVisible();
  await page.reload();
  await expect(page.getByText(/Meta: 20/)).toBeVisible();
  await shot(page, "operacao-01-resultados");

  await page.goto("/comercial");
  await page.getByRole("main").getByRole("link", { name: "Importar leads" }).click();
  await expect(page.getByRole("heading", { level: 1, name: "Importar prospecção" })).toBeVisible();
  await page.getByLabel("Planilha de prospecção").setInputFiles({ name: "prospeccao.csv", mimeType: "text/csv", buffer: planilha(tag) });
  await expect(page.getByText(`Supermercado Teste ${tag}`, { exact: true })).toBeVisible();
  await expect(page.getByText("Empresa nova")).toHaveCount(2);
  await shot(page, "operacao-02-conferencia");
  await page.getByRole("button", { name: "Importar 2 lead(s)" }).click();
  await expect(page.getByText("2 oportunidade(s) criada(s)")).toBeVisible();
  await shot(page, "operacao-03-importado");

  await page.getByRole("link", { name: "Ver no funil" }).click();
  await expect(page.getByText(`Supermercado Teste ${tag}`).first()).toBeVisible();
  await page.getByText(`Supermercado Teste ${tag}`).first().click();
  await expect(page.getByText("Qualificação da prospecção")).toBeVisible();
  await expect(page.getByText("Gatilho público: Duas lojas novas")).toBeVisible();
  await expect(page.getByText(/Localizar canal de marketing — 16\/12\/2026/)).toBeVisible();
  await shot(page, "operacao-04-oportunidade");

  await page.goto("/automacoes");
  await expect(page.getByText("Rotina diária do Agente Comercial")).toBeVisible();
  await expect(page.getByText("Relatório comercial do mês")).toBeVisible();

  await page.goto("/configuracoes/sistema");
  const web = page.getByRole("switch", { name: /Pesquisa web dos agentes/ });
  await expect(web).not.toBeChecked();
  await shot(page, "operacao-05-pesquisa-web");
});
