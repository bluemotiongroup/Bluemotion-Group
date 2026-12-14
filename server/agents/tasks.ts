import { z } from "zod";
import { and, asc, desc, eq, inArray, isNull, ne, notInArray, sql } from "drizzle-orm";
import type { Tx } from "../db/client";
import { agentMessages, agentTasks, agents, approvals, departments, tasks, toolAutonomy, users } from "../db/schema";
import { assertCan, can, type Actor } from "../auth/rbac";
import { audit } from "../audit";
import { notify } from "../modules/notifications";
import { createTask } from "../modules/projects";
import { ConflictError, ForbiddenError, NotFoundError, ValidationError } from "../errors";
import { AGENTS, agentForDepartment, getAgent } from "../ai/agents/definitions";
import { ORG_DEPARTMENTS } from "./org";

/** Limites contra laços de delegação entre agentes. */
export const MAX_DEPTH = 3;
export const MAX_SUBTASKS = 5;
export const TERMINAL: (typeof agentTasks.$inferSelect.status)[] = ["done", "failed", "escalated", "cancelled"];

export type AgentTask = typeof agentTasks.$inferSelect;
export type AgentRow = typeof agents.$inferSelect;

// ---------------------------------------------------------------------------
// Estrutura: departamentos e agentes sincronizados a partir do código
// ---------------------------------------------------------------------------

/**
 * Grava/atualiza departamentos e agentes conforme o código. Campos definidos pelo código (cargo, departamento,
 * capacidade, dependências) são atualizados; os ajustáveis (teto de autonomia, ativo) e o estado real nunca são sobrescritos.
 */
export async function syncOrganization(tx: Tx) {
  for (const [i, d] of ORG_DEPARTMENTS.entries()) {
    await tx.insert(departments).values({ slug: d.slug, name: d.name, mission: d.mission, area: d.area, position: i + 1 })
      .onConflictDoUpdate({ target: departments.slug, set: { mission: d.mission, area: d.area, position: i + 1 } });
  }
  const depts = await tx.select({ id: departments.id, slug: departments.slug }).from(departments);
  const deptId = new Map(depts.map((d) => [d.slug, d.id]));
  for (const a of AGENTS) {
    const departmentId = deptId.get(a.departmentSlug);
    if (!departmentId) throw new Error(`Departamento ${a.departmentSlug} do agente ${a.key} não existe`);
    const code = { name: a.name, title: a.title, kind: a.kind, departmentId, reportsToKey: a.reportsTo, capability: a.capability, dependsOn: a.dependsOn, responsibilities: a.responsibilities, updatedAt: new Date() };
    await tx.insert(agents).values({ key: a.key, ...code, autonomyCeiling: a.autonomyCeiling })
      .onConflictDoUpdate({ target: agents.key, set: code });
  }
}

export async function getAgentRow(tx: Tx, key: string) {
  const [a] = await tx.select().from(agents).where(eq(agents.key, key));
  if (!a) throw new NotFoundError(`Agente "${key}" não encontrado`);
  return a;
}

// ---------------------------------------------------------------------------
// Atribuição e delegação
// ---------------------------------------------------------------------------

export const assignInput = z.object({
  agentKey: z.string().min(2).max(40).optional(),
  departmentSlug: z.string().min(2).max(40).optional(),
  title: z.string().trim().min(3).max(200),
  instructions: z.string().trim().min(10).max(8000),
  priority: z.enum(["low", "medium", "high", "urgent"]).default("medium"),
  dueDate: z.string().regex(/^\d{4}-\d{2}-\d{2}$/).nullish(),
  relatedEntityType: z.string().max(40).nullish(),
  relatedEntityId: z.string().max(80).nullish(),
}).refine((v) => v.agentKey || v.departmentSlug, { message: "Informe o agente ou o departamento" });

/**
 * Cria uma tarefa para um agente. Fora de uma tarefa (pessoa ou Jarvis na conversa) cria uma tarefa raiz;
 * dentro de uma tarefa (parentTaskId) é delegação: herda o mandante e respeita profundidade e número de subtarefas.
 */
export async function assignTask(tx: Tx, actor: Actor, raw: z.input<typeof assignInput>, opts: { parentTaskId?: string | null; conversationId?: string | null } = {}) {
  assertCan(actor, "company.assign");
  const input = assignInput.parse(raw);
  const key = input.agentKey ?? agentForDepartment(input.departmentSlug!)?.key;
  if (!key) throw new ValidationError(`Nenhum agente responde pelo departamento "${input.departmentSlug}"`);
  const def = getAgent(key);
  const target = await getAgentRow(tx, key);
  if (!def || target.capability === "planned") throw new ValidationError(`${target.title} é uma vaga planejada e ainda não recebe tarefas (depende de: ${target.dependsOn ?? "ferramentas próprias"}).`);
  if (!target.enabled || target.state === "paused") throw new ValidationError(`${target.name} está pausado${target.stateReason ? `: ${target.stateReason}` : ""}.`);

  let parent: AgentTask | null = null;
  if (opts.parentTaskId) {
    [parent] = await tx.select().from(agentTasks).where(eq(agentTasks.id, opts.parentTaskId));
    if (!parent) throw new NotFoundError("Tarefa de origem não encontrada");
    if (parent.depth + 1 > MAX_DEPTH) throw new ValidationError(`Limite de ${MAX_DEPTH} níveis de delegação atingido. Resolva com as próprias ferramentas ou escale.`);
    const [{ n }] = await tx.select({ n: sql<number>`count(*)::int` }).from(agentTasks).where(and(eq(agentTasks.parentTaskId, parent.id), isNull(agentTasks.escalatedTo)));
    if (n >= MAX_SUBTASKS) throw new ValidationError(`Limite de ${MAX_SUBTASKS} subtarefas por tarefa atingido.`);
    if (parent.agentId === target.id) throw new ValidationError("Um agente não delega tarefas para si mesmo.");
  }
  const origin = parent ? "agent" : actor.type === "jarvis" ? "jarvis" : actor.type === "automation" ? "automation" : "owner";
  const [row] = await tx.insert(agentTasks).values({
    title: input.title, instructions: input.instructions, agentId: target.id, priority: input.priority, dueDate: input.dueDate ?? null,
    parentTaskId: parent?.id ?? null, rootTaskId: parent ? (parent.rootTaskId ?? parent.id) : null, depth: parent ? parent.depth + 1 : 0,
    origin, requestedByUserId: parent?.requestedByUserId ?? actor.userId!, requestedByAgentKey: actor.type === "jarvis" ? actor.agentKey ?? "jarvis" : null,
    relatedEntityType: input.relatedEntityType ?? null, relatedEntityId: input.relatedEntityId ?? null, conversationId: opts.conversationId ?? null,
  }).returning();
  await tx.insert(agentMessages).values({
    taskId: row.id, kind: "delegation", fromAgentKey: actor.type === "jarvis" ? actor.agentKey ?? "jarvis" : null, fromUserId: actor.type === "user" ? actor.userId : null,
    toAgentKey: target.key, body: input.instructions,
  });
  await audit(tx, actor, "agent_task.create", { entityType: "agent_task", entityId: row.id, after: row, metadata: { agent: target.key, parent: parent?.id ?? null } });
  return { task: row, agent: target };
}

// ---------------------------------------------------------------------------
// Escalonamento e ações de responsabilidade humana
// ---------------------------------------------------------------------------

async function loadTaskWithAgent(tx: Tx, id: string) {
  const [r] = await tx.select({ t: agentTasks, a: agents }).from(agentTasks).innerJoin(agents, eq(agents.id, agentTasks.agentId)).where(eq(agentTasks.id, id));
  if (!r) throw new NotFoundError("Tarefa de agente não encontrada");
  return r;
}

/**
 * Escala a tarefa: para o superior do agente (que recebe uma tarefa nova com o contexto) ou, se não houver
 * superior disponível, para o mandante (pessoa). A tarefa original fica como "escalada".
 */
export async function escalateTask(tx: Tx, actor: Actor, taskId: string, reason: string, opts: { toOwner?: boolean } = {}) {
  const { t, a } = await loadTaskWithAgent(tx, taskId);
  if (TERMINAL.includes(t.status)) throw new ConflictError("A tarefa já foi encerrada");
  let to = opts.toOwner ? null : a.reportsToKey;
  let superior: AgentRow | null = null;
  if (to) {
    [superior] = await tx.select().from(agents).where(eq(agents.key, to));
    if (!superior || !superior.enabled || superior.state === "paused" || superior.capability === "planned") to = null;
  }
  const escalatedTo = to ?? "owner";
  await tx.update(agentTasks).set({
    status: "escalated", escalatedTo, finishedAt: new Date(), lockedAt: null, lockedBy: null, updatedAt: new Date(),
    humanInterventions: escalatedTo === "owner" ? sql`${agentTasks.humanInterventions} + 1` : agentTasks.humanInterventions,
    result: t.result ?? `Escalada: ${reason}`,
  }).where(eq(agentTasks.id, taskId));
  await tx.insert(agentMessages).values({ taskId, kind: "escalation", fromAgentKey: a.key, toAgentKey: escalatedTo, body: reason });
  let newTaskId: string | null = null;
  if (superior && to) {
    const [n] = await tx.insert(agentTasks).values({
      title: `Escalonamento: ${t.title}`.slice(0, 200),
      instructions: `${a.name} escalou esta tarefa para você.\nMotivo: ${reason}\n\nTarefa original (#${t.number}):\n${t.instructions}${t.result ? `\n\nO que já foi feito:\n${t.result}` : ""}`,
      agentId: superior.id, parentTaskId: t.parentTaskId, rootTaskId: t.rootTaskId ?? t.id, depth: t.depth, origin: "agent",
      requestedByUserId: t.requestedByUserId, requestedByAgentKey: a.key, priority: t.priority, dueDate: t.dueDate,
      relatedEntityType: t.relatedEntityType, relatedEntityId: t.relatedEntityId,
    }).returning({ id: agentTasks.id });
    newTaskId = n.id;
    await tx.insert(agentMessages).values({ taskId: n.id, kind: "escalation", fromAgentKey: a.key, toAgentKey: superior.key, body: reason, metadata: { escalatedFrom: taskId } });
  } else {
    await notify(tx, {
      userId: t.requestedByUserId, kind: "agent_escalation", title: `${a.name} precisa de você: ${t.title}`.slice(0, 160), body: reason,
      link: `/empresa/tarefas/${taskId}`, entityType: "agent_task", entityId: taskId, dedupeKey: `agent-escalation:${taskId}`,
    });
  }
  await audit(tx, actor, "agent_task.escalate", { entityType: "agent_task", entityId: taskId, metadata: { to: escalatedTo, reason, newTaskId } });
  return { escalatedTo, newTaskId };
}

export const humanActionInput = z.object({
  titulo: z.string().trim().min(3).max(200),
  descricao: z.string().trim().min(10).max(4000),
  prazo: z.string().regex(/^\d{4}-\d{2}-\d{2}$/).nullish(),
});

/** Nível 4: o agente prepara a ação e ela vira uma pendência (tarefa) do mandante. O sistema nunca a executa. */
export async function prepareHumanAction(tx: Tx, actor: Actor, taskId: string, raw: z.input<typeof humanActionInput>) {
  const input = humanActionInput.parse(raw);
  const { t, a } = await loadTaskWithAgent(tx, taskId);
  const human = await createTask(tx, { ...actor, userId: t.requestedByUserId }, {
    title: input.titulo, description: `${input.descricao}\n\nPreparado por ${a.name} na tarefa de agente #${t.number}. Ação de responsabilidade humana (nível 4): o sistema não a executa.`,
    assigneeId: t.requestedByUserId, priority: "high", dueDate: input.prazo ?? null,
  }, "jarvis");
  await tx.update(agentTasks).set({ humanInterventions: sql`${agentTasks.humanInterventions} + 1`, updatedAt: new Date() }).where(eq(agentTasks.id, taskId));
  await tx.insert(agentMessages).values({ taskId, kind: "escalation", fromAgentKey: a.key, toAgentKey: "owner", body: `Ação de responsabilidade humana preparada: ${input.titulo}`, metadata: { humanTaskId: human.id } });
  await notify(tx, {
    userId: t.requestedByUserId, kind: "agent_human_action", title: `Pendência sua: ${input.titulo}`.slice(0, 160), body: `Preparada por ${a.name}.`,
    link: "/tarefas", entityType: "task", entityId: human.id, dedupeKey: `agent-human-action:${human.id}`,
  });
  return { tarefaHumanaId: human.id, link: "/tarefas" };
}

// ---------------------------------------------------------------------------
// Encerramento, retomada da tarefa-mãe, cancelamento
// ---------------------------------------------------------------------------

/** Quando todas as subtarefas terminam, a tarefa-mãe volta para a fila para consolidar os resultados. */
export async function resumeParentIfReady(tx: Tx, parentId: string | null) {
  if (!parentId) return false;
  const [parent] = await tx.select().from(agentTasks).where(eq(agentTasks.id, parentId));
  if (!parent || parent.status !== "waiting_subtasks") return false;
  const [{ open }] = await tx.select({ open: sql<number>`count(*)::int` }).from(agentTasks)
    .where(and(eq(agentTasks.parentTaskId, parentId), notInArray(agentTasks.status, TERMINAL)));
  if (open > 0) return false;
  const r = await tx.update(agentTasks).set({ status: "queued", runAfter: new Date(), updatedAt: new Date() })
    .where(and(eq(agentTasks.id, parentId), eq(agentTasks.status, "waiting_subtasks"))).returning({ id: agentTasks.id });
  if (r.length) await tx.insert(agentMessages).values({ taskId: parentId, kind: "info", body: "Subtarefas encerradas; tarefa retomada para consolidar os resultados." });
  return r.length > 0;
}

/** Avisa o mandante quando uma tarefa raiz termina. */
export async function notifyRootFinished(tx: Tx, task: AgentTask, agentName: string) {
  if (task.parentTaskId) return;
  const label = { done: "concluída", failed: "falhou", escalated: "escalada", cancelled: "cancelada" }[task.status as "done"] ?? task.status;
  await notify(tx, {
    userId: task.requestedByUserId, kind: `agent_task_${task.status}`, title: `Tarefa #${task.number} ${label}: ${task.title}`.slice(0, 160),
    body: `${agentName}${task.status === "done" ? " concluiu o trabalho." : task.error ? `: ${task.error}` : "."}`,
    link: `/empresa/tarefas/${task.id}`, entityType: "agent_task", entityId: task.id, dedupeKey: `agent-task-end:${task.id}:${task.status}`,
  });
}

/**
 * Executado pela central de aprovações quando uma ação preparada numa tarefa autônoma é decidida.
 * Sem outras aprovações pendentes, a tarefa termina (aprovada → concluída; rejeitada → cancelada).
 */
export async function onTaskApprovalDecided(tx: Tx, taskId: string, approvalId: string, approved: boolean, deciderName: string, note: string | null) {
  const [t] = await tx.select().from(agentTasks).where(eq(agentTasks.id, taskId));
  if (!t) return;
  await tx.insert(agentMessages).values({ taskId, kind: "approval", toAgentKey: null, body: `${approved ? "Aprovada" : "Rejeitada"} por ${deciderName}${note ? `: ${note}` : ""}.`, metadata: { approvalId } });
  if (t.status !== "waiting_approval") return;
  const [{ pending }] = await tx.select({ pending: sql<number>`count(*)::int` }).from(approvals)
    .where(and(eq(approvals.status, "pending"), sql`${approvals.payload}->>'agentTaskId' = ${taskId}`, ne(approvals.id, approvalId)));
  if (pending > 0) return;
  const [rejected] = await tx.select({ id: approvals.id }).from(approvals)
    .where(and(eq(approvals.status, "rejected"), sql`${approvals.payload}->>'agentTaskId' = ${taskId}`)).limit(1);
  const anyRejected = !approved || !!rejected;
  const [done] = await tx.update(agentTasks).set({
    status: anyRejected ? "cancelled" : "done", finishedAt: new Date(), updatedAt: new Date(),
    result: `${t.result ?? ""}\n\n${anyRejected ? "Ação rejeitada na central de aprovações; nada foi executado." : "Ação aprovada e executada pela central de aprovações."}`.trim(),
  }).where(eq(agentTasks.id, taskId)).returning();
  const [a] = await tx.select().from(agents).where(eq(agents.id, t.agentId));
  if (a?.currentTaskId === taskId || a?.state === "waiting_approval") {
    await tx.update(agents).set({ state: "idle", stateReason: null, currentTaskId: null, updatedAt: new Date() }).where(and(eq(agents.id, t.agentId), eq(agents.state, "waiting_approval")));
  }
  await resumeParentIfReady(tx, t.parentTaskId);
  if (done && a) await notifyRootFinished(tx, done, a.name);
}

function canManageTask(actor: Actor, t: AgentTask) {
  return can(actor, "company.manage") || t.requestedByUserId === actor.userId;
}

export async function cancelAgentTask(tx: Tx, actor: Actor, id: string) {
  assertCan(actor, "company.view");
  const { t, a } = await loadTaskWithAgent(tx, id);
  if (!canManageTask(actor, t)) throw new ForbiddenError("Só quem pediu a tarefa ou um gestor da empresa pode cancelá-la");
  if (TERMINAL.includes(t.status)) throw new ConflictError("A tarefa já foi encerrada");
  if (t.status === "running") throw new ConflictError("A tarefa está em execução agora; tente de novo em instantes");
  const ids = [id];
  // Subtarefas ainda abertas são canceladas junto (até 3 níveis).
  for (let level = 0, frontier = [id]; level < MAX_DEPTH && frontier.length; level++) {
    const kids = await tx.select({ id: agentTasks.id }).from(agentTasks).where(and(inArray(agentTasks.parentTaskId, frontier), notInArray(agentTasks.status, [...TERMINAL, "running"])));
    frontier = kids.map((k) => k.id); ids.push(...frontier);
  }
  await tx.update(agentTasks).set({ status: "cancelled", finishedAt: new Date(), updatedAt: new Date() }).where(inArray(agentTasks.id, ids));
  await tx.insert(agentMessages).values({ taskId: id, kind: "info", fromUserId: actor.userId, body: `Cancelada por ${actor.name}.` });
  if (a.currentTaskId === id) await tx.update(agents).set({ state: "idle", currentTaskId: null, stateReason: null }).where(eq(agents.id, a.id));
  await audit(tx, actor, "agent_task.cancel", { entityType: "agent_task", entityId: id, metadata: { cancelled: ids.length } });
  await resumeParentIfReady(tx, t.parentTaskId);
  return { canceladas: ids.length };
}

export async function requeueAgentTask(tx: Tx, actor: Actor, id: string) {
  assertCan(actor, "company.manage");
  const { t, a } = await loadTaskWithAgent(tx, id);
  if (!["failed", "escalated", "cancelled"].includes(t.status)) throw new ConflictError("Só tarefas que falharam, foram escaladas ou canceladas podem voltar para a fila");
  if (a.capability === "planned") throw new ValidationError("O agente é uma vaga planejada");
  await tx.update(agentTasks).set({ status: "queued", attempts: 0, error: null, runAfter: new Date(), finishedAt: null, escalatedTo: null, updatedAt: new Date() }).where(eq(agentTasks.id, id));
  await tx.insert(agentMessages).values({ taskId: id, kind: "info", fromUserId: actor.userId, body: `Devolvida à fila por ${actor.name}.` });
  await audit(tx, actor, "agent_task.requeue", { entityType: "agent_task", entityId: id });
}

// ---------------------------------------------------------------------------
// Configuração dos agentes (teto de autonomia, pausa)
// ---------------------------------------------------------------------------

export async function setAgentConfig(tx: Tx, actor: Actor, key: string, patch: { autonomyCeiling?: number; enabled?: boolean }) {
  assertCan(actor, "company.manage");
  const before = await getAgentRow(tx, key);
  const set: Partial<typeof agents.$inferInsert> = { updatedAt: new Date() };
  if (patch.autonomyCeiling !== undefined) {
    if (![1, 2, 3].includes(patch.autonomyCeiling)) throw new ValidationError("O teto de autonomia vai de 1 a 3 (nível 4 nunca é executado pelo sistema)");
    set.autonomyCeiling = patch.autonomyCeiling;
  }
  if (patch.enabled !== undefined) {
    set.enabled = patch.enabled;
    if (patch.enabled && before.state === "paused") Object.assign(set, { state: "idle", stateReason: null, consecutiveFailures: 0 });
    if (!patch.enabled) Object.assign(set, { state: "paused", stateReason: `Pausado por ${actor.name}` });
  }
  const [after] = await tx.update(agents).set(set).where(eq(agents.key, key)).returning();
  await audit(tx, actor, "agent.update", { entityType: "agent", entityId: key, before: { autonomyCeiling: before.autonomyCeiling, enabled: before.enabled }, after: { autonomyCeiling: after.autonomyCeiling, enabled: after.enabled } });
  return after;
}

// ---------------------------------------------------------------------------
// Consultas
// ---------------------------------------------------------------------------

export async function listAgentTasks(tx: Tx, actor: Actor, opts: { status?: AgentTask["status"][]; agentKey?: string; rootOnly?: boolean; mine?: boolean; limit?: number } = {}) {
  assertCan(actor, "company.view");
  const conds = [
    opts.status?.length ? inArray(agentTasks.status, opts.status) : undefined,
    opts.agentKey ? eq(agents.key, opts.agentKey) : undefined,
    opts.rootOnly ? isNull(agentTasks.parentTaskId) : undefined,
    opts.mine ? eq(agentTasks.requestedByUserId, actor.userId!) : undefined,
  ];
  return tx.select({
    id: agentTasks.id, number: agentTasks.number, title: agentTasks.title, status: agentTasks.status, priority: agentTasks.priority,
    origin: agentTasks.origin, depth: agentTasks.depth, parentTaskId: agentTasks.parentTaskId, createdAt: agentTasks.createdAt, finishedAt: agentTasks.finishedAt,
    attempts: agentTasks.attempts, error: agentTasks.error, humanInterventions: agentTasks.humanInterventions, escalatedTo: agentTasks.escalatedTo,
    agentKey: agents.key, agentName: agents.name, requesterName: users.name, dueDate: agentTasks.dueDate,
  }).from(agentTasks).innerJoin(agents, eq(agents.id, agentTasks.agentId)).innerJoin(users, eq(users.id, agentTasks.requestedByUserId))
    .where(and(...conds)).orderBy(desc(agentTasks.createdAt)).limit(opts.limit ?? 50);
}

export async function getAgentTaskDetail(tx: Tx, actor: Actor, id: string) {
  assertCan(actor, "company.view");
  const [r] = await tx.select({ t: agentTasks, agentKey: agents.key, agentName: agents.name, agentTitle: agents.title, requesterName: users.name })
    .from(agentTasks).innerJoin(agents, eq(agents.id, agentTasks.agentId)).innerJoin(users, eq(users.id, agentTasks.requestedByUserId)).where(eq(agentTasks.id, id));
  if (!r) throw new NotFoundError("Tarefa de agente não encontrada");
  const [messages, children, cost] = await Promise.all([
    tx.select({ m: agentMessages, userName: users.name }).from(agentMessages).leftJoin(users, eq(users.id, agentMessages.fromUserId)).where(eq(agentMessages.taskId, id)).orderBy(asc(agentMessages.createdAt)),
    tx.select({ id: agentTasks.id, number: agentTasks.number, title: agentTasks.title, status: agentTasks.status, agentName: agents.name, agentKey: agents.key })
      .from(agentTasks).innerJoin(agents, eq(agents.id, agentTasks.agentId)).where(eq(agentTasks.parentTaskId, id)).orderBy(asc(agentTasks.createdAt)),
    tx.execute<{ micros: string | null; calls: number; input: string | null; output: string | null }>(sql`select sum(cost_usd_micros)::bigint as micros, count(*)::int as calls, sum(input_tokens + cache_read_tokens + cache_write_tokens)::bigint as input, sum(output_tokens)::bigint as output from ai_usage where agent_task_id = ${id}`),
  ]);
  const tools = await tx.execute<{ tool_name: string; status: string; error: string | null; created_at: Date; duration_ms: number | null }>(
    sql`select tool_name, status, error, created_at, duration_ms from ai_tool_executions where agent_task_id = ${id} order by created_at`);
  const c = cost.rows[0];
  return {
    ...r, canManage: canManageTask(actor, r.t), canRequeue: can(actor, "company.manage"),
    messages: messages.map((x) => ({ ...x.m, userName: x.userName })), children, tools: tools.rows,
    cost: { usd: c?.micros ? Number(c.micros) / 1e6 : 0, calls: c?.calls ?? 0, inputTokens: Number(c?.input ?? 0), outputTokens: Number(c?.output ?? 0) },
  };
}

/** O que depende do proprietário (ou da pessoa logada): aprovações, escalonamentos e ações de nível 4 abertas. */
export async function pendingForUser(tx: Tx, actor: Actor) {
  const escalated = await tx.select({ id: agentTasks.id, number: agentTasks.number, title: agentTasks.title, agentName: agents.name, at: agentTasks.finishedAt })
    .from(agentTasks).innerJoin(agents, eq(agents.id, agentTasks.agentId))
    .where(and(eq(agentTasks.status, "escalated"), eq(agentTasks.escalatedTo, "owner"), eq(agentTasks.requestedByUserId, actor.userId!)))
    .orderBy(desc(agentTasks.finishedAt)).limit(20);
  const human = await tx.select({ id: tasks.id, title: tasks.title, dueDate: tasks.dueDate, createdAt: tasks.createdAt }).from(tasks)
    .where(and(isNull(tasks.deletedAt), eq(tasks.assigneeId, actor.userId!), notInArray(tasks.status, ["done", "cancelled"]),
      sql`${tasks.id} in (select (m.metadata->>'humanTaskId')::uuid from agent_messages m where m.metadata ? 'humanTaskId')`))
    .orderBy(asc(tasks.dueDate)).limit(20);
  const canDecide = can(actor, "approvals.decide") || can(actor, "jarvis.authorize_agents");
  const approvalsPending = canDecide
    ? await tx.select({ id: approvals.id, title: approvals.title, agent: approvals.preparedByAgent, at: approvals.createdAt }).from(approvals)
      .where(and(eq(approvals.status, "pending"), sql`${approvals.payload}->>'agentTaskId' is not null`)).orderBy(desc(approvals.createdAt)).limit(20)
    : [];
  return { escalated, human, approvals: approvalsPending };
}

/** Altera o nível de uma ferramenta na matriz de autonomia (null volta ao padrão pelo risco). */
export async function setToolAutonomy(tx: Tx, actor: Actor, toolName: string, level: 1 | 2 | 3 | 4 | null, note?: string | null) {
  assertCan(actor, "company.manage");
  const { getTool } = await import("../ai/tools/registry");
  const { ensureToolsRegistered } = await import("../ai/tools");
  ensureToolsRegistered();
  const tool = getTool(toolName);
  if (!tool) throw new NotFoundError(`Ferramenta "${toolName}" não existe`);
  if (tool.risk === "sensitive" && level !== null && level < 3) throw new ValidationError("Ações sensíveis (efeito externo) não podem ficar abaixo do nível 3");
  const [before] = await tx.select().from(toolAutonomy).where(eq(toolAutonomy.toolName, toolName));
  if (level === null) await tx.delete(toolAutonomy).where(eq(toolAutonomy.toolName, toolName));
  else await tx.insert(toolAutonomy).values({ toolName, level, note: note ?? null, updatedBy: actor.userId })
    .onConflictDoUpdate({ target: toolAutonomy.toolName, set: { level, note: note ?? null, updatedBy: actor.userId, updatedAt: new Date() } });
  await audit(tx, actor, "autonomy.tool_level", { entityType: "tool", entityId: toolName, before: before ? { level: before.level } : null, after: level === null ? null : { level } });
}
