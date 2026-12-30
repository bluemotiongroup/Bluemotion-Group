import { and, eq, inArray, isNull, lt, lte, sql } from "drizzle-orm";
import { getDb, type Tx } from "../db/client";
import { automationRuns, automations, companies, opportunities, pipelineStages, projects, proposals, tasks, users, approvals } from "../db/schema";
import { assertCan, usersWithEffectivePermission, type Actor } from "../auth/rbac";
import type { Permission } from "../auth/permissions";
import { notify } from "../modules/notifications";
import { staleOpportunities } from "../modules/crm";
import { areAutomationsPaused } from "../modules/settings";
import { addDaysISO, formatBRL, todayISO } from "@/lib/format";
import { audit } from "../audit";
import { logger } from "../logger";
import { NotFoundError } from "../errors";
import { ROUTINE_HANDLERS } from "../agents/routines";
import { BUSINESS_DAY_ONLY } from "./definitions";
import { isHoliday } from "../sales/calendar";
import { SALES_PATH, pickToday, salesCounts, weekStart, weeklyTarget } from "../sales/messages";
import { checkReplies } from "../sales/outlook";
import { processPendingConversations, runFollowups } from "../whatsapp/conversations";
import { expireUnpaid, offlineScreens, processPendingReviews } from "../media/bookings";

type Result = { notificacoes: number; itens: number; detalhes?: unknown };
type Handler = (tx: Tx, params: Record<string, unknown>) => Promise<Result>;

const tz = () => process.env.AUTOMATIONS_TIMEZONE || "America/Sao_Paulo";
const weekBucket = (from: Date) => Math.floor((Date.now() - from.getTime()) / (7 * 86400_000));

/** Destinatários pela permissão efetiva (perfil, departamento e exceções individuais), não só pelo perfil. */
async function usersWithPermission(tx: Tx, permission: Permission) {
  return usersWithEffectivePermission(tx, permission);
}

const handlers: Record<string, Handler> = {
  "comercial.proposta_sem_retorno": async (tx, p) => {
    const days = Number(p.days ?? 5);
    const cutoff = new Date(Date.now() - days * 86400_000);
    const rows = await tx.select({ id: proposals.id, number: proposals.number, title: proposals.title, sentAt: proposals.sentAt, createdBy: proposals.createdBy, ownerId: opportunities.ownerId, companyName: companies.name })
      .from(proposals).innerJoin(companies, eq(companies.id, proposals.companyId)).leftJoin(opportunities, eq(opportunities.id, proposals.opportunityId))
      .where(and(isNull(proposals.deletedAt), eq(proposals.status, "sent"), lte(proposals.sentAt, cutoff)));
    let n = 0;
    for (const r of rows) {
      const to = r.ownerId ?? r.createdBy;
      if (!to) continue;
      const d = Math.floor((Date.now() - r.sentAt!.getTime()) / 86400_000);
      if (await notify(tx, { userId: to, kind: "proposal_no_reply", title: `Proposta #${r.number} sem retorno há ${d} dias`, body: `${r.companyName} — ${r.title}. Sugestão: fazer follow-up com o cliente.`, link: `/propostas/${r.id}`, entityType: "proposal", entityId: r.id, dedupeKey: `proposta-sem-retorno:${r.id}:${weekBucket(r.sentAt!)}` })) n++;
    }
    return { notificacoes: n, itens: rows.length };
  },

  "comercial.oportunidade_parada": async (tx, p) => {
    const days = Number(p.days ?? 14);
    const rows = await staleOpportunities(tx, null, days);
    let n = 0;
    for (const r of rows) {
      if (!r.ownerId) continue;
      if (await notify(tx, { userId: r.ownerId, kind: "stale_opportunity", title: `Oportunidade parada: ${r.companyName}`, body: `"${r.title}" está em "${r.stage}" sem movimentação há mais de ${days} dias. Registre um contato ou atualize a etapa.`, link: `/comercial/${r.id}`, entityType: "opportunity", entityId: r.id, dedupeKey: `opp-parada:${r.id}:${weekBucket(r.stageChangedAt)}` })) n++;
    }
    return { notificacoes: n, itens: rows.length };
  },

  "comercial.proxima_acao": async (tx) => {
    const today = todayISO(tz());
    const rows = await tx.select({ id: opportunities.id, title: opportunities.title, nextAction: opportunities.nextAction, nextActionDate: opportunities.nextActionDate, ownerId: opportunities.ownerId, companyName: companies.name })
      .from(opportunities).innerJoin(pipelineStages, eq(pipelineStages.id, opportunities.stageId)).innerJoin(companies, eq(companies.id, opportunities.companyId))
      .where(and(isNull(opportunities.deletedAt), eq(pipelineStages.kind, "open"), lte(opportunities.nextActionDate, today)));
    let n = 0;
    for (const r of rows) {
      if (!r.ownerId) continue;
      const late = r.nextActionDate! < today;
      if (await notify(tx, { userId: r.ownerId, kind: "next_action_due", title: `${late ? "Ação atrasada" : "Ação de hoje"}: ${r.companyName}`, body: r.nextAction ?? r.title, link: `/comercial/${r.id}`, entityType: "opportunity", entityId: r.id, dedupeKey: `proxima-acao:${r.id}:${r.nextActionDate}:${today}` })) n++;
    }
    return { notificacoes: n, itens: rows.length };
  },

  // Fora da transação: cada resposta é gravada por conta própria, e a leitura chama o Outlook.
  "comercial.verificar_respostas": async () => { const r = await checkReplies(getDb()); return { notificacoes: r.respostas, itens: r.verificadas, detalhes: r }; },

  "comercial.resumo_vendas": async (tx) => {
    const today = todayISO(tz());
    const [d, week, target, { stock, noChannel }] = await Promise.all([salesCounts(tx, today, today), salesCounts(tx, weekStart(today), today), weeklyTarget(tx), pickToday(tx, { novas: 0, retornos: 0 })]);
    if (!d.prepared && !d.sent && !d.replies && !d.pending && !d.ready && !week.sent) return { notificacoes: 0, itens: 0, detalhes: { motivo: "Sem movimento de vendas" } };
    const body = [
      `Hoje: ${d.prepared} preparada(s), ${d.approved} aprovada(s), ${d.sent} enviada(s), ${d.replies} resposta(s).`,
      `Esperando você: ${d.pending} para aprovar e ${d.ready} aprovada(s) sem envio registrado.`,
      `Na semana: ${week.sent} enviada(s), ${week.replies} resposta(s), ${week.meetings} reunião(ões). Meta: ${target} primeiros contatos.`,
      `Empresas sem primeiro contato: ${stock}.${noChannel.length ? ` Outras ${noChannel.length} esperam um contato no cadastro.` : ""}`,
    ].join("\n");
    let n = 0;
    for (const u of await usersWithPermission(tx, "approvals.decide")) {
      if (await notify(tx, { userId: u.id, kind: "sales_summary", title: `Vendas do dia — ${today.split("-").reverse().join("/")}`, body, link: SALES_PATH, dedupeKey: `resumo-vendas:${u.id}:${today}` })) n++;
    }
    return { notificacoes: n, itens: d.sent, detalhes: { resumo: body } };
  },

  "operacoes.tarefas_atrasadas": async (tx) => {
    const today = todayISO(tz());
    const rows = await tx.select({ id: tasks.id, title: tasks.title, assigneeId: tasks.assigneeId, createdBy: tasks.createdBy, projectOwner: projects.ownerId })
      .from(tasks).leftJoin(projects, eq(projects.id, tasks.projectId))
      .where(and(isNull(tasks.deletedAt), inArray(tasks.status, ["todo", "doing", "review"]), lt(tasks.dueDate, today)));
    const byUser = new Map<string, string[]>();
    for (const r of rows) {
      const to = r.assigneeId ?? r.projectOwner ?? r.createdBy;
      if (to) byUser.set(to, [...(byUser.get(to) ?? []), r.title]);
    }
    let n = 0;
    for (const [userId, titles] of byUser) {
      const body = titles.slice(0, 5).map((t) => `• ${t}`).join("\n") + (titles.length > 5 ? `\n… e mais ${titles.length - 5}` : "");
      if (await notify(tx, { userId, kind: "tasks_overdue", title: `${titles.length} tarefa(s) atrasada(s)`, body, link: "/tarefas?aba=atrasadas", dedupeKey: `tarefas-atrasadas:${userId}:${today}` })) n++;
    }
    return { notificacoes: n, itens: rows.length };
  },

  "operacoes.projetos_em_risco": async (tx, p) => {
    const today = todayISO(tz());
    const limit = addDaysISO(today, Number(p.days ?? 3));
    const rows = await tx.select({
      id: projects.id, number: projects.number, name: projects.name, dueDate: projects.dueDate, ownerId: projects.ownerId,
      open: sql<number>`(select count(*)::int from ${tasks} t where t.project_id = "projects"."id" and t.deleted_at is null and t.status in ('todo','doing','review'))`,
    }).from(projects).where(and(isNull(projects.deletedAt), inArray(projects.status, ["planning", "active", "on_hold"]), lte(projects.dueDate, limit)));
    let n = 0;
    for (const r of rows.filter((x) => x.open > 0 || x.dueDate! < today)) {
      if (!r.ownerId) continue;
      const late = r.dueDate! < today;
      if (await notify(tx, { userId: r.ownerId, kind: "project_risk", title: `${late ? "Projeto atrasado" : "Projeto vence em breve"}: #${r.number} ${r.name}`, body: `Prazo ${r.dueDate!.split("-").reverse().join("/")} · ${r.open} tarefa(s) em aberto`, link: `/projetos/${r.id}`, entityType: "project", entityId: r.id, dedupeKey: `projeto-risco:${r.id}:${today}` })) n++;
    }
    return { notificacoes: n, itens: rows.length };
  },

  "direcao.resumo_diario": async (tx) => {
    const today = todayISO(tz());
    const [t] = await tx.select({ overdue: sql<number>`count(*) filter (where ${tasks.dueDate} < ${today})::int`, dueToday: sql<number>`count(*) filter (where ${tasks.dueDate} = ${today})::int`, unassigned: sql<number>`count(*) filter (where ${tasks.assigneeId} is null)::int` })
      .from(tasks).where(and(isNull(tasks.deletedAt), inArray(tasks.status, ["todo", "doing", "review"])));
    const [pr] = await tx.select({ n: sql<number>`count(*)::int`, total: sql<number>`coalesce(sum((select coalesce(sum(round(i.quantity * i.unit_price_cents) - i.discount_cents),0) from proposal_items i where i.proposal_id = "proposals"."id") - "proposals"."discount_cents"),0)::bigint` })
      .from(proposals).where(and(isNull(proposals.deletedAt), eq(proposals.status, "sent")));
    const [ap] = await tx.select({ n: sql<number>`count(*)::int` }).from(approvals).where(eq(approvals.status, "pending"));
    const [pj] = await tx.select({ late: sql<number>`count(*) filter (where ${projects.dueDate} < ${today})::int`, active: sql<number>`count(*)::int` })
      .from(projects).where(and(isNull(projects.deletedAt), inArray(projects.status, ["planning", "active", "on_hold"])));
    const [op] = await tx.select({ n: sql<number>`count(*)::int` }).from(opportunities).innerJoin(pipelineStages, eq(pipelineStages.id, opportunities.stageId))
      .where(and(isNull(opportunities.deletedAt), eq(pipelineStages.kind, "open"), lte(opportunities.nextActionDate, today)));
    const body = [
      `Tarefas: ${t.overdue} atrasada(s), ${t.dueToday} para hoje, ${t.unassigned} sem responsável.`,
      `Projetos: ${pj.active} em andamento, ${pj.late} com prazo vencido.`,
      `Propostas aguardando cliente: ${pr.n} (${formatBRL(Number(pr.total))}).`,
      `Ações comerciais para hoje/atrasadas: ${op.n}.`,
      `Aprovações pendentes: ${ap.n}.`,
      `Fonte: dados do BLUEMOTION OS em ${today}.`,
    ].join("\n");
    const recipients = await usersWithPermission(tx, "dashboard.view_financial");
    let n = 0;
    for (const u of recipients) {
      if (await notify(tx, { userId: u.id, kind: "daily_summary", title: `Resumo do dia — ${today.split("-").reverse().join("/")}`, body, link: "/", dedupeKey: `resumo-diario:${u.id}:${today}` })) n++;
    }
    return { notificacoes: n, itens: 1, detalhes: { resumo: body } };
  },

  // Rotinas dos agentes (nível 2): criam tarefa na fila do agente só quando há trabalho real.
  ...ROUTINE_HANDLERS,

  // Mídia LED: venda automática (fora de transação: cada reserva é gravada por conta própria e chama o Asaas).
  "midia.verificar_anuncios": async (_tx, p) => { const r = await processPendingReviews(getDb(), Number(p.max ?? 5)); return { notificacoes: 0, itens: r.itens, detalhes: r }; },
  "midia.expirar_reservas": async () => { const r = await expireUnpaid(getDb()); return { notificacoes: 0, itens: r.itens, detalhes: r }; },
  "midia.telas_fora_do_ar": async () => { const r = await offlineScreens(getDb()); return { notificacoes: r.notificacoes, itens: r.itens }; },
  "whatsapp.responder_pendentes": async (_tx, p) => { const r = await processPendingConversations(getDb(), Number(p.max ?? 10)); return { notificacoes: 0, itens: Object.values(r).reduce((a, b) => a + b, 0), detalhes: r }; },
  "whatsapp.retomar_conversas": async (_tx, p) => { const r = await runFollowups(getDb(), Number(p.max ?? 20)); return { notificacoes: 0, itens: r.sent, detalhes: r }; },
};

export function hasHandler(key: string) { return key in handlers; }

/**
 * Executa uma automação com registro completo (execução, status, resultado, erro).
 * Respeita o interruptor geral e a desativação individual. Alertas (nível 1) só notificam; rotinas (nível 2) só enfileiram tarefas de agentes.
 */
export async function runAutomation(key: string, trigger: "schedule" | "manual" | "test", actor?: Actor) {
  const db = getDb();
  if (actor) assertCan(actor, "automations.manage");
  const [a] = await db.select().from(automations).where(eq(automations.key, key));
  if (!a) throw new NotFoundError(`Automação ${key} não encontrada`);
  const handler = handlers[key];
  const skip = (await areAutomationsPaused(db)) ? "Automações pausadas pelo interruptor geral" : !a.enabled && trigger === "schedule" ? "Automação desativada" : !handler ? "Sem implementação"
    : trigger === "schedule" && BUSINESS_DAY_ONLY.includes(key) && isHoliday(todayISO(tz())) ? "Feriado nacional" : null;
  const [run] = await db.insert(automationRuns).values({ automationId: a.id, trigger: actor ? `${trigger}:${actor.name}` : trigger, status: skip ? "skipped" : "running", result: skip ? { motivo: skip } : null, finishedAt: skip ? new Date() : null }).returning();
  if (skip) {
    await db.update(automations).set({ lastRunAt: new Date(), lastStatus: "skipped" }).where(eq(automations.id, a.id));
    return { ...run, status: "skipped" as const };
  }
  try {
    const result = await db.transaction((tx) => handler(tx, a.params as Record<string, unknown>));
    const [done] = await db.update(automationRuns).set({ status: "success", finishedAt: new Date(), result }).where(eq(automationRuns.id, run.id)).returning();
    await db.update(automations).set({ lastRunAt: new Date(), lastStatus: "success" }).where(eq(automations.id, a.id));
    if (actor) await audit(db, actor, "automation.run_manual", { entityType: "automation", entityId: a.id, metadata: { key, result } });
    return done;
  } catch (e) {
    logger.error({ err: e, key }, "automação falhou");
    const [failed] = await db.update(automationRuns).set({ status: "failed", finishedAt: new Date(), error: (e as Error).message }).where(eq(automationRuns.id, run.id)).returning();
    await db.update(automations).set({ lastRunAt: new Date(), lastStatus: "failed" }).where(eq(automations.id, a.id));
    if (trigger === "schedule") throw e; // a fila faz as retentativas
    return failed;
  }
}

export async function setAutomationEnabled(tx: Tx, actor: Actor, key: string, enabled: boolean) {
  assertCan(actor, "automations.manage");
  const [row] = await tx.update(automations).set({ enabled, updatedAt: new Date() }).where(eq(automations.key, key)).returning();
  if (!row) throw new NotFoundError("Automação não encontrada");
  await audit(tx, actor, enabled ? "automation.enable" : "automation.disable", { entityType: "automation", entityId: row.id });
  return row;
}
