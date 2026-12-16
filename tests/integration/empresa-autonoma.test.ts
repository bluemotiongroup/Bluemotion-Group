import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { and, eq, sql } from "drizzle-orm";
import { getDb } from "@/server/db/client";
import { agentMessages, agentTasks, agents, aiMemory, aiToolExecutions, aiUsage, approvals, departments, notifications, tasks } from "@/server/db/schema";
import { setProviderOverride } from "@/server/ai/router";
import { runJarvis } from "@/server/ai/jarvis";
import { ensureToolsRegistered } from "@/server/ai/tools";
import { executeTool, getTool } from "@/server/ai/tools/registry";
import { AGENTS, agentForDepartment } from "@/server/ai/agents/definitions";
import { ORG_DEPARTMENTS } from "@/server/agents/org";
import { MAX_SUBTASKS, assignTask, getAgentRow, pendingForUser, setAgentConfig, setToolAutonomy } from "@/server/agents/tasks";
import { AGENTS_PAUSED_KEY, claimNextTask, dispatchAgents, recoverStaleTasks } from "@/server/agents/runtime";
import { companyMetrics } from "@/server/agents/metrics";
import { getCompanyState } from "@/server/agents/state";
import { decideApproval } from "@/server/modules/approvals-decide";
import { setSetting } from "@/server/modules/settings";
import { setPermissionOverride } from "@/server/modules/users";
import { asAgent } from "@/server/auth/rbac";
import { actorForUser } from "@/server/auth/rbac";
import { ProviderError, type ChatRequest, type ChatResponse, type LLMProvider } from "@/server/ai/providers/types";
import { ScriptedProvider, call, lastToolResult, makeUser, text, uid } from "../helpers";

/**
 * EMPRESA AUTÔNOMA — núcleo de agentes (0.6.0). Provedor roteirizado no lugar do modelo; todo o resto é real:
 * banco, fila, permissões do mandante, matriz de autonomia, aprovações, delegação, falhas, pausa e indicadores.
 */
/** Responde em partes: as primeiras param no limite de tamanho (max_tokens), a última termina normalmente. */
class LongReportProvider implements LLMProvider {
  readonly name = "relatorio-longo";
  requests: ChatRequest[] = [];
  constructor(private parts: string[]) {}
  async chat(req: ChatRequest): Promise<ChatResponse> {
    const i = this.requests.length;
    this.requests.push(JSON.parse(JSON.stringify(req)));
    const last = i >= this.parts.length - 1;
    return { provider: this.name, model: req.model, content: [{ type: "text", text: this.parts[Math.min(i, this.parts.length - 1)] }], stopReason: last ? "end_turn" : "max_tokens", usage: { inputTokens: 100, outputTokens: 20, cacheReadTokens: 0, cacheWriteTokens: 0 } };
  }
}

class FailingProvider implements LLMProvider {
  readonly name = "falhando";
  calls = 0;
  async chat(_req: ChatRequest): Promise<ChatResponse> { this.calls++; throw new ProviderError("erro 500 simulado do provedor", "falhando", 500, false); }
}

const db = () => getDb();
const runOne = () => dispatchAgents({ workerId: "teste", maxTasks: 1 });
const taskById = async (id: string) => (await db().select().from(agentTasks).where(eq(agentTasks.id, id)))[0];
const agentByKey = async (key: string) => getAgentRow(db(), key);

beforeEach(async () => {
  ensureToolsRegistered();
  // Isola cada cenário: nada pendente na fila e agentes em estado inicial.
  await db().update(agentTasks).set({ status: "cancelled" }).where(sql`${agentTasks.status} in ('queued','running','waiting_approval','waiting_subtasks')`);
  await db().update(agents).set({ state: "idle", enabled: true, consecutiveFailures: 0, currentTaskId: null, stateReason: null });
});
afterEach(() => setProviderOverride(null));

describe("Estrutura da empresa", () => {
  it("tem 22 departamentos com missão e 23 agentes coerentes com o código", async () => {
    const depts = await db().select().from(departments);
    for (const d of ORG_DEPARTMENTS) {
      const row = depts.find((x) => x.slug === d.slug);
      expect(row?.mission, d.slug).toBe(d.mission);
      expect(row?.area).toBe(d.area);
      expect(agentForDepartment(d.slug), `responsável por ${d.slug}`).toBeTruthy();
    }
    const rows = await db().select().from(agents);
    expect(rows).toHaveLength(AGENTS.length);
    expect(AGENTS).toHaveLength(23);
    expect(AGENTS.filter((a) => a.capability === "planned")).toHaveLength(6);
    for (const a of AGENTS) {
      // Nenhum agente fictício: vaga planejada não tem ferramentas; os demais só usam ferramentas que existem.
      if (a.capability === "planned") expect(a.tools, a.key).toHaveLength(0);
      else expect(a.tools.length, a.key).toBeGreaterThan(0);
      for (const t of a.tools) expect(getTool(t), `${a.key} → ${t}`).toBeTruthy();
      if (a.reportsTo) expect(AGENTS.some((x) => x.key === a.reportsTo)).toBe(true);
    }
  });
});

describe("Jarvis como CEO", () => {
  it("na conversa, atribui trabalho a um departamento: a tarefa vai para a fila com o mandante e a mensagem de delegação", async () => {
    const owner = await makeUser("direcao", { name: "Proprietário Teste" });
    const p = new ScriptedProvider([
      (req) => {
        const names = req.tools!.map((t) => t.name);
        expect(names).toEqual(expect.arrayContaining(["atribuir_tarefa", "acompanhar_tarefas", "indicadores_empresa"]));
        expect(names).not.toContain("escalar"); // só existe dentro de tarefas de agente
        expect(req.system).toContain("CEO da Bluemotion");
        return [call("tu_a", "atribuir_tarefa", { agente: "comercial", titulo: "Levantar oportunidades paradas", instrucoes: "Liste as oportunidades paradas há mais de 14 dias e proponha o próximo passo de cada uma." })];
      },
      (req) => {
        const r = lastToolResult(req);
        expect(r.status).toBe("success");
        expect(r.dados.status).toBe("na fila");
        return [text(`Tarefa #${r.dados.numero} atribuída ao Comercial.`)];
      },
    ]);
    setProviderOverride({ provider: p, model: "claude-sonnet-5-5" });
    const r = await runJarvis({ userId: owner.userId!, message: "Jarvis, peça ao comercial para revisar as oportunidades paradas" });
    expect(r.reply).toContain("atribuída");
    const [t] = await db().select().from(agentTasks).where(eq(agentTasks.conversationId, r.conversationId));
    expect(t.status).toBe("queued");
    expect(t.origin).toBe("jarvis");
    expect(t.requestedByUserId).toBe(owner.userId);
    const [m] = await db().select().from(agentMessages).where(eq(agentMessages.taskId, t.id));
    expect(m).toMatchObject({ kind: "delegation", fromAgentKey: "jarvis", toAgentKey: "comercial" });
  });
});

describe("Runtime dos agentes", () => {
  it("executa a tarefa no worker com as ferramentas do cargo, registra custo e resultado e avisa o mandante", async () => {
    const owner = await makeUser("direcao");
    const { task } = await assignTask(db(), owner, { agentKey: "bi", title: "Panorama da operação", instructions: "Monte um panorama da operação dos últimos 30 dias com a origem dos números." });
    const p = new ScriptedProvider([
      (req) => {
        expect(req.system).toContain("TAREFA AUTÔNOMA");
        expect(req.system).toContain("seu teto: nível 1");
        const names = req.tools!.map((t) => t.name);
        expect(names).toEqual(expect.arrayContaining(["resumo_operacao", "indicadores_empresa", "escalar", "preparar_acao_humana"]));
        expect(names).not.toContain("criar_proposta"); // fora do cargo
        expect(JSON.stringify(req.messages)).toContain(`TAREFA #${task.number}`);
        return [call("tu_1", "resumo_operacao", { periodo: "30d" })];
      },
      (req) => {
        expect(lastToolResult(req).status).toBe("success");
        return [text("DADOS CONFIRMADOS: indicadores do banco. ESTIMATIVAS: nenhuma.")];
      },
    ]);
    setProviderOverride({ provider: p, model: "claude-opus-5-5" });
    const d = await runOne();
    expect(d.ran).toEqual([{ taskId: task.id, status: "done" }]);
    const t = await taskById(task.id);
    expect(t.status).toBe("done");
    expect(t.result).toContain("DADOS CONFIRMADOS");
    expect(t.attempts).toBe(1);
    expect(t.humanInterventions).toBe(0);
    const usage = await db().select().from(aiUsage).where(eq(aiUsage.agentTaskId, task.id));
    expect(usage).toHaveLength(2);
    expect(usage.every((u) => u.agentKey === "bi")).toBe(true);
    const execs = await db().select().from(aiToolExecutions).where(eq(aiToolExecutions.agentTaskId, task.id));
    expect(execs.map((e) => `${e.toolName}:${e.status}`)).toEqual(["resumo_operacao:success"]);
    expect((await agentByKey("bi")).state).toBe("idle");
    const [n] = await db().select().from(notifications).where(and(eq(notifications.userId, owner.userId!), eq(notifications.entityId, task.id)));
    expect(n.title).toContain("concluída");
    const m = await companyMetrics(db());
    expect(m.totals.done).toBeGreaterThanOrEqual(1);
    expect(m.totals.autonomyRate).not.toBeNull();
  });

  it("relatório que passa do limite de tamanho é continuado e entregue inteiro, não cortado", async () => {
    const owner = await makeUser("direcao");
    const { task } = await assignTask(db(), owner, { agentKey: "mercado", title: "Radar longo", instructions: "Entregue o radar completo." });
    const p = new LongReportProvider(["Oportunidade 1 e 2. ", "Oportunidade 3 e 4. ", "Oportunidade 5. Fim."]);
    setProviderOverride({ provider: p, model: "claude-opus-5-5" });
    await runOne();
    const t = await taskById(task.id);
    expect(t.status).toBe("done");
    expect(t.result).toBe("Oportunidade 1 e 2. Oportunidade 3 e 4. Oportunidade 5. Fim.");
    expect(p.requests).toHaveLength(3);
    expect(p.requests[0].maxTokens).toBe(8000);
    expect(JSON.stringify(p.requests[1].messages)).toContain("Continue exatamente de onde parou");
  });

  it("o agente nunca tem mais permissão que o mandante", async () => {
    const admin = await makeUser("admin");
    const colab = await makeUser("colaborador");
    await setPermissionOverride(db(), admin, colab.userId!, "company.view", "grant");
    await setPermissionOverride(db(), admin, colab.userId!, "company.assign", "grant");
    const mandante = await actorForUser(db(), colab.userId!);
    const { task } = await assignTask(db(), mandante, { agentKey: "comercial", title: "Revisar funil", instructions: "Revise o funil comercial e aponte gargalos." });
    const p = new ScriptedProvider([
      (req) => {
        const names = req.tools!.map((t) => t.name);
        expect(names).not.toContain("consultar_funil");
        expect(names).not.toContain("buscar_cliente");
        return [call("x1", "consultar_funil", {})]; // o modelo tenta mesmo assim
      },
      (req) => { expect(lastToolResult(req).status).toBe("denied"); return [text("Sem permissão para ver o funil; escalo se necessário.")]; },
    ]);
    setProviderOverride({ provider: p });
    await runOne();
    const [e] = await db().select().from(aiToolExecutions).where(eq(aiToolExecutions.agentTaskId, task.id));
    expect(e.status).toBe("denied");
  });

  it("acima do teto de autonomia a ação vira aprovação; aprovada, executa e encerra a tarefa", async () => {
    const owner = await makeUser("direcao");
    expect((await agentByKey("conhecimento")).autonomyCeiling).toBe(1);
    const conteudo = `Processo ${uid()}: toda proposta de evento traz opção 01 e opção 02.`;
    const { task } = await assignTask(db(), owner, { agentKey: "conhecimento", title: "Registrar padrão de propostas", instructions: "Registre na memória o padrão de opções nas propostas de evento." });
    const p = new ScriptedProvider([
      () => [call("m1", "registrar_memoria", { escopo: "process", conteudo, origem: "Proprietário, tarefa de agente", confiabilidade: "confirmed" })],
      (req) => {
        const r = lastToolResult(req);
        expect(r.status).toBe("pending_approval");
        return [text("Registro preparado; aguardando aprovação (nível 2 acima do meu teto 1).")];
      },
    ]);
    setProviderOverride({ provider: p });
    await runOne();
    let t = await taskById(task.id);
    expect(t.status).toBe("waiting_approval");
    expect(t.humanInterventions).toBe(1);
    expect((await agentByKey("conhecimento")).state).toBe("waiting_approval");
    expect(await db().select().from(aiMemory).where(eq(aiMemory.content, conteudo))).toHaveLength(0); // nada executado ainda
    const [ap] = await db().select().from(approvals).where(sql`${approvals.payload}->>'agentTaskId' = ${task.id}`);
    expect(ap.consequences).toContain("acima do teto");
    const pend = await pendingForUser(db(), owner);
    expect(pend.approvals.map((a) => a.id)).toContain(ap.id);

    await decideApproval(db(), owner, ap.id, "approve", "ok");
    expect(await db().select().from(aiMemory).where(eq(aiMemory.content, conteudo))).toHaveLength(1);
    t = await taskById(task.id);
    expect(t.status).toBe("done");
    expect(t.result).toContain("aprovada e executada");
    expect((await agentByKey("conhecimento")).state).toBe("idle");
  });

  it("nível 4 nunca é executado: o agente prepara a ação como pendência humana", async () => {
    const owner = await makeUser("direcao");
    await setToolAutonomy(db(), owner, "criar_tarefa", 4, "teste de nível 4");
    try {
      const { task } = await assignTask(db(), owner, { agentKey: "operacoes", title: "Pagamento do fornecedor de som", instructions: "Providencie o pagamento do fornecedor de som do evento." });
      const p = new ScriptedProvider([
        () => [call("c1", "criar_tarefa", { titulo: "Pagar fornecedor" })],
        (req) => {
          expect(lastToolResult(req).erro).toContain("Nível 4");
          return [call("h1", "preparar_acao_humana", { titulo: "Pagar fornecedor de som", descricao: "Pagamento do fornecedor de som do evento: conferir nota e valor antes de pagar." })];
        },
        () => [text("Pagamento preparado para o proprietário (nível 4).")],
      ]);
      setProviderOverride({ provider: p });
      await runOne();
      const t = await taskById(task.id);
      expect(t.status).toBe("done");
      expect(t.humanInterventions).toBe(1);
      const pend = await pendingForUser(db(), owner);
      expect(pend.human.map((h) => h.title)).toContain("Pagar fornecedor de som");
      const [h] = await db().select().from(tasks).where(eq(tasks.title, "Pagar fornecedor de som"));
      expect(h.assigneeId).toBe(owner.userId);
      // Também fora das tarefas autônomas: nível 4 é recusado
      const r = await executeTool({ actor: asAgent(owner, "jarvis"), toolName: "criar_tarefa", rawInput: { titulo: "Tarefa direta na conversa" } });
      expect(r.status).toBe("denied");
    } finally {
      await setToolAutonomy(db(), owner, "criar_tarefa", null);
    }
  });

  it("delega a outro departamento, espera a subtarefa e retoma para consolidar", async () => {
    const owner = await makeUser("direcao");
    const { task: parent } = await assignTask(db(), owner, { agentKey: "comercial", title: "Proposta para evento grande", instructions: "Prepare a estratégia comercial e peça ao financeiro a margem mínima." });
    let childId = "";
    const p = new ScriptedProvider([
      () => [call("d1", "atribuir_tarefa", { agente: "financeiro", titulo: "Margem mínima para evento", instrucoes: "Informe a margem estimada das propostas aceitas como referência." })],
      (req) => { childId = lastToolResult(req).dados.tarefaId; return [text("Estratégia pronta; aguardando o financeiro.")]; },
      (req) => { expect(JSON.stringify(req.messages)).toContain("subtarefa da tarefa"); return [text("Margem estimada de referência: sem propostas aceitas no período.")]; },
      (req) => {
        const flat = JSON.stringify(req.messages);
        expect(flat).toContain("RETOMADA");
        expect(flat).toContain("Margem estimada de referência");
        return [text("Consolidado: estratégia + margem do financeiro.")];
      },
    ]);
    setProviderOverride({ provider: p });
    await runOne();
    expect((await taskById(parent.id)).status).toBe("waiting_subtasks");
    const child = await taskById(childId);
    expect(child).toMatchObject({ depth: 1, origin: "agent", requestedByAgentKey: "comercial", requestedByUserId: owner.userId, parentTaskId: parent.id });

    await runOne(); // financeiro
    expect((await taskById(childId)).status).toBe("done");
    expect((await taskById(parent.id)).status).toBe("queued"); // retomada automática

    await runOne(); // comercial consolida
    const done = await taskById(parent.id);
    expect(done.status).toBe("done");
    expect(done.result).toContain("Consolidado");
    const state = await getCompanyState(db(), owner);
    expect(state.links.some((l) => l.from === "comercial" && l.to === "financeiro" && l.kind === "delegation")).toBe(true);
  });

  it("limites de delegação: profundidade, número de subtarefas, vagas planejadas e autodelegação", async () => {
    const owner = await makeUser("direcao");
    const { task: parent } = await assignTask(db(), owner, { agentKey: "jarvis", title: "Plano de crescimento", instructions: "Divida o plano de crescimento entre as áreas." });
    const jarvis = asAgent(owner, "jarvis");
    for (let i = 0; i < MAX_SUBTASKS; i++) await assignTask(db(), jarvis, { agentKey: i % 2 ? "comercial" : "marketing", title: `Parte ${i}`, instructions: "Parte do plano de crescimento." }, { parentTaskId: parent.id });
    await expect(assignTask(db(), jarvis, { agentKey: "bi", title: "Parte extra", instructions: "Mais uma parte do plano." }, { parentTaskId: parent.id })).rejects.toThrow(/subtarefas/);
    await expect(assignTask(db(), owner, { agentKey: "juridico", title: "Contrato", instructions: "Revise o contrato do cliente." })).rejects.toThrow(/vaga planejada/);
    await expect(assignTask(db(), jarvis, { agentKey: "jarvis", title: "Eu mesmo", instructions: "Delegar para mim mesmo." }, { parentTaskId: parent.id })).rejects.toThrow(/si mesmo|subtarefas/);
    const { task: deep } = await assignTask(db(), owner, { agentKey: "comercial", title: "Profunda", instructions: "Tarefa no limite de profundidade." });
    await db().update(agentTasks).set({ depth: 3 }).where(eq(agentTasks.id, deep.id));
    await expect(assignTask(db(), asAgent(owner, "comercial"), { agentKey: "financeiro", title: "Mais fundo", instructions: "Uma delegação além do limite." }, { parentTaskId: deep.id })).rejects.toThrow(/níveis/);
  });

  it("falhas: tenta de novo com espera, esgota, escala, avisa e pausa o agente após 3 falhas seguidas", async () => {
    const owner = await makeUser("direcao");
    const { task } = await assignTask(db(), owner, { agentKey: "qualidade", title: "Revisar entregas da semana", instructions: "Revise as entregas da semana e aponte pendências." });
    setProviderOverride({ provider: new FailingProvider() });
    let r = await runOne();
    expect(r.ran[0].status).toBe("queued");
    let t = await taskById(task.id);
    expect(t.attempts).toBe(1);
    expect(t.runAfter.getTime()).toBeGreaterThan(Date.now());
    expect((await agentByKey("qualidade")).state).toBe("error");
    expect((await runOne()).ran).toHaveLength(0); // ainda esperando o tempo da nova tentativa

    for (let i = 0; i < 2; i++) {
      await db().update(agentTasks).set({ runAfter: new Date() }).where(eq(agentTasks.id, task.id));
      r = await runOne();
    }
    t = await taskById(task.id);
    expect(t.status).toBe("failed");
    expect(t.attempts).toBe(3);
    expect(t.humanInterventions).toBe(1);
    const msgs = await db().select().from(agentMessages).where(eq(agentMessages.taskId, task.id));
    expect(msgs.some((m) => m.kind === "escalation" && m.toAgentKey === "jarvis")).toBe(true);
    const a = await agentByKey("qualidade");
    expect(a.state).toBe("paused");
    expect(a.consecutiveFailures).toBe(3);
    const notes = await db().select().from(notifications).where(eq(notifications.userId, owner.userId!));
    expect(notes.some((n) => n.kind === "agent_task_failed")).toBe(true);
    expect(notes.some((n) => n.kind === "agent_paused")).toBe(true);
    await expect(assignTask(db(), owner, { agentKey: "qualidade", title: "Outra", instructions: "Outra tarefa de revisão." })).rejects.toThrow(/pausado/);
    await setAgentConfig(db(), owner, "qualidade", { enabled: true });
    expect((await agentByKey("qualidade")).state).toBe("idle");
  });

  it("sem IA configurada, ou com os interruptores desligados, as tarefas esperam sem gastar tentativas", async () => {
    const owner = await makeUser("direcao");
    const { task } = await assignTask(db(), owner, { agentKey: "mercado", title: "Perfil da carteira", instructions: "Analise o perfil da carteira de clientes por segmento." });
    let r = await runOne();
    expect(r.skipped).toMatch(/IA não configurada/);
    expect(await taskById(task.id)).toMatchObject({ status: "queued", attempts: 0 });

    setProviderOverride({ provider: new ScriptedProvider([]) });
    const admin = await makeUser("admin");
    await setSetting(db(), admin, AGENTS_PAUSED_KEY, true);
    try {
      r = await runOne();
      expect(r.skipped).toMatch(/pausados/);
      expect((await taskById(task.id)).attempts).toBe(0);
    } finally {
      await setSetting(db(), admin, AGENTS_PAUSED_KEY, false);
    }
  });

  it("escalar: para o superior (que recebe a tarefa) ou direto para o mandante", async () => {
    const owner = await makeUser("direcao");
    const { task } = await assignTask(db(), owner, { agentKey: "marketing", title: "Campanha de verão", instructions: "Planeje a campanha de verão com orçamento de mídia." });
    const p = new ScriptedProvider([
      () => [call("e1", "escalar", { motivo: "Não há módulo de campanhas nem orçamento de mídia definido; preciso de decisão do CEO." })],
      (req) => { expect(lastToolResult(req).dados.para).toBe("jarvis"); return [text("Escalado ao CEO.")]; },
    ]);
    setProviderOverride({ provider: p });
    await runOne();
    const t = await taskById(task.id);
    expect(t).toMatchObject({ status: "escalated", escalatedTo: "jarvis" });
    const forJarvis = await db().select().from(agentTasks).where(eq(agentTasks.title, "Escalonamento: Campanha de verão"));
    expect(forJarvis[0].status).toBe("queued");
    expect(forJarvis[0].instructions).toContain("Não há módulo de campanhas");
    await db().update(agentTasks).set({ status: "cancelled" }).where(eq(agentTasks.id, forJarvis[0].id)); // isola o próximo cenário

    const { task: t2 } = await assignTask(db(), owner, { agentKey: "eventos", title: "Montagem no sábado", instructions: "Confirme a montagem do evento no sábado às 6h." });
    const p2 = new ScriptedProvider([
      () => [call("e2", "escalar", { motivo: "A montagem exige presença física de um responsável no local.", para_proprietario: true })],
      () => [text("Escalado ao proprietário.")],
    ]);
    setProviderOverride({ provider: p2 });
    await runOne();
    expect(await taskById(t2.id)).toMatchObject({ status: "escalated", escalatedTo: "owner", humanInterventions: 1 });
    const pend = await pendingForUser(db(), owner);
    expect(pend.escalated.map((x) => x.id)).toContain(t2.id);
  });

  it("recupera tarefas abandonadas por um worker que caiu e não roda duas tarefas do mesmo agente ao mesmo tempo", async () => {
    const owner = await makeUser("direcao");
    const { task: a } = await assignTask(db(), owner, { agentKey: "audiovisual", title: "Roteiro A", instructions: "Escreva o roteiro A do vídeo institucional." });
    await assignTask(db(), owner, { agentKey: "audiovisual", title: "Roteiro B", instructions: "Escreva o roteiro B do vídeo institucional." });
    const first = await claimNextTask(db(), "w1");
    expect(first?.id).toBe(a.id);
    expect(await claimNextTask(db(), "w2")).toBeNull(); // o mesmo agente já está ocupado
    await db().update(agentTasks).set({ lockedAt: new Date(Date.now() - 20 * 60_000) }).where(eq(agentTasks.id, a.id));
    expect(await recoverStaleTasks(db())).toBe(1);
    expect((await taskById(a.id)).status).toBe("queued");
  });

  it("o estado da empresa (tela e escritório 3D) vem dos registros reais", async () => {
    const owner = await makeUser("direcao");
    const s = await getCompanyState(db(), owner);
    expect(s.agents).toHaveLength(23);
    expect(s.departments).toHaveLength(22);
    const planned = s.agents.filter((a) => a.capability === "planned");
    expect(planned).toHaveLength(6);
    expect(planned.every((a) => a.tools.length === 0)).toBe(true);
    expect(s.ai.available).toBe(false); // sem provedor neste teste
    await db().update(agents).set({ state: "error", stateReason: "falha simulada" }).where(eq(agents.key, "eventos"));
    const s2 = await getCompanyState(db(), owner);
    expect(s2.agents.find((a) => a.key === "eventos")).toMatchObject({ state: "error", stateReason: "falha simulada" });
    const colab = await makeUser("colaborador");
    await expect(getCompanyState(db(), colab)).rejects.toThrow(/company.view/);
  });
});
