import { z } from "zod";
import { and, desc, eq, gte, inArray, isNull, lt, ne, notInArray, sql } from "drizzle-orm";
import type { Tx } from "../db/client";
import { activities, agentTasks, opportunities, opportunityReceipts, pipelineStages, proposalItems, proposals, settings, users } from "../db/schema";
import { assertCan, can, type Actor } from "../auth/rbac";
import { audit } from "../audit";
import { NotFoundError, ValidationError } from "../errors";
import { parseBRLToCents } from "@/lib/format";

/**
 * Painel de resultados comerciais. Cada número vem de um registro real e cada etapa é medida separadamente,
 * para que produtividade (atividade dos agentes e da equipe) nunca seja confundida com faturamento.
 */

export const GOALS_KEY = "comercial.metas";
/** Etapas do funil que contam como "em negociação" (as demais abertas são prospecção ou proposta). */
export const NEGOTIATION_STAGE_KEYS = ["em_negociacao", "negociacao_final"];

export function currentMonthSaoPaulo(now = new Date()): string {
  return new Intl.DateTimeFormat("en-CA", { timeZone: "America/Sao_Paulo", year: "numeric", month: "2-digit" }).format(now);
}

/** Intervalo [início, fim) do mês no fuso de São Paulo (sem horário de verão desde 2019). */
export function monthRange(month: string) {
  if (!/^\d{4}-(0[1-9]|1[0-2])$/.test(month)) throw new ValidationError("Mês inválido (use AAAA-MM)");
  const [y, m] = month.split("-").map(Number);
  const next = m === 12 ? `${y + 1}-01` : `${y}-${String(m + 1).padStart(2, "0")}`;
  return { start: new Date(`${month}-01T00:00:00-03:00`), end: new Date(`${next}-01T00:00:00-03:00`), startDate: `${month}-01`, endDate: `${next}-01` };
}

export const goalsInput = z.object({
  newOpportunities: z.preprocess((v) => (v === "" || v === null || v === undefined ? null : v), z.coerce.number().int().min(0).max(100000).nullable()),
  proposalsSent: z.preprocess((v) => (v === "" || v === null || v === undefined ? null : v), z.coerce.number().int().min(0).max(100000).nullable()),
  contractsWon: z.preprocess((v) => (v === "" || v === null || v === undefined ? null : v), z.coerce.number().int().min(0).max(100000).nullable()),
  contractsValueCents: z.preprocess((v) => (v === "" || v === null || v === undefined ? null : typeof v === "number" ? v : parseBRLToCents(String(v))), z.number().int().nonnegative().nullable()),
  receivedCents: z.preprocess((v) => (v === "" || v === null || v === undefined ? null : typeof v === "number" ? v : parseBRLToCents(String(v))), z.number().int().nonnegative().nullable()),
});
export type Goals = z.infer<typeof goalsInput>;

async function allGoals(tx: Tx): Promise<Record<string, Goals>> {
  const [row] = await tx.select().from(settings).where(eq(settings.key, GOALS_KEY));
  return (row?.value as Record<string, Goals> | undefined) ?? {};
}

/** Metas do mês, definidas pela direção. Sem meta definida, o painel diz isso em vez de inventar uma. */
export async function setGoals(tx: Tx, actor: Actor, month: string, raw: unknown) {
  assertCan(actor, "company.manage", "Só a direção define as metas comerciais");
  monthRange(month);
  const goals = goalsInput.parse(raw);
  const all = await allGoals(tx);
  const before = all[month] ?? null;
  all[month] = goals;
  await tx.insert(settings).values({ key: GOALS_KEY, value: all as never, updatedBy: actor.userId })
    .onConflictDoUpdate({ target: settings.key, set: { value: all as never, updatedBy: actor.userId, updatedAt: new Date() } });
  await audit(tx, actor, "commercial.goals_set", { entityType: "setting", entityId: `${GOALS_KEY}:${month}`, before, after: goals });
  return goals;
}

const proposalTotal = sql<number>`(coalesce((select sum(round(i.quantity * i.unit_price_cents) - i.discount_cents) from ${proposalItems} i where i.proposal_id = "proposals"."id"),0) - "proposals"."discount_cents")`;

export async function getCommercialResults(tx: Tx, actor: Actor, month: string) {
  assertCan(actor, "crm.view");
  const { start, end, startDate, endDate } = monthRange(month);
  const showMoney = can(actor, "dashboard.view_financial");
  const onlyMine = !can(actor, "crm.view_all");
  const mine = onlyMine ? eq(opportunities.ownerId, actor.userId!) : undefined;

  // 1. Atividade: contatos e registros feitos por pessoas (os registros automáticos de etapa e proposta ficam de fora);
  //    tarefas concluídas pelos agentes.
  const byType = await tx.select({ type: activities.type, n: sql<number>`count(*)::int` }).from(activities)
    .leftJoin(opportunities, eq(opportunities.id, activities.opportunityId))
    .where(and(gte(activities.occurredAt, start), lt(activities.occurredAt, end), notInArray(activities.type, ["system", "stage_change", "proposal"]), ne(activities.createdVia, "import"),
      onlyMine ? eq(activities.userId, actor.userId!) : undefined))
    .groupBy(activities.type);
  const [agentDone] = can(actor, "company.view")
    ? await tx.select({ n: sql<number>`count(*)::int` }).from(agentTasks).where(and(eq(agentTasks.status, "done"), gte(agentTasks.finishedAt, start), lt(agentTasks.finishedAt, end)))
    : [{ n: null as number | null }];

  // 2. Oportunidades abertas no mês e o funil aberto hoje.
  const [created] = await tx.select({ n: sql<number>`count(*)::int`, value: sql<number>`coalesce(sum(${opportunities.estimatedValueCents}),0)::bigint` })
    .from(opportunities).where(and(isNull(opportunities.deletedAt), gte(opportunities.createdAt, start), lt(opportunities.createdAt, end), mine));
  const [openNow] = await tx.select({ n: sql<number>`count(*)::int`, value: sql<number>`coalesce(sum(${opportunities.estimatedValueCents}),0)::bigint` })
    .from(opportunities).innerJoin(pipelineStages, eq(pipelineStages.id, opportunities.stageId))
    .where(and(isNull(opportunities.deletedAt), eq(pipelineStages.kind, "open"), mine));

  // 3. Propostas enviadas no mês.
  const [sent] = can(actor, "proposals.view")
    ? await tx.select({ n: sql<number>`count(*)::int`, value: sql<number>`coalesce(sum(${proposalTotal}),0)::bigint` })
      .from(proposals).where(and(isNull(proposals.deletedAt), gte(proposals.sentAt, start), lt(proposals.sentAt, end)))
    : [{ n: null as number | null, value: 0 }];

  // 4. Em negociação agora.
  const [negotiating] = await tx.select({ n: sql<number>`count(*)::int`, value: sql<number>`coalesce(sum(${opportunities.estimatedValueCents}),0)::bigint` })
    .from(opportunities).innerJoin(pipelineStages, eq(pipelineStages.id, opportunities.stageId))
    .where(and(isNull(opportunities.deletedAt), eq(pipelineStages.kind, "open"), inArray(pipelineStages.key, NEGOTIATION_STAGE_KEYS), mine));

  // 5. Contratos fechados no mês (oportunidades ganhas) e valor das propostas aceitas.
  const [won] = await tx.select({ n: sql<number>`count(*)::int`, value: sql<number>`coalesce(sum(${opportunities.estimatedValueCents}),0)::bigint` })
    .from(opportunities).where(and(isNull(opportunities.deletedAt), gte(opportunities.wonAt, start), lt(opportunities.wonAt, end), mine));
  const [accepted] = can(actor, "proposals.view")
    ? await tx.select({ n: sql<number>`count(*)::int`, value: sql<number>`coalesce(sum(${proposalTotal}),0)::bigint` })
      .from(proposals).where(and(isNull(proposals.deletedAt), eq(proposals.status, "accepted"), gte(proposals.decidedAt, start), lt(proposals.decidedAt, end)))
    : [{ n: null as number | null, value: 0 }];

  // 6. Dinheiro recebido: só o que alguém registrou como recebido.
  const [received] = await tx.select({ n: sql<number>`count(*)::int`, value: sql<number>`coalesce(sum(${opportunityReceipts.amountCents}),0)::bigint` })
    .from(opportunityReceipts).innerJoin(opportunities, eq(opportunities.id, opportunityReceipts.opportunityId))
    .where(and(isNull(opportunityReceipts.deletedAt), gte(opportunityReceipts.receivedOn, startDate), lt(opportunityReceipts.receivedOn, endDate), mine));

  const money = (v: number | string | null | undefined) => (showMoney ? Number(v ?? 0) : null);
  const goals = (await allGoals(tx))[month] ?? null;
  return {
    month, showMoney, onlyMine,
    activity: { total: byType.reduce((a, b) => a + b.n, 0), byType, agentTasksDone: agentDone?.n ?? null },
    opportunities: { created: created.n, createdValueCents: money(created.value), openNow: openNow.n, openValueCents: money(openNow.value) },
    proposalsSent: { n: sent.n, valueCents: sent.n === null ? null : money(sent.value) },
    negotiation: { n: negotiating.n, valueCents: money(negotiating.value) },
    won: { n: won.n, estimatedValueCents: money(won.value), acceptedProposals: accepted.n, acceptedValueCents: accepted.n === null ? null : money(accepted.value) },
    received: { n: received.n, valueCents: money(received.value) },
    goals: goals && !showMoney ? { ...goals, contractsValueCents: null, receivedCents: null } : goals,
  };
}

// ---------------------------------------------------------------------------
// Recebimentos
// ---------------------------------------------------------------------------
export const receiptInput = z.object({
  amount: z.preprocess((v) => (typeof v === "number" ? v : parseBRLToCents(String(v ?? ""))), z.number({ message: "Informe o valor recebido" }).int().positive("O valor precisa ser maior que zero")),
  receivedOn: z.string().regex(/^\d{4}-\d{2}-\d{2}$/, "Informe a data do recebimento"),
  note: z.preprocess((v) => (typeof v === "string" && v.trim() === "" ? null : v), z.string().trim().max(500).nullish()),
});

/** Registra dinheiro que entrou de fato. Só em oportunidade fechada; o valor é o que a pessoa informa. */
export async function addReceipt(tx: Tx, actor: Actor, opportunityId: string, raw: unknown) {
  assertCan(actor, "finance.edit", "Registrar recebimento exige permissão financeira");
  const input = receiptInput.parse(raw);
  const [o] = await tx.select({ id: opportunities.id, kind: pipelineStages.kind, title: opportunities.title, companyId: opportunities.companyId })
    .from(opportunities).innerJoin(pipelineStages, eq(pipelineStages.id, opportunities.stageId))
    .where(and(eq(opportunities.id, opportunityId), isNull(opportunities.deletedAt)));
  if (!o) throw new NotFoundError("Oportunidade não encontrada");
  if (o.kind !== "won") throw new ValidationError("Recebimentos só podem ser registrados em oportunidades fechadas (ganhas)");
  const [row] = await tx.insert(opportunityReceipts).values({ opportunityId, amountCents: input.amount, receivedOn: input.receivedOn, note: input.note ?? null, createdBy: actor.userId }).returning();
  await tx.insert(activities).values({ companyId: o.companyId, opportunityId, type: "system", subject: "Recebimento registrado", userId: actor.userId, createdVia: actor.type === "user" ? "manual" : "jarvis" });
  await audit(tx, actor, "opportunity.receipt_add", { entityType: "opportunity", entityId: opportunityId, after: row });
  return row;
}

export async function removeReceipt(tx: Tx, actor: Actor, receiptId: string) {
  assertCan(actor, "finance.edit");
  const [before] = await tx.select().from(opportunityReceipts).where(and(eq(opportunityReceipts.id, receiptId), isNull(opportunityReceipts.deletedAt)));
  if (!before) throw new NotFoundError("Recebimento não encontrado");
  await tx.update(opportunityReceipts).set({ deletedAt: new Date() }).where(eq(opportunityReceipts.id, receiptId));
  await audit(tx, actor, "opportunity.receipt_remove", { entityType: "opportunity", entityId: before.opportunityId, before });
  return before;
}

export async function listReceipts(tx: Tx, actor: Actor, opportunityId: string) {
  if (!can(actor, "finance.view") && !can(actor, "dashboard.view_financial")) return null;
  return tx.select({ id: opportunityReceipts.id, amountCents: opportunityReceipts.amountCents, receivedOn: opportunityReceipts.receivedOn, note: opportunityReceipts.note, createdBy: users.name })
    .from(opportunityReceipts).leftJoin(users, eq(users.id, opportunityReceipts.createdBy))
    .where(and(eq(opportunityReceipts.opportunityId, opportunityId), isNull(opportunityReceipts.deletedAt)))
    .orderBy(desc(opportunityReceipts.receivedOn));
}

