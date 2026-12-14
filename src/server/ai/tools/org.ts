import { z } from "zod";
import { defineTool } from "./registry";
import { AGENTS } from "../agents/definitions";
import { assignTask, escalateTask, getAgentTaskDetail, humanActionInput, listAgentTasks, prepareHumanAction } from "../../agents/tasks";
import { companyMetrics } from "../../agents/metrics";
import { ValidationError } from "../../errors";

const isoDate = z.string().regex(/^\d{4}-\d{2}-\d{2}$/).describe("Data no formato AAAA-MM-DD");
const assignable = AGENTS.filter((a) => a.capability !== "planned");
const roster = assignable.map((a) => `${a.key} (${a.title}${a.capability === "limited" ? " — limitado" : ""})`).join("; ");
const planned = AGENTS.filter((a) => a.capability === "planned").map((a) => a.title).join(", ");

/** Ferramentas de organização: atribuir, acompanhar, escalar, preparar ação humana e indicadores da empresa. */
export const orgTools = [
  defineTool({
    name: "atribuir_tarefa", version: "1.0", domain: "empresa", risk: "write", level: 1, permissions: ["company.assign"],
    description: `Atribui uma tarefa a um agente/departamento, executada em segundo plano pelo worker (não responde agora). Use para trabalho que leva tempo ou envolve várias áreas; acompanhe com acompanhar_tarefas. Dentro de uma tarefa, cria uma subtarefa (delegação) e a sua tarefa espera o resultado. Agentes: ${roster}. Vagas planejadas que NÃO recebem tarefas: ${planned}.`,
    input: z.object({
      agente: z.string().describe("Chave do agente responsável (ex.: comercial, financeiro, operacoes)"),
      titulo: z.string().min(3).max(200),
      instrucoes: z.string().min(10).max(8000).describe("O que fazer, com todo o contexto (ids, nomes, datas, valores) e o critério de pronto"),
      prioridade: z.enum(["low", "medium", "high", "urgent"]).default("medium"),
      prazo: isoDate.optional(),
    }),
    run: async ({ tx, actor, conversationId, agentTaskId }, i) => {
      if (agentTaskId && i.agente === "jarvis") throw new ValidationError("Para levar algo ao Jarvis de dentro de uma tarefa, use escalar.");
      const { task, agent } = await assignTask(tx, actor, { agentKey: i.agente, title: i.titulo, instructions: i.instrucoes, priority: i.prioridade, dueDate: i.prazo ?? null }, { parentTaskId: agentTaskId, conversationId });
      return { criada: true, tarefaId: task.id, numero: task.number, agente: agent.name, status: "na fila", subtarefa: !!agentTaskId, link: `/empresa/tarefas/${task.id}` };
    },
  }),
  defineTool({
    name: "acompanhar_tarefas", version: "1.0", domain: "empresa", risk: "read", permissions: ["company.view"],
    description: "Situação das tarefas dos agentes: lista (abertas, encerradas ou todas, opcionalmente de um agente) ou o detalhe de uma tarefa com resultado, subtarefas e mensagens.",
    input: z.object({
      tarefa_id: z.string().uuid().optional(),
      situacao: z.enum(["abertas", "encerradas", "todas"]).default("abertas"),
      agente: z.string().optional(),
    }),
    run: async ({ tx, actor }, i) => {
      if (i.tarefa_id) {
        const d = await getAgentTaskDetail(tx, actor, i.tarefa_id);
        return {
          numero: d.t.number, titulo: d.t.title, agente: d.agentName, status: d.t.status, resultado: d.t.result, erro: d.t.error, mandante: d.requesterName,
          subtarefas: d.children.map((c) => ({ id: c.id, numero: c.number, titulo: c.title, agente: c.agentName, status: c.status })),
          mensagens: d.messages.slice(-10).map((m) => ({ tipo: m.kind, de: m.fromAgentKey ?? m.userName ?? "sistema", para: m.toAgentKey, texto: m.body.slice(0, 600) })),
          custoUsd: d.cost.usd,
        };
      }
      const status = i.situacao === "abertas" ? ["queued", "running", "waiting_approval", "waiting_subtasks"] as const
        : i.situacao === "encerradas" ? ["done", "failed", "escalated", "cancelled"] as const : undefined;
      const rows = await listAgentTasks(tx, actor, { status: status ? [...status] : undefined, agentKey: i.agente, limit: 30 });
      return { fonte: "Tarefas de agentes no banco do BluemotionOS", tarefas: rows.map((r) => ({ id: r.id, numero: r.number, titulo: r.title, agente: r.agentName, status: r.status, criadaEm: r.createdAt, mandante: r.requesterName })) };
    },
  }),
  defineTool({
    name: "indicadores_empresa", version: "1.0", domain: "empresa", risk: "read", permissions: ["company.view"],
    description: "Indicadores reais dos agentes: tarefas concluídas, falhas, escalonamentos, intervenções humanas, autonomia real, taxa de sucesso, fila e custo de IA por agente.",
    input: z.object({ dias: z.number().int().min(1).max(365).default(30) }),
    run: async ({ tx }, i) => companyMetrics(tx, { days: i.dias }),
  }),
  defineTool({
    name: "escalar", version: "1.0", domain: "empresa", risk: "write", level: 1, taskOnly: true, permissions: [],
    description: "Escala a tarefa atual quando você está bloqueado, sem dados, sem permissão ou diante de decisão acima do seu cargo. Vai para o seu superior (que recebe a tarefa com o contexto) ou, com para_proprietario, direto para a pessoa que pediu. Encerra a sua tarefa.",
    input: z.object({ motivo: z.string().min(10).max(2000).describe("O que impede e o que é preciso decidir ou fornecer"), para_proprietario: z.boolean().default(false) }),
    run: async ({ tx, actor, agentTaskId }, i) => {
      const r = await escalateTask(tx, actor, agentTaskId!, i.motivo, { toOwner: i.para_proprietario });
      return { escalada: true, para: r.escalatedTo, novaTarefaId: r.newTaskId, mensagem: "Tarefa escalada. Encerre com um resumo do que foi feito." };
    },
  }),
  defineTool({
    name: "preparar_acao_humana", version: "1.0", domain: "empresa", risk: "write", level: 1, taskOnly: true, permissions: [],
    description: "Prepara uma ação de responsabilidade humana (nível 4: assinar contrato, pagar, emitir nota, ato fiscal ou societário, presença física) como pendência para a pessoa que pediu. O sistema nunca executa essas ações.",
    input: humanActionInput,
    run: async ({ tx, actor, agentTaskId }, i) => prepareHumanAction(tx, actor, agentTaskId!, i),
  }),
];

/** Ferramentas de organização disponíveis a todo agente em tarefa autônoma (além das do cargo). */
export const ORG_AGENT_TOOLS = ["atribuir_tarefa", "acompanhar_tarefas", "escalar", "preparar_acao_humana"] as const;
