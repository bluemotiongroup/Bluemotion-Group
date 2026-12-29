import { expect, test, type Page } from "@playwright/test";
import pg from "pg";
import { abrir, login } from "./helpers";

const EVID = "evidence/e2e";
const shot = (page: Page, name: string) => page.screenshot({ path: `${EVID}/${name}.png`, fullPage: true });
const DB = process.env.E2E_DATABASE_URL ?? "postgres://postgres:devpass@localhost:5432/bluemotion_e2e";

/** Sem IA no teste: grava os rascunhos como o agente gravaria (empresas fictícias), com o pedido de aprovação de cada um. */
async function rascunhos(tag: string) {
  const c = new pg.Client({ connectionString: DB });
  await c.connect();
  const user = (await c.query("select id from users order by created_at limit 1")).rows[0].id;
  const stage = (await c.query("select id from pipeline_stages where key = 'lead'")).rows[0].id;
  const make = async (nome: string, channel: string, recipient: string | null, subject: string, body: string) => {
    const company = (await c.query("insert into companies (name, normalized_name, segment, city, state, status) values ($1, lower($1), 'Construtora', 'Sumaré', 'SP', 'lead') returning id", [nome])).rows[0].id;
    const opp = (await c.query("insert into opportunities (title, company_id, stage_id, owner_id, next_action_date) values ($1, $2, $3, $4, current_date) returning id", [`Estande — ${nome}`, company, stage, user])).rows[0].id;
    await c.query("insert into activities (company_id, opportunity_id, type, subject, body, user_id) values ($1, $2, 'note', 'Qualificação da prospecção', $3, $4)", [company, opp, "Gatilho público: residencial lançado em Sumaré\nOferta recomendada: estande de vendas\nFonte: https://exemplo.com/noticia", user]);
    const id = (await c.query("insert into sales_messages (opportunity_id, company_id, kind, channel, recipient, subject, body, reason, prepared_by_agent) values ($1,$2,'primeiro_contato',$3,$4,$5,$6,'O residencial foi lançado há pouco, e o estande está recebendo visitas','comercial') returning id", [opp, company, channel, recipient, subject, body])).rows[0].id;
    const ap = (await c.query("insert into approvals (action_type, entity_type, entity_id, title, payload, requested_by, prepared_by_agent) values ('sales.message','opportunity',$1,$2,$3,$4,'comercial') returning id", [opp, `Primeiro contato: ${nome}`, JSON.stringify({ mensagemId: id }), user])).rows[0].id;
    await c.query("update sales_messages set approval_id = $1 where id = $2", [ap, id]);
  };
  const corpo = (n: string) => `Olá, equipe da ${n}.\n\nVi que o residencial de vocês foi lançado em Sumaré e imagino que o estande esteja no auge das visitas. Cuidamos da experiência de quem compra: do vídeo do empreendimento à tela de LED na entrada.\n\nQuem cuida do marketing do lançamento? Gostaria de conversar 15 minutos nesta semana.\n\nSe este assunto não for com você, ou se preferir não receber contato, basta me avisar por aqui.\n\nAdmin Teste E2E\nBluemotion`;
  await make(`Horizonte Teste ${tag}`, "email", "contato@horizonte.test", "Estande do novo residencial", corpo(`Horizonte Teste ${tag}`));
  await make(`Mirante Teste ${tag}`, "sem_canal", null, "Lançamento em Sumaré", corpo(`Mirante Teste ${tag}`));
  await c.end();
}

test("Vendas do dia no celular: aprovar, corrigir o canal, registrar o envio e a resposta", async ({ page }) => {
  const tag = Date.now().toString().slice(-5);
  await rascunhos(tag);
  await login(page);
  await abrir(page, "Comercial", "Vendas do dia");
  await expect(page.getByRole("heading", { level: 1, name: "Vendas do dia" })).toBeVisible();
  await page.setViewportSize({ width: 390, height: 844 });
  const card = (nome: string) => page.getByRole("listitem").filter({ hasText: `${nome} Teste ${tag}` });

  await expect(page.getByRole("heading", { name: /Para aprovar \(2\)/ })).toBeVisible();
  await shot(page, "operacao-vendas-01-aprovar-celular");
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth + 1)).toBe(true); // sem rolagem lateral

  // Sem canal, não há botão de aprovar; a pessoa informa o e-mail.
  await expect(card("Mirante").getByRole("button", { name: "Aprovar" })).toHaveCount(0);
  await card("Mirante").getByRole("button", { name: "Editar" }).click();
  await card("Mirante").getByLabel("Para").fill("contato@mirante.test");
  await shot(page, "operacao-vendas-02-editar-celular");
  await card("Mirante").getByRole("button", { name: "Salvar" }).click();
  await expect(card("Mirante").getByText("E-mail: contato@mirante.test")).toBeVisible();

  await card("Horizonte").getByRole("button", { name: "Aprovar" }).click();
  await expect(page.getByRole("heading", { name: /Aprovadas, falta enviar \(1\)/ })).toBeVisible();
  const mail = await card("Horizonte").getByRole("link", { name: "Abrir e-mail pronto" }).getAttribute("href");
  expect(mail).toMatch(/^mailto:contato@horizonte\.test\?subject=Estande%20do%20novo%20residencial&body=Ol%C3%A1/);
  await shot(page, "operacao-vendas-03-enviar-celular");
  await card("Horizonte").getByRole("button", { name: "Já enviei" }).click();
  await expect(page.getByRole("heading", { name: /Esperando resposta \(1\)/ })).toBeVisible();

  await card("Horizonte").getByRole("button", { name: "Respondeu" }).click();
  const dialog = page.locator("dialog[open]");
  await dialog.getByLabel("Resultado").selectOption("reuniao");
  await dialog.getByLabel("Data da reunião").fill("2099-02-01");
  await dialog.getByLabel("Texto da resposta").fill("Podemos na segunda às 10h.");
  await page.screenshot({ path: `${EVID}/operacao-vendas-04-resposta-celular.png` });
  await dialog.getByRole("button", { name: "Registrar" }).click();
  await expect(page.getByRole("heading", { name: /Esperando resposta/ })).toHaveCount(0);

  // Não contatar tira a empresa da fila e encerra a oportunidade.
  await card("Mirante").getByRole("button", { name: "Não enviar" }).click();
  await page.locator("dialog[open]").getByLabel("Motivo").selectOption("nao_contatar");
  await page.locator("dialog[open]").getByRole("button", { name: "Confirmar" }).click();
  await expect(page.getByText("Nenhuma mensagem espera aprovação")).toBeVisible();

  await page.setViewportSize({ width: 1440, height: 900 });
  await page.getByLabel("Meta de primeiros contatos por semana").selectOption("40");
  await page.reload();
  await expect(page.getByLabel("Meta de primeiros contatos por semana")).toHaveValue("40");
  await shot(page, "operacao-vendas-05-computador");
  await page.goto("/comercial");
  await page.getByText(`Horizonte Teste ${tag}`).first().click();
  await expect(page.getByText("Reunião agendada").first()).toBeVisible();
  await expect(page.getByText("Podemos na segunda às 10h.")).toBeVisible();
});
