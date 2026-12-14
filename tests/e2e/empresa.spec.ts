import { expect, test, type Page } from "@playwright/test";
import pg from "pg";
import { login } from "./helpers";

const EVID = "evidence/e2e";
const shot = (page: Page, name: string, fullPage = true) => page.screenshot({ path: `${EVID}/${name}.png`, fullPage });
const DB = process.env.E2E_DATABASE_URL ?? "postgres://postgres:devpass@localhost:5432/bluemotion_e2e";

test("Empresa: organograma real, atribuição de tarefa, fila sem IA, ficha do agente, matriz de autonomia e escritório 3D", async ({ page }) => {
  await login(page);
  await page.getByRole("link", { name: "Empresa", exact: true }).click();
  await expect(page.getByRole("heading", { level: 1, name: "Empresa" })).toBeVisible();
  // Sem chave de IA no ambiente de teste: a tela diz isso, sem fingir execução.
  await expect(page.getByText("A IA não está configurada neste servidor")).toBeVisible();
  await expect(page.locator("[data-agent]")).toHaveCount(23);
  await expect(page.locator('[data-agent="juridico"]')).toContainText("Vaga planejada");
  await expect(page.getByText("sem dados").first()).toBeVisible(); // autonomia real sem tarefas concluídas: não inventa número
  await shot(page, "empresa-01-organograma");

  // Atribuir uma tarefa ao Jarvis (modo gestão)
  const titulo = `Plano para aumentar o faturamento em 30% ${Date.now().toString().slice(-4)}`;
  await page.getByLabel("Título").fill(titulo);
  await page.getByLabel("Instruções").fill("Analise o funil, os clientes e os projetos e divida entre os departamentos as ações para crescer 30% em 6 meses. Critério de pronto: plano com responsáveis e prazos.");
  await page.getByLabel("Prioridade").selectOption("high");
  await page.getByRole("button", { name: "Colocar na fila" }).click();
  await expect(page.getByText(/Tarefa #\d+ na fila de Jarvis/)).toBeVisible();
  const row = page.getByRole("link", { name: new RegExp(titulo) });
  await expect(row).toBeVisible();

  // Processar agora: sem IA, a fila não é consumida e nenhuma tentativa é gasta
  await page.getByRole("button", { name: "Processar próxima tarefa" }).click();
  await expect(page.getByText(/Fila não processada: IA não configurada/)).toBeVisible();
  await shot(page, "empresa-02-tarefa-na-fila");

  await row.click();
  await expect(page.getByRole("heading", { level: 1, name: titulo })).toBeVisible();
  await expect(page.getByText("Na fila").first()).toBeVisible();
  await expect(page.getByText("Delegação").first()).toBeVisible();
  await expect(page.getByText("0 de 3")).toBeVisible(); // tentativas
  const taskUrl = page.url();
  const taskId = taskUrl.split("/").pop()!;
  await shot(page, "empresa-03-detalhe-da-tarefa");

  // Ficha de um agente operacional e de uma vaga planejada
  await page.goto("/empresa/agentes/comercial");
  await expect(page.getByRole("heading", { level: 1, name: "Agente Comercial" })).toBeVisible();
  await expect(page.getByText("criar_proposta")).toBeVisible();
  await expect(page.getByText("Nível 2 · executa").first()).toBeVisible();
  await page.goto("/empresa/agentes/juridico");
  await expect(page.getByText(/Vaga planejada: este cargo ainda não tem ferramentas/)).toBeVisible();

  // Matriz de autonomia
  await page.goto("/empresa/autonomia");
  await expect(page.getByRole("heading", { level: 1, name: "Matriz de autonomia" })).toBeVisible();
  await expect(page.getByRole("combobox", { name: "Nível de enviar_email" })).toBeVisible();
  await shot(page, "empresa-04-matriz-de-autonomia");

  // Escritório 3D: estados gravados no banco aparecem nos personagens.
  // Os estados abaixo são dados de teste do banco _e2e (o runtime real é testado nos testes de integração).
  const pool = new pg.Pool({ connectionString: DB });
  await pool.query(`update agents set state = 'working', current_task_id = $1 where key = 'jarvis'`, [taskId]);
  await pool.query(`update agents set state = 'waiting_approval', state_reason = 'Aguardando aprovação humana' where key = 'financeiro'`);
  await pool.query(`update agents set state = 'error', state_reason = 'Falha simulada no teste E2E' where key = 'eventos'`);
  await pool.query(`insert into agent_messages (task_id, kind, from_agent_key, to_agent_key, body) values ($1, 'delegation', 'jarvis', 'comercial', 'Levantar oportunidades para o plano de crescimento')`, [taskId]);
  await pool.end();

  await page.getByRole("link", { name: "Escritório 3D" }).click();
  await expect(page.getByRole("heading", { level: 1, name: "Escritório 3D" })).toBeVisible();
  const canvas = page.getByTestId("office-canvas");
  await expect(canvas).toHaveAttribute("data-ready", "true", { timeout: 30_000 });
  await expect(canvas).toHaveAttribute("data-agents", "23");
  const office = () => page.evaluate(() => (window as unknown as { __bmOffice: { stateOf(k: string): string; links(): number } }).__bmOffice);
  await expect.poll(async () => (await page.evaluate(() => (window as any).__bmOffice.stateOf("jarvis")))).toBe("working");
  expect(await page.evaluate(() => (window as any).__bmOffice.stateOf("eventos"))).toBe("error");
  expect(await page.evaluate(() => (window as any).__bmOffice.links())).toBeGreaterThanOrEqual(1);
  void office;
  await page.waitForTimeout(800);
  await shot(page, "empresa-05-escritorio-3d", false);

  // Clique no personagem do agente de Eventos, na posição real dele na tela
  await page.getByRole("button", { name: "Eventos", exact: true }).click(); // foca a sala
  await page.waitForTimeout(1200);
  const pos = await page.evaluate(() => (window as any).__bmOffice.screenPositionOf("eventos"));
  await page.mouse.click(pos.x, pos.y);
  const panel = page.getByTestId("office-panel");
  await expect(panel).toContainText("Agente de Eventos");
  await expect(panel).toContainText("Última execução falhou");
  await expect(panel).toContainText("Falha simulada no teste E2E");
  await shot(page, "empresa-06-escritorio-agente-selecionado", false);

  // A lista lateral (alternativa em texto) seleciona também vagas planejadas
  await page.locator('[data-agent-item="juridico"]').click();
  await expect(panel).toContainText("Vaga planejada");
  await expect(panel).toContainText("Depende de");
});
