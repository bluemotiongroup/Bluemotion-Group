import { sql } from "drizzle-orm";
import type { Tx } from "../db/client";

/**
 * Indicadores reais da operação dos agentes, calculados só a partir dos registros do banco
 * (agent_tasks, ai_usage). Nada é estimado: sem tarefas concluídas, a autonomia é null ("sem dados").
 *
 * - Autonomia real = tarefas concluídas sem nenhuma intervenção humana ÷ tarefas concluídas.
 * - Intervenção humana = aprovação pedida, escalonamento para pessoa, ação de nível 4 preparada.
 * - Taxa de sucesso = concluídas ÷ (concluídas + falhas + escaladas).
 */
export type AgentMetric = {
  agentKey: string; done: number; failed: number; escalated: number; cancelled: number; open: number;
  interventions: number; successRate: number | null; avgMinutes: number | null; costUsd: number; costAutonomousUsd: number;
};

export async function companyMetrics(tx: Tx, opts: { days?: number } = {}) {
  const days = opts.days ?? 30;
  const since = new Date(Date.now() - days * 86400_000);
  const rows = (await tx.execute<{
    key: string; done: number; failed: number; escalated: number; cancelled: number; open: number;
    autonomous_done: number; interventions: number; avg_seconds: string | null;
  }>(sql`
    select a.key,
      count(*) filter (where t.status = 'done' and t.finished_at >= ${since})::int as done,
      count(*) filter (where t.status = 'failed' and t.finished_at >= ${since})::int as failed,
      count(*) filter (where t.status = 'escalated' and t.finished_at >= ${since})::int as escalated,
      count(*) filter (where t.status = 'cancelled' and t.finished_at >= ${since})::int as cancelled,
      count(*) filter (where t.status in ('queued','running','waiting_approval','waiting_subtasks'))::int as open,
      count(*) filter (where t.status = 'done' and t.finished_at >= ${since} and t.human_interventions = 0)::int as autonomous_done,
      coalesce(sum(t.human_interventions) filter (where t.created_at >= ${since}), 0)::int as interventions,
      avg(extract(epoch from (t.finished_at - t.started_at))) filter (where t.status = 'done' and t.finished_at >= ${since}) as avg_seconds
    from agents a left join agent_tasks t on t.agent_id = a.id
    group by a.key`)).rows;
  const cost = (await tx.execute<{ agent_key: string; total: string | null; autonomous: string | null }>(sql`
    select agent_key, sum(cost_usd_micros)::bigint as total, sum(cost_usd_micros) filter (where agent_task_id is not null)::bigint as autonomous
    from ai_usage where created_at >= ${since} and agent_key is not null group by agent_key`)).rows;
  const costBy = new Map(cost.map((c) => [c.agent_key, c]));

  const perAgent: AgentMetric[] = rows.map((r) => {
    const decided = r.done + r.failed + r.escalated;
    const c = costBy.get(r.key);
    return {
      agentKey: r.key, done: r.done, failed: r.failed, escalated: r.escalated, cancelled: r.cancelled, open: r.open, interventions: r.interventions,
      successRate: decided > 0 ? r.done / decided : null,
      avgMinutes: r.avg_seconds === null ? null : Number(r.avg_seconds) / 60,
      costUsd: Number(c?.total ?? 0) / 1e6, costAutonomousUsd: Number(c?.autonomous ?? 0) / 1e6,
    };
  });
  const sum = (f: (r: (typeof rows)[number]) => number) => rows.reduce((s, r) => s + f(r), 0);
  const done = sum((r) => r.done), failed = sum((r) => r.failed), escalated = sum((r) => r.escalated);
  const autonomousDone = sum((r) => r.autonomous_done);
  const [queue] = (await tx.execute<{ queued: number; running: number; waiting_approval: number; waiting_subtasks: number }>(sql`
    select count(*) filter (where status = 'queued')::int as queued, count(*) filter (where status = 'running')::int as running,
      count(*) filter (where status = 'waiting_approval')::int as waiting_approval, count(*) filter (where status = 'waiting_subtasks')::int as waiting_subtasks
    from agent_tasks`)).rows;
  return {
    fonte: `Registros de tarefas de agentes e de uso de IA no banco do BluemotionOS, últimos ${days} dias`,
    periodDays: days,
    totals: {
      done, failed, escalated, cancelled: sum((r) => r.cancelled), interventions: sum((r) => r.interventions),
      autonomousDone,
      /** null quando não há tarefas concluídas no período — nunca um número inventado. */
      autonomyRate: done > 0 ? autonomousDone / done : null,
      successRate: done + failed + escalated > 0 ? done / (done + failed + escalated) : null,
      costUsd: perAgent.reduce((s, a) => s + a.costUsd, 0),
      costAutonomousUsd: perAgent.reduce((s, a) => s + a.costAutonomousUsd, 0),
    },
    queue,
    perAgent,
  };
}
