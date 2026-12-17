import { expect, test, type Page } from "@playwright/test";
import pg from "pg";
import { abrir, login } from "./helpers";

const EVID = "evidence/e2e";
const shot = (page: Page, name: string, fullPage = true) => page.screenshot({ path: `${EVID}/${name}.png`, fullPage });
const DB = process.env.E2E_DATABASE_URL ?? "postgres://postgres:devpass@localhost:5432/bluemotion_e2e";

test("Empresa: organograma real, atribuição de tarefa, fila sem IA, ficha do agente, matriz de autonomia e sede digital 3D", async ({ page }) => {
  test.setTimeout(240_000); // a sede 3D com a Faria Lima roda por software nos testes (sem placa de vídeo)
  await login(page);
  // A página inicial é a sede: na primeira visita da sessão há a abertura, que pode ser pulada
  const skipFirst = page.getByRole("button", { name: "Pular abertura" });
  await expect(skipFirst).toBeVisible();
  await shot(page, "empresa-00-sede-abertura", false);
  await skipFirst.click({ timeout: 3000 }).catch(() => undefined);
  await abrir(page, "Tecnologia e IA", "Agentes de IA");
  await expect(page.getByRole("heading", { level: 1, name: "Agentes de IA" })).toBeVisible();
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

  await page.getByRole("link", { name: "Bluemotion: voltar à sede" }).click();
  await expect(page).toHaveURL(/\/$/);
  await expect(page.getByRole("heading", { level: 1 })).toHaveText(/(Bom dia|Boa tarde|Boa noite)/);
  const canvas = page.getByTestId("office-canvas");
  await expect(canvas).toHaveAttribute("data-ready", "true", { timeout: 30_000 });
  await expect(canvas).toHaveAttribute("data-agents", "23");
  await expect(page.getByRole("button", { name: "Pular abertura" })).toHaveCount(0); // a abertura só aparece uma vez por sessão
  await page.getByRole("button", { name: "Resumo da sede" }).click();
  await expect(page.getByTestId("office-panel")).toContainText("Sede da Bluemotion");
  await expect(page.getByTestId("office-panel")).toContainText("Integrações que faltam"); // sem chave de IA no teste
  await expect.poll(async () => (await page.evaluate(() => (window as any).__bmOffice.stateOf("jarvis")))).toBe("working");
  expect(await page.evaluate(() => (window as any).__bmOffice.stateOf("eventos"))).toBe("error");
  expect(await page.evaluate(() => (window as any).__bmOffice.stateOf("financeiro"))).toBe("waiting_approval");
  expect(await page.evaluate(() => (window as any).__bmOffice.links())).toBeGreaterThanOrEqual(1);
  expect(await page.evaluate(() => (window as any).__bmOffice.panelZones().length)).toBe(13);
  // A delegação recém-gravada (Jarvis → Comercial) vira uma caminhada real até a mesa do Comercial
  await expect.poll(async () => page.evaluate(() => (window as any).__bmOffice.walking()), { timeout: 10_000 }).toBeGreaterThanOrEqual(1);
  await page.waitForTimeout(800);
  await shot(page, "empresa-05-sede-visao-geral", false);

  // Diretoria: painel com dados reais e links de verdade
  await page.getByRole("button", { name: "Diretoria", exact: true }).first().click();
  const panel = page.getByTestId("office-panel");
  await expect(panel).toContainText("Diretoria");
  await expect(panel.getByRole("button", { name: "Entrar em Diretoria" })).toBeVisible();
  await page.waitForTimeout(1500);
  await shot(page, "empresa-05b-sede-diretoria", false);

  // Clique no personagem do agente de Eventos, na posição real dele na tela
  await page.getByRole("navigation", { name: "Salas da sede" }).getByRole("button", { name: /^Eventos e Mídia LED/ }).click(); // foca a sala
  await page.waitForTimeout(1500);
  const pos = await page.evaluate(() => (window as any).__bmOffice.screenPositionOf("eventos"));
  await page.mouse.click(pos.x, pos.y);
  await expect(panel).toContainText("Agente de Eventos");
  await expect(panel).toContainText("Última execução falhou");
  await expect(panel).toContainText("Falha simulada no teste E2E");
  await shot(page, "empresa-06-sede-agente-selecionado", false);

  // Modo caminhar: entra pela recepção e anda com o teclado
  await page.getByRole("button", { name: "Caminhar" }).click();
  await expect.poll(async () => page.evaluate(() => (window as any).__bmOffice.mode())).toBe("walk");
  await page.waitForTimeout(1200);
  await page.keyboard.down("w"); await page.waitForTimeout(1500); await page.keyboard.up("w");
  await shot(page, "empresa-06b-sede-caminhando", false);
  await page.keyboard.press("Escape");
  await expect.poll(async () => page.evaluate(() => (window as any).__bmOffice.mode())).toBe("overview");

  // Entrar numa sala pela sede leva à página do departamento, com a equipe de IA daquela sala
  await page.getByRole("navigation", { name: "Salas da sede" }).getByRole("button", { name: /^Eventos e Mídia LED/ }).click();
  await panel.getByRole("button", { name: "Entrar em Eventos e Mídia LED" }).click();
  await expect(page).toHaveURL(/\/departamentos\/eventos$/);
  await expect(page.getByRole("heading", { level: 1, name: "Eventos e Mídia LED" })).toBeVisible();
  await expect(page.getByText("Agente de Eventos").first()).toBeVisible();
  await expect(page.getByText("A construir nesta sala")).toBeVisible();
  await shot(page, "empresa-07-sala-eventos", false);
  // "Ver a sala em 3D" volta para a sede com a sala em foco
  await page.getByRole("link", { name: "Ver a sala em 3D" }).click();
  await expect(page).toHaveURL(/\/\?sala=eventos$/);
  await expect(canvas).toHaveAttribute("data-ready", "true", { timeout: 30_000 });
  await expect(panel).toContainText("Eventos e Mídia LED");

  // Os endereços antigos (escritório 3D e /sede) levam à sede
  await page.goto("/empresa/escritorio");
  await expect(page).toHaveURL(/\/$/);
  await expect(canvas).toHaveAttribute("data-ready", "true", { timeout: 30_000 });

  // A lista lateral (alternativa em texto) seleciona também vagas planejadas
  await page.locator('[data-agent-item="juridico"]').click();
  await expect(panel).toContainText("Vaga planejada");
  await expect(panel).toContainText("Depende de");
});
