import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { and, eq, sql } from "drizzle-orm";
import { getDb } from "@/server/db/client";
import { activities, agentTasks, agents, companies, opportunities, pipelineStages } from "@/server/db/schema";
import { setProviderOverride } from "@/server/ai/router";
import { ensureToolsRegistered } from "@/server/ai/tools";
import { dispatchAgents } from "@/server/agents/runtime";
import { ROUTINE_HANDLERS } from "@/server/agents/routines";
import { runAutomation } from "@/server/automations/runner";
import { AUTOMATION_DEFINITIONS } from "@/server/automations/definitions";
import { importLeads, parseLeadSheets, previewLeads } from "@/server/modules/lead-import";
import { addReceipt, getCommercialResults, monthRange, removeReceipt, setGoals } from "@/server/modules/commercial-results";
import { createCompany } from "@/server/modules/companies";
import { createOpportunity, moveOpportunity } from "@/server/modules/crm";
import { SETTING_KEYS, setSetting } from "@/server/modules/settings";
import { AnthropicProvider } from "@/server/ai/providers/anthropic";
import { costUsdMicros } from "@/server/ai/pricing";
import type { SheetData } from "@/lib/project-import/types";
import { ScriptedProvider, makeUser, text, uid } from "../helpers";

/**
 * OPERAÇÃO COMERCIAL (0.7.0): importação de prospecção para o CRM, painel que separa atividade de dinheiro,
 * recebimentos, metas, rotinas dos agentes e pesquisa web. Banco real; só o modelo de IA é roteirizado.
 */
const db = () => getDb();
const month = new Intl.DateTimeFormat("en-CA", { timeZone: "America/Sao_Paulo", year: "numeric", month: "2-digit" }).format(new Date());

beforeEach(async () => {
  ensureToolsRegistered();
  await db().update(agentTasks).set({ status: "cancelled" }).where(sql`${agentTasks.status} in ('queued','running','waiting_approval','waiting_subtasks')`);
  await db().update(agents).set({ state: "idle", enabled: true, consecutiveFailures: 0, currentTaskId: null, stateReason: null });
});
afterEach(async () => {
  setProviderOverride(null);
  const admin = await makeUser("admin");
  await setSetting(db(), admin, SETTING_KEYS.agentsWebSearch, false);
  await setSetting(db(), admin, SETTING_KEYS.agentsPaused, false);
});

function sheet(rows: (string | number | null | { d: string })[][]): SheetData[] {
  return [{ name: "Leads", rows }];
}

describe("Importação de prospecção", () => {
  it("reconhece as colunas em português, converte datas e frentes, e aponta linhas inválidas", () => {
    const p = parseLeadSheets(sheet([
      ["Empresa", "Cidade", "UF", "Gatilho", "Oferta", "Próxima ação", "Data da próxima ação", "Coluna estranha"],
      ["Mercado Alfa", "Sumaré", "sp", "Duas lojas novas em 2027", "Inauguração completa (LED, vídeo)", "Achar o canal", "16/12/2026", "x"],
      ["", "Campinas", "", "", "", "", "", ""],
      ["B", "Campinas", "", "", "", "", "", ""],
    ]));
    expect(p.rows).toHaveLength(1);
    expect(p.rows[0]).toMatchObject({ line: 2, empresa: "Mercado Alfa", uf: "SP", dataProximaAcao: "2026-12-16", proximaAcao: "Achar o canal" });
    expect(p.rows[0].frentes).toEqual(expect.arrayContaining(["eventos", "audiovisual", "midia"]));
    expect(p.errors.map((e) => e.line)).toEqual([3, 4]); // sem empresa; nome curto demais
    expect(p.errors[0].message).toMatch(/Sem nome de empresa/);
    expect(p.ignoredColumns).toContain("Coluna estranha");
    expect(() => parseLeadSheets(sheet([["Nome do cliente final", "Cidade"]]))).toThrow(/Empresa/);
  });

  it("cria lead + oportunidade com próxima ação e qualificação; reaproveita empresa existente e pula duplicata", async () => {
    const vendedor = await makeUser("comercial");
    const tag = uid();
    const existente = await createCompany(db(), vendedor, { name: `Concessionária Beta ${tag}`, city: "Campinas" });
    const rows = parseLeadSheets(sheet([
      ["Empresa", "Segmento", "Cidade", "Gatilho", "Oferta", "Argumento", "Potencial", "Prioridade", "Fonte", "Data da próxima ação"],
      [`Rede Gama ${tag}`, "Supermercados", "Nova Odessa", "Três lojas novas", "Inauguração completa", "Sede vizinha", "Alto", "1", "https://exemplo.com/noticia", { d: "2026-12-20" }],
      [`Concessionária Beta ${tag}`, "Concessionárias", "Campinas", "Loja nova", "Feirão automotivo", "Eventos recorrentes", "Alto", "1", "https://exemplo.com/b", ""],
    ])).rows;

    const preview = await previewLeads(db(), vendedor, rows);
    expect(preview.map((p) => p.status)).toEqual(["nova_empresa", "empresa_existente"]);

    const r = await importLeads(db(), vendedor, rows, { source: "Prospecção ciclo 1" });
    expect(r).toMatchObject({ companiesCreated: 1, companiesReused: 1, opportunitiesCreated: 2, errors: [] });

    const [gama] = await db().select().from(companies).where(eq(companies.name, `Rede Gama ${tag}`));
    expect(gama).toMatchObject({ status: "lead", isStrategic: true, createdVia: "import", source: "Prospecção ciclo 1" });
    const [opp] = await db().select({ o: opportunities, stage: pipelineStages.key }).from(opportunities).innerJoin(pipelineStages, eq(pipelineStages.id, opportunities.stageId)).where(eq(opportunities.companyId, gama.id));
    expect(opp.stage).toBe("lead");
    expect(opp.o).toMatchObject({ title: `Inauguração completa — Rede Gama ${tag}`, nextActionDate: "2026-12-20", ownerId: vendedor.userId, createdVia: "import" });
    expect(opp.o.source).toContain("https://exemplo.com/noticia");
    const notes = await db().select().from(activities).where(and(eq(activities.opportunityId, opp.o.id), eq(activities.subject, "Qualificação da prospecção")));
    expect(notes[0].body).toContain("Gatilho público: Três lojas novas");
    expect(notes[0].body).toContain("Argumento: Sede vizinha");

    const [beta] = await db().select().from(opportunities).where(eq(opportunities.companyId, existente.id));
    expect(beta.nextAction).toMatch(/primeiro contato/);
    expect(beta.nextActionDate).toBeTruthy();

    // Reimportar o mesmo arquivo não duplica nada.
    expect((await previewLeads(db(), vendedor, rows)).every((p) => p.status === "duplicada")).toBe(true);
    const again = await importLeads(db(), vendedor, rows);
    expect(again.opportunitiesCreated).toBe(0);
    expect(again.skipped).toHaveLength(2);
  });

  it("exige permissão de criar clientes e mexer no funil", async () => {
    const marketing = await makeUser("marketing");
    const rows = parseLeadSheets(sheet([["Empresa"], [`Empresa Delta ${uid()}`]])).rows;
    await expect(importLeads(db(), marketing, rows)).rejects.toThrow(/crm.edit|clients.create/);
  });
});

describe("Resultados comerciais: atividade não é faturamento", () => {
  it("mede cada etapa separadamente e só conta dinheiro recebido quando registrado", async () => {
    const vendedor = await makeUser("comercial");
    const financeiro = await makeUser("financeiro");
    const direcao = await makeUser("direcao");
    const c = await createCompany(db(), vendedor, { name: `Cliente Resultado ${uid()}` });
    const opp = await createOpportunity(db(), vendedor, { title: "Evento de inauguração", companyId: c.id, estimatedValueCents: 5_000_000 });
    const before = await getCommercialResults(db(), direcao, month);
    await db().insert(activities).values({ companyId: c.id, opportunityId: opp.id, type: "call", subject: "Ligação de apresentação", userId: vendedor.userId });
    await expect(addReceipt(db(), financeiro, opp.id, { amount: "1.000,00", receivedOn: `${month}-10` })).rejects.toThrow(/fechadas/);

    await moveOpportunity(db(), vendedor, opp.id, "negociacao_final");
    const mid = await getCommercialResults(db(), direcao, month);
    expect(mid.negotiation.n).toBe(before.negotiation.n + 1);
    expect(mid.won.n).toBe(before.won.n);
    expect(mid.received.valueCents).toBe(before.received.valueCents);

    await moveOpportunity(db(), vendedor, opp.id, "fechado");
    const won = await getCommercialResults(db(), direcao, month);
    expect(won.won.n).toBe(before.won.n + 1);
    expect(won.received.valueCents).toBe(before.received.valueCents); // fechado ≠ recebido

    await expect(addReceipt(db(), vendedor, opp.id, { amount: "1.000,00", receivedOn: `${month}-10` })).rejects.toThrow(/financeira/);
    const rec = await addReceipt(db(), financeiro, opp.id, { amount: "20.000,00", receivedOn: `${month}-10`, note: "1ª parcela" });
    expect(rec.amountCents).toBe(2_000_000);
    const after = await getCommercialResults(db(), direcao, month);
    expect(after.received.valueCents).toBe((before.received.valueCents ?? 0) + 2_000_000);
    expect(after.activity.total).toBeGreaterThan(before.activity.total);

    // Quem não vê valores recebe só contagens.
    const semValores = await getCommercialResults(db(), vendedor, month);
    expect(semValores.showMoney).toBe(false);
    expect(semValores.received.valueCents).toBeNull();
    expect(semValores.won.n).toBeGreaterThanOrEqual(1);

    await removeReceipt(db(), financeiro, rec.id);
    expect((await getCommercialResults(db(), direcao, month)).received.valueCents).toBe(before.received.valueCents);
  });

  it("metas: só a direção define; sem meta, nada é inventado", async () => {
    const direcao = await makeUser("direcao");
    const vendedor = await makeUser("comercial");
    const futuro = "2031-03";
    expect((await getCommercialResults(db(), direcao, futuro)).goals).toBeNull();
    await expect(setGoals(db(), vendedor, futuro, { newOpportunities: 10 })).rejects.toThrow(/direção/);
    await setGoals(db(), direcao, futuro, { newOpportunities: "20", proposalsSent: "6", contractsWon: "2", contractsValueCents: "50.000,00", receivedCents: "" });
    const g = (await getCommercialResults(db(), direcao, futuro)).goals!;
    expect(g).toMatchObject({ newOpportunities: 20, proposalsSent: 6, contractsWon: 2, contractsValueCents: 5_000_000, receivedCents: null });
    const v = (await getCommercialResults(db(), vendedor, futuro)).goals!;
    expect(v.contractsValueCents).toBeNull(); // valores escondidos de quem não tem permissão financeira
    expect(() => monthRange("2026-13")).toThrow();
  });
});

describe("Rotinas dos agentes", () => {
  it("estão cadastradas como automações de nível 2 com agenda", () => {
    const keys = AUTOMATION_DEFINITIONS.filter((a) => a.category === "Agentes");
    expect(keys.map((a) => a.key).sort()).toEqual(["agentes.comercial_diario", "agentes.conteudo_semanal", "agentes.prospeccao_diaria", "agentes.qualificacao_semanal", "agentes.radar_semanal", "agentes.relatorio_mensal"]);
    for (const a of keys) { expect(a.autonomyLevel).toBe(2); expect(a.scheduleCron).toBeTruthy(); expect(ROUTINE_HANDLERS[a.key]).toBeTruthy(); }
  });

  it("radar semanal: rotina do Agente de Inteligência de Mercado, sem IA não cria tarefa", async () => {
    const def = AUTOMATION_DEFINITIONS.find((a) => a.key === "agentes.radar_semanal")!;
    expect(def.scheduleCron).toBe("0 10 * * 1");
    const r = await runAutomation("agentes.radar_semanal", "test");
    expect(r.status).toBe("success");
    expect(JSON.stringify(r.result)).toMatch(/IA não configurada/);
  });

  it("a diretriz estratégica do proprietário mantém as autorizações da matriz de autonomia", async () => {
    const { STRATEGIC_DIRECTIVE } = await import("@/server/agents/directive");
    expect(STRATEGIC_DIRECTIVE).toMatch(/matriz de autonomia/);
    expect(STRATEGIC_DIRECTIVE).toMatch(/Investimentos, contratos, compromissos financeiros/);
    expect(STRATEGIC_DIRECTIVE).toMatch(/Nunca invente dados/);
  });

  it("sem IA configurada, a rotina não cria tarefa e registra o motivo", async () => {
    const r = await runAutomation("agentes.conteudo_semanal", "test");
    expect(r.status).toBe("success");
    expect(JSON.stringify(r.result)).toMatch(/IA não configurada/);
  });

  it("com trabalho real, cria uma tarefa para o agente certo, com a direção como mandante; não duplica", async () => {
    setProviderOverride({ provider: new ScriptedProvider([]) });
    const vendedor = await makeUser("comercial");
    const c = await createCompany(db(), vendedor, { name: `Lead Rotina ${uid()}`, phone: "(19) 3333-0000" });
    await createOpportunity(db(), vendedor, { title: "Follow-up de hoje", companyId: c.id, nextAction: "Ligar para confirmar reunião", nextActionDate: "2026-01-02" });

    const r1 = await runAutomation("agentes.comercial_diario", "test");
    const det = (r1.result as { detalhes: { tarefa: string } }).detalhes;
    expect(det.tarefa).toBeTruthy();
    const [t] = await db().select({ t: agentTasks, agentKey: agents.key }).from(agentTasks).innerJoin(agents, eq(agents.id, agentTasks.agentId)).where(eq(agentTasks.id, det.tarefa));
    expect(t.agentKey).toBe("comercial");
    expect(t.t).toMatchObject({ origin: "automation", relatedEntityType: "automation", relatedEntityId: "agentes.comercial_diario", status: "queued" });
    expect(t.t.instructions).toContain("Ligar para confirmar reunião");
    expect(t.t.instructions).toContain("preparar_mensagem_venda"); // rascunho para aprovação; nada é enviado

    const r2 = await runAutomation("agentes.comercial_diario", "test");
    expect(JSON.stringify(r2.result)).toMatch(/ainda não terminou/);

    const conteudo = await runAutomation("agentes.conteudo_semanal", "test");
    const ct = (conteudo.result as { detalhes: { agente: string } }).detalhes;
    expect(ct.agente).toBe("marketing");
  });

  it("sem nada a fazer, ou com agentes pausados, não cria atividade artificial", async () => {
    setProviderOverride({ provider: new ScriptedProvider([]) });
    const admin = await makeUser("admin");
    await setSetting(db(), admin, SETTING_KEYS.agentsPaused, true);
    expect(JSON.stringify((await runAutomation("agentes.conteudo_semanal", "test")).result)).toMatch(/pausados/);
    await setSetting(db(), admin, SETTING_KEYS.agentsPaused, false);

    // Dentro de uma transação desfeita no fim: nenhuma oportunidade aberta.
    let captured: unknown = null;
    await db().transaction(async (tx) => {
      await tx.update(opportunities).set({ deletedAt: new Date() });
      captured = await ROUTINE_HANDLERS["agentes.comercial_diario"](tx, {});
      tx.rollback();
    }).catch(() => undefined);
    expect(JSON.stringify(captured)).toMatch(/Nenhuma empresa para contatar/);
    const [{ n }] = await db().select({ n: sql<number>`count(*)::int` }).from(opportunities).where(sql`${opportunities.nextActionDate} is not null`);
    expect(n).toBeGreaterThan(0); // o banco real não foi alterado
  });
});

describe("Pesquisa web dos agentes", () => {
  const okJson = (body: unknown) => new Response(JSON.stringify(body), { status: 200, headers: { "content-type": "application/json" } });

  it("o adaptador da Anthropic envia a ferramenta de servidor, guarda as fontes e conta as buscas", async () => {
    let sent: any = null;
    const fetchImpl = (async (_url: string, init: RequestInit) => {
      sent = JSON.parse(String(init.body));
      return okJson({
        model: "claude-sonnet-5-5", stop_reason: "end_turn",
        content: [
          { type: "server_tool_use", id: "srvtoolu_1", name: "web_search", input: { query: "inauguração Sumaré" } },
          { type: "web_search_tool_result", tool_use_id: "srvtoolu_1", content: [] },
          { type: "text", text: "A rede abre duas lojas em 2027.", citations: [{ type: "web_search_result_location", url: "https://exemplo.com/a", title: "A" }] },
        ],
        usage: { input_tokens: 1000, output_tokens: 100, server_tool_use: { web_search_requests: 2 } },
      });
    }) as unknown as typeof fetch;
    const p = new AnthropicProvider("chave-falsa", "https://api.teste", fetchImpl);
    const res = await p.chat({ model: "claude-sonnet-5-5", system: "s", messages: [{ role: "user", content: [text("oi")] }], tools: [{ name: "consultar_funil", description: "d", inputSchema: { type: "object" } }], webSearch: { maxUses: 3 } });
    expect(sent.tools[0]).toMatchObject({ type: "web_search_20250305", name: "web_search", max_uses: 3 });
    expect(sent.tools[1]).toMatchObject({ name: "consultar_funil", cache_control: { type: "ephemeral" } });
    expect(res.content).toEqual([{ type: "text", text: "A rede abre duas lojas em 2027. [fonte: https://exemplo.com/a]" }]);
    expect(res.usage.webSearchRequests).toBe(2);
    const semBusca = costUsdMicros("claude-sonnet-5-5", { ...res.usage, webSearchRequests: 0 })!;
    expect(costUsdMicros("claude-sonnet-5-5", res.usage)! - semBusca).toBe(20_000); // 2 buscas × US$ 0,01
  });

  it("se a organização não habilitou a pesquisa web, refaz a chamada sem ela e avisa", async () => {
    const bodies: any[] = [];
    const fetchImpl = (async (_url: string, init: RequestInit) => {
      const b = JSON.parse(String(init.body));
      bodies.push(b);
      if (b.tools?.some((t: any) => t.type === "web_search_20250305")) {
        return new Response(JSON.stringify({ error: { message: "web_search is not enabled for this organization" } }), { status: 400 });
      }
      return okJson({ model: "m", stop_reason: "end_turn", content: [{ type: "text", text: "ok" }], usage: { input_tokens: 1, output_tokens: 1 } });
    }) as unknown as typeof fetch;
    const res = await new AnthropicProvider("k", "https://api.teste", fetchImpl).chat({ model: "m", system: "s", messages: [{ role: "user", content: [text("oi")] }], webSearch: { maxUses: 2 } });
    expect(bodies).toHaveLength(2);
    expect(bodies[1].tools).toBeUndefined();
    expect(res.notices?.[0]).toMatch(/Pesquisa web indisponível/);
  });

  it("só vai para os agentes de prospecção e só quando a direção liga a opção", async () => {
    const admin = await makeUser("admin");
    const direcao = await makeUser("direcao");
    const provider = new ScriptedProvider([() => [text("Feito.")], () => [text("Feito.")], () => [text("Feito.")]]);
    setProviderOverride({ provider });
    const { assignTask } = await import("@/server/agents/tasks");
    const mk = async (agentKey: string) => (await assignTask(db(), direcao, { agentKey, title: `Teste web ${agentKey}`, instructions: "Pesquise empresas com inauguração prevista na região." })).task.id;

    await mk("comercial");
    await dispatchAgents({ workerId: "t", maxTasks: 1 });
    expect(provider.requests[0].webSearch).toBeUndefined(); // desligada por padrão

    await setSetting(db(), admin, SETTING_KEYS.agentsWebSearch, true);
    await mk("comercial");
    await dispatchAgents({ workerId: "t", maxTasks: 1 });
    expect(provider.requests[1].webSearch).toEqual({ maxUses: 3 });

    await mk("bi");
    await dispatchAgents({ workerId: "t", maxTasks: 1 });
    expect(provider.requests[2].webSearch).toBeUndefined(); // BI não pesquisa na web
  });
});
