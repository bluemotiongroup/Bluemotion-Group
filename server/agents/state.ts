import { and, asc, desc, eq, gte, isNotNull, sql } from "drizzle-orm";
import type { Tx } from "../db/client";
import { agentMessages, agentTasks, agents, departments } from "../db/schema";
import { assertCan, type Actor } from "../auth/rbac";
import { AGENTS } from "../ai/agents/definitions";
import { aiStatus } from "../ai/router";
import { getSetting, isAiPaused } from "../modules/settings";
import { companyMetrics } from "./metrics";
import { AGENTS_PAUSED_KEY, LAST_DISPATCH_KEY } from "./runtime";

/** Janela em que uma mensagem entre agentes aparece como ligação no escritório 3D. */
export const LINK_WINDOW_MINUTES = 15;

/**
 * Estado real da empresa para a tela Empresa e o escritório 3D. Tudo vem do banco:
 * o estado de cada agente, a tarefa atual, as mensagens recentes e os indicadores.
 */
export async function getCompanyState(tx: Tx, actor: Actor) {
  assertCan(actor, "company.view");
  const [depts, rows, metrics, aiPaused, agentsPaused, lastDispatch] = await Promise.all([
    tx.select().from(departments).orderBy(asc(departments.position)),
    tx.select({ a: agents, taskNumber: agentTasks.number, taskTitle: agentTasks.title, deptSlug: departments.slug })
      .from(agents).innerJoin(departments, eq(departments.id, agents.departmentId)).leftJoin(agentTasks, eq(agentTasks.id, agents.currentTaskId)),
    companyMetrics(tx, { days: 30 }),
    isAiPaused(tx),
    getSetting<boolean>(tx, AGENTS_PAUSED_KEY, false),
    getSetting<{ at: string; ran: number; skipped: string | null } | null>(tx, LAST_DISPATCH_KEY, null),
  ]);
  const since = new Date(Date.now() - LINK_WINDOW_MINUTES * 60_000);
  const links = await tx.select({ from: agentMessages.fromAgentKey, to: agentMessages.toAgentKey, kind: agentMessages.kind, at: agentMessages.createdAt, taskNumber: agentTasks.number })
    .from(agentMessages).innerJoin(agentTasks, eq(agentTasks.id, agentMessages.taskId))
    .where(and(gte(agentMessages.createdAt, since), isNotNull(agentMessages.fromAgentKey), isNotNull(agentMessages.toAgentKey), sql`${agentMessages.kind} in ('delegation','escalation','report')`))
    .orderBy(desc(agentMessages.createdAt)).limit(40);
  const byKey = new Map(metrics.perAgent.map((m) => [m.agentKey, m]));
  const order = new Map(AGENTS.map((a, i) => [a.key, i]));
  const ai = aiStatus();
  return {
    at: new Date().toISOString(),
    ai: { available: ai.available, reason: ai.reason, paused: aiPaused },
    agentsPaused,
    lastDispatch,
    departments: depts.map((d) => ({ slug: d.slug, name: d.name, area: d.area ?? "suporte", mission: d.mission, position: d.position })),
    agents: rows.sort((x, y) => (order.get(x.a.key) ?? 99) - (order.get(y.a.key) ?? 99)).map(({ a, taskNumber, taskTitle, deptSlug }) => {
      const def = AGENTS.find((d) => d.key === a.key);
      const m = byKey.get(a.key);
      return {
        key: a.key, name: a.name, title: a.title, kind: a.kind, department: deptSlug, reportsTo: a.reportsToKey,
        capability: a.capability, dependsOn: a.dependsOn, responsibilities: a.responsibilities, tools: def?.tools ?? [],
        state: a.enabled ? a.state : "paused", stateReason: a.stateReason, enabled: a.enabled, autonomyCeiling: a.autonomyCeiling,
        currentTask: a.currentTaskId && taskNumber ? { id: a.currentTaskId, number: taskNumber, title: taskTitle } : null,
        lastActiveAt: a.lastActiveAt?.toISOString() ?? null, consecutiveFailures: a.consecutiveFailures,
        metrics: m ? { done: m.done, failed: m.failed, escalated: m.escalated, open: m.open, interventions: m.interventions, successRate: m.successRate, costUsd: m.costUsd } : null,
      };
    }),
    links: links.map((l) => ({ ...l, at: l.at.toISOString() })),
    queue: metrics.queue,
    totals: metrics.totals,
  };
}

export type CompanyState = Awaited<ReturnType<typeof getCompanyState>>;
