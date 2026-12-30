import { z } from "zod";
import { and, asc, desc, eq, gte, inArray, isNotNull, isNull, ne, sql } from "drizzle-orm";
import type { Tx } from "../db/client";
import { activities, approvals, companies, contacts, opportunities, pipelineStages, salesMessages, users } from "../db/schema";
import { assertCan, can, type Actor } from "../auth/rbac";
import { audit } from "../audit";
import { requestApproval } from "../modules/approvals";
import { addActivity, moveOpportunity } from "../modules/crm";
import { notify } from "../modules/notifications";
import { ConflictError, ForbiddenError, NotFoundError, ValidationError } from "../errors";
import { addDaysISO, formatDate, todayISO } from "@/lib/format";
import { getSetting, SETTING_KEYS, setSetting } from "../modules/settings";
import { addBusinessDays, isBusinessDay } from "./calendar";
import {
  DEFAULT_FOLLOW_UPS_PER_DAY, DEFAULT_NEW_PER_WEEK, FOLLOW_UP_DAYS, HUMAN_STAGES, MAX_NEW_PER_WEEK, MAX_PER_DAY, MAX_UNANSWERED,
  asksIfAi, canMove, draftProblems, leadScore, nextMove, type Kind, type Move, type SalesMessage,
} from "./rules";

/**
 * VENDAS DO DIA — do rascunho à resposta. O agente escreve; uma pessoa aprova cada mensagem na central de aprovações;
 * o envio (pelo Outlook ou por uma pessoa) e a resposta ficam registrados e definem o próximo passo. Nenhuma função
 * deste arquivo envia nada, e uma mensagem só pode ser marcada como enviada depois de aprovada.
 */
export const SALES_PATH = "/comercial/vendas";
export const SALES_APPROVAL = "sales.message";
const OPEN: SalesMessage["status"][] = ["pendente", "aprovada", "enviando"];
const TRIGGER_NOTE = "Qualificação da prospecção";

export const KIND_LABEL: Record<Kind, string> = { primeiro_contato: "Primeiro contato", retorno: "Retorno", retomada: "Retomada", resposta: "Resposta" };

type Channel = { channel: SalesMessage["channel"]; recipient: string | null };

/** Canal oficial do cadastro: e-mail, depois a página da empresa, depois o telefone. WhatsApp frio não é opção. */
async function channelOf(tx: Tx, company: typeof companies.$inferSelect, contactId: string | null): Promise<Channel> {
  const people = await tx.select({ id: contacts.id, email: contacts.email }).from(contacts)
    .where(and(eq(contacts.companyId, company.id), isNull(contacts.deletedAt), isNotNull(contacts.email))).orderBy(desc(contacts.isPrimary), asc(contacts.createdAt));
  const email = (people.find((p) => p.id === contactId) ?? people[0])?.email ?? company.email;
  if (email) return { channel: "email", recipient: email };
  if (company.website) return { channel: "site", recipient: company.website };
  if (company.phone) return { channel: "telefone", recipient: company.phone };
  return { channel: "sem_canal", recipient: null };
}

// ---------------------------------------------------------------------------
// Quem recebe mensagem hoje
// ---------------------------------------------------------------------------
export type Pick = { opportunityId: string; companyId: string; company: string; number: number; title: string; nextAction: string | null; kind: Kind; step: number; reason: string };

async function openOpportunities(tx: Tx, only?: string[]) {
  const rows = await tx.select({ o: opportunities, c: companies, stageKey: pipelineStages.key, stageName: pipelineStages.name, stageKind: pipelineStages.kind })
    .from(opportunities).innerJoin(pipelineStages, eq(pipelineStages.id, opportunities.stageId)).innerJoin(companies, eq(companies.id, opportunities.companyId))
    .where(and(isNull(opportunities.deletedAt), isNull(companies.deletedAt), eq(pipelineStages.kind, "open"), only ? inArray(opportunities.id, only) : undefined))
    .orderBy(asc(opportunities.createdAt));
  if (!rows.length) return [];
  const companyIds = [...new Set(rows.map((r) => r.c.id))];
  const msgs = await tx.select().from(salesMessages).where(inArray(salesMessages.companyId, companyIds)).orderBy(asc(salesMessages.createdAt));
  const notes = await tx.selectDistinct({ id: activities.opportunityId }).from(activities).where(and(inArray(activities.opportunityId, rows.map((r) => r.o.id)), eq(activities.subject, TRIGGER_NOTE)));
  const triggered = new Set(notes.map((n) => n.id));
  const withEmail = (await tx.selectDistinct({ id: contacts.companyId }).from(contacts).where(and(inArray(contacts.companyId, companyIds), isNull(contacts.deletedAt), isNotNull(contacts.email)))).map((x) => x.id);
  const reachable = new Set([...withEmail, ...rows.filter((r) => r.c.email || r.c.website || r.c.phone).map((r) => r.c.id)]);
  const today = todayISO();
  return rows.map((r) => {
    const company = msgs.filter((m) => m.companyId === r.c.id);
    const own = company.filter((m) => m.opportunityId === r.o.id);
    // Outra oportunidade da mesma empresa com mensagem em aberto, ou esperando resposta, também segura esta.
    const busy = company.some((m) => m.opportunityId !== r.o.id && (OPEN.includes(m.status) || (m.status === "enviada" && !m.repliedAt && m.sentAt! > new Date(Date.now() - 10 * 86400_000))));
    const move: Move = busy ? { blocked: "Já há conversa em andamento com esta empresa em outra oportunidade" }
      : nextMove({ stageKey: r.stageKey, stageKind: r.stageKind, nextActionDate: r.o.nextActionDate, optedOut: !!r.c.contactOptOutAt, today, messages: own });
    return { ...r, messages: own, move, hasTrigger: triggered.has(r.o.id), reachable: reachable.has(r.c.id), email: r.c.email ?? (withEmail.includes(r.c.id) ? "contato" : null) };
  });
}

export async function weeklyTarget(tx: Tx): Promise<number> {
  const n = Number(await getSetting(tx, SETTING_KEYS.salesWeeklyNew, DEFAULT_NEW_PER_WEEK));
  return Number.isFinite(n) ? Math.max(0, Math.min(MAX_NEW_PER_WEEK, Math.round(n))) : DEFAULT_NEW_PER_WEEK;
}

export async function setWeeklyTarget(tx: Tx, actor: Actor, raw: unknown) {
  const n = z.coerce.number().int("Use um número inteiro").min(0).max(MAX_NEW_PER_WEEK, `O teto é ${MAX_NEW_PER_WEEK} por semana`).parse(raw);
  await setSetting(tx, actor, SETTING_KEYS.salesWeeklyNew, n);
  return n;
}

export function weekStart(iso: string): string {
  return addDaysISO(iso, -((new Date(iso + "T12:00:00Z").getUTCDay() + 6) % 7));
}

/**
 * Quantos primeiros contatos preparar hoje: o que falta da meta da semana, dividido pelos dias úteis que restam,
 * menos os que ainda esperam aprovação ou envio. Fila parada não cresce.
 */
export async function newContactsToday(tx: Tx, today = todayISO()): Promise<number> {
  const target = await weeklyTarget(tx);
  const monday = weekStart(today);
  const [r] = await tx.select({
    sent: sql<number>`count(*) filter (where status = 'enviada' and sent_at >= ${`${monday}T00:00:00-03:00`})::int`,
    open: sql<number>`count(*) filter (where status in ('pendente','aprovada','enviando'))::int`,
  }).from(salesMessages).where(eq(salesMessages.kind, "primeiro_contato"));
  let days = 0;
  for (let d = today; d <= addDaysISO(monday, 4); d = addDaysISO(d, 1)) if (isBusinessDay(d)) days++;
  return Math.max(0, Math.ceil(Math.max(0, target - r.sent) / Math.max(1, days)) - r.open);
}

export type PickLimits = { novas?: number; retornos?: number };

export type NoChannel = { companyId: string; company: string; opportunityId: string; client: boolean };

/**
 * Escolhe as empresas do dia: primeiro quem respondeu, depois os retornos vencidos e, por fim, os primeiros contatos
 * mais promissores (quem já foi cliente vem antes). Empresa sem canal oficial não ocupa vaga: volta em `noChannel`.
 */
export async function pickToday(tx: Tx, limits: PickLimits = {}): Promise<{ picks: Pick[]; stock: number; noChannel: NoChannel[] }> {
  const novas = Math.max(0, limits.novas ?? await newContactsToday(tx));
  const retornos = Math.max(0, Number(limits.retornos ?? DEFAULT_FOLLOW_UPS_PER_DAY));
  const movable = (await openOpportunities(tx)).filter((r) => canMove(r.move));
  const all = movable.filter((r) => r.reachable);
  const of = (...kinds: Kind[]) => all.filter((r) => canMove(r.move) && kinds.includes(r.move.kind));
  const byDate = (a: (typeof all)[number], b: (typeof all)[number]) => (a.o.nextActionDate ?? "").localeCompare(b.o.nextActionDate ?? "");
  const score = (r: (typeof all)[number]) => leadScore({ isClient: r.c.status === "client", isStrategic: r.c.isStrategic, email: r.email, website: r.c.website, phone: r.c.phone, hasTrigger: r.hasTrigger, valueCents: r.o.estimatedValueCents });
  const first = of("primeiro_contato").sort((a, b) => score(b) - score(a));
  const chosen = [...of("resposta"), ...of("retorno", "retomada").sort(byDate).slice(0, retornos), ...first.slice(0, novas)];
  const seen = new Set<string>();
  const picks: Pick[] = [];
  for (const r of chosen) {
    if (picks.length >= MAX_PER_DAY || seen.has(r.c.id) || !canMove(r.move)) continue;
    seen.add(r.c.id);
    picks.push({ opportunityId: r.o.id, companyId: r.c.id, company: r.c.name, number: r.o.number, title: r.o.title, nextAction: r.o.nextAction, ...r.move });
  }
  const missing = new Map(movable.filter((r) => !r.reachable).map((r) => [r.c.id, { companyId: r.c.id, company: r.c.name, opportunityId: r.o.id, client: r.c.status === "client" }]));
  const noChannel = [...missing.values()].sort((a, b) => Number(b.client) - Number(a.client) || a.company.localeCompare(b.company, "pt-BR"));
  return { picks, stock: new Set(first.map((r) => r.c.id)).size, noChannel };
}

/** Uma oportunidade específica (reescrever, responder), se houver próximo passo. */
export async function pickOne(tx: Tx, opportunityId: string): Promise<Pick | null> {
  const [r] = await openOpportunities(tx, [opportunityId]);
  if (!r || !canMove(r.move)) return null;
  return { opportunityId, companyId: r.c.id, company: r.c.name, number: r.o.number, title: r.o.title, nextAction: r.o.nextAction, ...r.move };
}

/** Tudo o que o agente precisa para escrever, por empresa. O texto de terceiros vai como dado. */
export async function salesBriefs(tx: Tx, actor: Actor, ids: string[]) {
  assertCan(actor, "crm.view");
  const rows = await openOpportunities(tx, ids);
  const out = [];
  for (const r of rows) {
    if (!can(actor, "crm.view_all") && r.o.ownerId !== actor.userId) continue;
    const ch = await channelOf(tx, r.c, r.o.contactId);
    const acts = await tx.select({ type: activities.type, subject: activities.subject, body: activities.body, at: activities.occurredAt }).from(activities)
      .where(and(eq(activities.opportunityId, r.o.id), inArray(activities.type, ["note", "call", "meeting", "email", "whatsapp", "visit"]))).orderBy(desc(activities.occurredAt)).limit(8);
    out.push({
      oportunidadeId: r.o.id, empresa: r.c.name, segmento: r.c.segment, cidade: r.c.city, jaFoiCliente: r.c.status === "client", oportunidade: r.o.title, etapa: r.stageName, frentes: r.o.businessLines,
      proximoPasso: canMove(r.move) ? { tipo: r.move.kind, mensagemNumero: r.move.step, motivo: r.move.reason } : { bloqueada: r.move.blocked },
      canal: ch.channel === "sem_canal" ? "nenhum canal oficial cadastrado" : ch.channel,
      historico: acts.map((a) => ({ tipo: a.type, quando: formatDate(a.at), assunto: a.subject, texto: a.body?.slice(0, 900) ?? null })),
      mensagens: r.messages.slice(-5).map((m) => ({
        tipo: m.kind, situacao: m.status, enviadaEm: m.sentAt ? formatDate(m.sentAt) : null, texto: m.body.slice(0, 900),
        respostaDaEmpresa: m.replyText?.slice(0, 1500) ?? null, correcaoPedida: m.status === "descartada" ? m.discardReason : null,
      })),
    });
  }
  return out;
}

// ---------------------------------------------------------------------------
// Rascunho → aprovação
// ---------------------------------------------------------------------------
export const draftInput = z.object({
  opportunityId: z.string().uuid(),
  subject: z.string().trim().max(200).nullish(),
  body: z.string().trim().min(1).max(4000),
  reason: z.string().trim().max(500).nullish(),
});

const greetingOut = "Se este assunto não for com você, ou se preferir não receber contato, basta me avisar por aqui.";

/** Grava o rascunho do agente e pede a aprovação. O tipo, a cadência, o canal e o destinatário vêm das regras e do cadastro. */
export async function prepareSalesMessage(tx: Tx, actor: Actor, raw: z.input<typeof draftInput>, opts: { agentTaskId?: string | null } = {}) {
  assertCan(actor, "crm.edit");
  const input = draftInput.parse(raw);
  const [r] = await openOpportunities(tx, [input.opportunityId]);
  if (!r) throw new NotFoundError("Oportunidade aberta não encontrada");
  if (!can(actor, "crm.view_all") && r.o.ownerId !== actor.userId) throw new ForbiddenError("Esta oportunidade pertence a outro responsável");
  if (!canMove(r.move)) throw new ConflictError(`Sem mensagem para ${r.c.name} agora: ${r.move.blocked}`);
  const ch = await channelOf(tx, r.c, r.o.contactId);
  const recent = await tx.select({ body: salesMessages.body, company: companies.name }).from(salesMessages).innerJoin(companies, eq(companies.id, salesMessages.companyId))
    .where(and(ne(salesMessages.companyId, r.c.id), ne(salesMessages.status, "descartada"), gte(salesMessages.createdAt, new Date(Date.now() - 60 * 86400_000)))).orderBy(desc(salesMessages.createdAt)).limit(100);
  const problems = draftProblems({ kind: r.move.kind, channel: ch.channel, subject: input.subject ?? null, body: input.body, company: r.c.name }, recent);
  if (problems.length) throw new ValidationError(`Reescreva a mensagem para ${r.c.name}: ela ${problems.join("; ")}.`);

  const [who] = await tx.select({ name: users.name }).from(users).where(eq(users.id, actor.userId!));
  const signed = ch.channel === "telefone" ? input.body
    : [input.body, r.move.kind === "primeiro_contato" ? greetingOut : null, `${who.name}\nBluemotion`].filter(Boolean).join("\n\n");
  const [m] = await tx.insert(salesMessages).values({
    opportunityId: r.o.id, companyId: r.c.id, kind: r.move.kind, step: r.move.step, ...ch, subject: ch.channel === "telefone" ? null : input.subject ?? null, body: signed,
    reason: input.reason || r.move.reason, agentTaskId: opts.agentTaskId ?? null, preparedByAgent: actor.type === "jarvis" ? actor.agentKey ?? "jarvis" : null,
  }).returning();
  // Sempre pede aprovação, qualquer que seja a política cadastrada: é regra do proprietário, não configuração.
  const approval = await requestApproval(tx, actor, {
    actionType: SALES_APPROVAL, entityType: "opportunity", entityId: r.o.id, title: `${KIND_LABEL[m.kind]}: ${r.c.name}`, summary: m.subject ? `Assunto: ${m.subject}` : m.reason,
    payload: { mensagemId: m.id }, recipients: m.recipient ? [m.recipient] : null, idempotencyKey: `sales:${m.id}`,
    consequences: "Aprovar deixa a mensagem pronta em Vendas do dia. Ela só sai quando alguém enviar por lá.",
  });
  await tx.update(salesMessages).set({ approvalId: approval.id }).where(eq(salesMessages.id, m.id));
  await notify(tx, {
    userId: actor.userId!, kind: "sales_ready", title: "Mensagens de venda prontas para aprovar", body: "Leia, ajuste o que quiser e aprove uma a uma. Nada sai sem a sua aprovação.",
    link: SALES_PATH, dedupeKey: `vendas-prontas:${actor.userId}:${todayISO()}`,
  });
  return { ...m, approvalId: approval.id };
}

export async function getSalesMessage(tx: Tx, actor: Actor, id: string) {
  assertCan(actor, "crm.view");
  const [r] = await tx.select({ m: salesMessages, c: companies, o: opportunities, stageKey: pipelineStages.key }).from(salesMessages)
    .innerJoin(companies, eq(companies.id, salesMessages.companyId)).innerJoin(opportunities, eq(opportunities.id, salesMessages.opportunityId))
    .innerJoin(pipelineStages, eq(pipelineStages.id, opportunities.stageId)).where(eq(salesMessages.id, id));
  if (!r) throw new NotFoundError("Mensagem não encontrada");
  if (!can(actor, "crm.view_all") && r.o.ownerId !== actor.userId) throw new ForbiddenError("Esta oportunidade pertence a outro responsável");
  return r;
}

const blank = (v: unknown) => (typeof v === "string" && v.trim() === "" ? null : v);
export const editInput = z.object({
  subject: z.preprocess(blank, z.string().trim().max(200).nullish()),
  body: z.string().trim().min(20, "Escreva a mensagem").max(4000),
  recipient: z.preprocess(blank, z.string().trim().max(300).nullish()),
});

/** Descobre o canal pelo que a pessoa digitou (e-mail, página ou telefone). */
export function parseRecipient(v: string | null | undefined): Channel {
  if (!v) return { channel: "sem_canal", recipient: null };
  if (z.string().email().safeParse(v).success) return { channel: "email", recipient: v.toLowerCase() };
  if (/^[+\d()\s.-]+$/.test(v) && v.replace(/\D/g, "").length >= 10) return { channel: "telefone", recipient: v };
  const url = /^https?:\/\//i.test(v) ? v : `https://${v}`;
  if (/^https?:\/\/[^\s/]+\.[a-z]{2,}(\/\S*)?$/i.test(url)) return { channel: "site", recipient: url };
  throw new ValidationError("Informe um e-mail, o endereço de uma página ou um telefone com DDD");
}

/** Ajuste de uma pessoa antes de aprovar. Canal novo vai também para o cadastro da empresa, se estava vazio. */
export async function editSalesMessage(tx: Tx, actor: Actor, id: string, raw: unknown) {
  assertCan(actor, "crm.edit");
  const input = editInput.parse(raw);
  const { m, c } = await getSalesMessage(tx, actor, id);
  const ch = parseRecipient(input.recipient);
  const [after] = await tx.update(salesMessages).set({ subject: ch.channel === "telefone" ? null : input.subject ?? null, body: input.body, ...ch, updatedAt: new Date() })
    .where(and(eq(salesMessages.id, id), eq(salesMessages.status, "pendente"))).returning();
  if (!after) throw new ConflictError("Só dá para editar uma mensagem que ainda espera aprovação");
  if (m.approvalId) await tx.update(approvals).set({ recipients: after.recipient ? [after.recipient] : null, summary: after.subject ? `Assunto: ${after.subject}` : after.reason }).where(eq(approvals.id, m.approvalId));
  const field = { email: "email", site: "website", telefone: "phone", sem_canal: null }[ch.channel] as "email" | "website" | "phone" | null;
  if (field && !c[field]) await tx.update(companies).set({ [field]: ch.recipient, updatedAt: new Date() }).where(eq(companies.id, c.id));
  await audit(tx, actor, "sales_message.edit", { entityType: "sales_message", entityId: id, before: { subject: m.subject, body: m.body, recipient: m.recipient }, after: { subject: after.subject, body: after.body, recipient: after.recipient } });
  return after;
}

/** Executada pela central de aprovações, na mesma transação da decisão. */
export async function applySalesDecision(tx: Tx, decider: Actor, messageId: string, approved: boolean, note: string | null) {
  const [m] = await tx.select().from(salesMessages).where(eq(salesMessages.id, messageId));
  if (!m || m.status !== "pendente") throw new ConflictError("Esta mensagem já foi decidida");
  if (!approved) {
    await tx.update(salesMessages).set({ status: "descartada", discardReason: note, updatedAt: new Date() }).where(eq(salesMessages.id, m.id));
    // Sem outra instrução, a empresa volta no próximo dia útil, com o motivo como correção para o agente.
    await tx.update(opportunities).set({ nextActionDate: addBusinessDays(todayISO(), 1), updatedAt: new Date() }).where(eq(opportunities.id, m.opportunityId));
    return { situacao: "descartada" };
  }
  if (m.channel === "sem_canal") throw new ValidationError("Falta o canal oficial desta empresa. Edite a mensagem e informe o e-mail, a página ou o telefone.");
  const [c] = await tx.select({ out: companies.contactOptOutAt }).from(companies).where(eq(companies.id, m.companyId));
  if (c.out) throw new ConflictError("A empresa pediu para não ser contatada");
  await tx.update(salesMessages).set({ status: "aprovada", approvedBy: decider.userId, approvedAt: new Date(), updatedAt: new Date() }).where(eq(salesMessages.id, m.id));
  return { situacao: "pronta para enviar" };
}

// ---------------------------------------------------------------------------
// Envio registrado, resposta e outros desfechos
// ---------------------------------------------------------------------------
async function setNext(tx: Tx, opportunityId: string, nextAction: string, nextActionDate: string | null) {
  await tx.update(opportunities).set({ nextAction, nextActionDate, updatedAt: new Date() }).where(eq(opportunities.id, opportunityId));
}

/** Registra que a mensagem aprovada saiu e agenda o retorno. */
export async function recordSent(tx: Tx, actor: Actor, id: string, via: "pessoa" | "outlook") {
  assertCan(actor, "crm.edit");
  const { m, o, stageKey } = await getSalesMessage(tx, actor, id);
  const now = new Date();
  const [sent] = await tx.update(salesMessages).set({ status: "enviada", sentAt: now, sentBy: actor.userId, sentVia: via, error: null, updatedAt: now })
    .where(and(eq(salesMessages.id, id), inArray(salesMessages.status, ["aprovada", "enviando"]))).returning();
  if (!sent) throw new ConflictError(m.status === "pendente" ? "Aprove a mensagem antes de registrar o envio" : "Esta mensagem não está pronta para envio");
  await addActivity(tx, actor, {
    companyId: m.companyId, opportunityId: o.id, type: m.channel === "telefone" ? "call" : "email",
    subject: `${KIND_LABEL[m.kind]} ${m.channel === "site" ? "pela página da empresa" : m.channel === "telefone" ? "por telefone" : "por e-mail"}${m.subject ? `: ${m.subject}` : ""}`.slice(0, 300), body: m.body.slice(0, 2000),
  });
  if (stageKey === "lead") await moveOpportunity(tx, actor, o.id, "primeiro_contato");
  await scheduleFollowUp(tx, o.id, m.kind === "resposta" || m.kind === "retomada" ? 1 : m.step);
  await audit(tx, actor, "sales_message.sent", { entityType: "sales_message", entityId: id, metadata: { via, channel: m.channel } });
  return sent;
}

async function scheduleFollowUp(tx: Tx, opportunityId: string, step: number) {
  const last = step >= MAX_UNANSWERED;
  await setNext(tx, opportunityId, last ? `Decidir: ${MAX_UNANSWERED} mensagens enviadas. Encerrar ou tentar outro caminho` : "Aguardar a resposta; o retorno fica pronto nesta data", addBusinessDays(todayISO(), FOLLOW_UP_DAYS[Math.min(step, MAX_UNANSWERED) - 1]));
}

/** Volta uma mensagem que não saiu para "pronta para enviar". */
export async function releaseSending(tx: Tx, actor: Actor, id: string) {
  assertCan(actor, "crm.edit");
  await getSalesMessage(tx, actor, id);
  const r = await tx.update(salesMessages).set({ status: "aprovada", error: null, updatedAt: new Date() }).where(and(eq(salesMessages.id, id), eq(salesMessages.status, "enviando"))).returning({ id: salesMessages.id });
  if (!r.length) throw new ConflictError("Esta mensagem não está em envio");
}

async function closeOpen(tx: Tx, actor: Actor, m: SalesMessage, reason: string) {
  await tx.update(salesMessages).set({ status: "descartada", discardReason: reason, updatedAt: new Date() }).where(and(eq(salesMessages.id, m.id), inArray(salesMessages.status, ["pendente", "aprovada"])));
  if (m.approvalId) await tx.update(approvals).set({ status: "cancelled", decidedBy: actor.userId, decidedAt: new Date(), decisionNote: reason }).where(and(eq(approvals.id, m.approvalId), eq(approvals.status, "pending")));
}

export const skipInput = z.object({
  motivo: z.enum(["reescrever", "adiar", "ja_falei", "nao_contatar"]),
  detalhe: z.preprocess(blank, z.string().trim().max(1000).nullish()),
});

/** Tira uma mensagem da fila, dizendo o que fazer com a empresa. */
export async function skipSalesMessage(tx: Tx, actor: Actor, id: string, raw: unknown) {
  assertCan(actor, "crm.edit");
  const i = skipInput.parse(raw);
  if (i.motivo === "reescrever" && !i.detalhe) throw new ValidationError("Diga o que precisa mudar na mensagem");
  const { m, o, stageKey } = await getSalesMessage(tx, actor, id);
  if (!["pendente", "aprovada"].includes(m.status)) throw new ConflictError("Esta mensagem não está mais na fila");
  const today = todayISO();
  if (i.motivo === "reescrever") {
    await closeOpen(tx, actor, m, i.detalhe!);
    await setNext(tx, o.id, o.nextAction ?? "Reescrever a mensagem", today);
  } else if (i.motivo === "adiar") {
    const until = addDaysISO(today, 30);
    await closeOpen(tx, actor, m, i.detalhe ?? "Adiada por 30 dias");
    await setNext(tx, o.id, "Retomar o contato", until);
  } else if (i.motivo === "ja_falei") {
    await closeOpen(tx, actor, m, "O contato já foi feito fora do sistema");
    await insertOutside(tx, actor, m, m.kind, m.step, i.detalhe);
    if (stageKey === "lead") await moveOpportunity(tx, actor, o.id, "primeiro_contato");
    await scheduleFollowUp(tx, o.id, m.step);
  } else {
    await closeOpen(tx, actor, m, "A empresa não deve ser contatada");
    await optOutCompany(tx, actor, m.companyId, i.detalhe ?? "Marcada pela equipe como não contatar");
  }
  await audit(tx, actor, "sales_message.skip", { entityType: "sales_message", entityId: id, metadata: { motivo: i.motivo, detalhe: i.detalhe ?? null } });
  return i.motivo;
}

/** Nenhuma mensagem de venda é preparada para a empresa daqui em diante; as oportunidades em prospecção são encerradas. */
export async function optOutCompany(tx: Tx, actor: Actor, companyId: string, reason: string) {
  assertCan(actor, "crm.edit");
  await tx.update(companies).set({ contactOptOutAt: new Date(), contactOptOutReason: reason, updatedAt: new Date() }).where(eq(companies.id, companyId));
  for (const m of await tx.select().from(salesMessages).where(and(eq(salesMessages.companyId, companyId), inArray(salesMessages.status, ["pendente", "aprovada"])))) await closeOpen(tx, actor, m, "A empresa não deve ser contatada");
  const open = await tx.select({ id: opportunities.id }).from(opportunities).innerJoin(pipelineStages, eq(pipelineStages.id, opportunities.stageId))
    .where(and(eq(opportunities.companyId, companyId), isNull(opportunities.deletedAt), inArray(pipelineStages.key, ["lead", "primeiro_contato"])));
  for (const o of open) await moveOpportunity(tx, actor, o.id, "perdido", { lostReason: reason });
  await audit(tx, actor, "company.contact_opt_out", { entityType: "company", entityId: companyId, metadata: { reason } });
}

export const replyInput = z.object({
  texto: z.preprocess(blank, z.string().trim().max(6000).nullish()),
  resultado: z.preprocess(blank, z.enum(["interessada", "reuniao", "mais_tarde", "sem_interesse", "nao_contatar"]).nullish()),
  data: z.preprocess(blank, z.string().regex(/^\d{4}-\d{2}-\d{2}$/, "Data inválida").nullish()),
});

/**
 * Registra a resposta da empresa e move o funil. Sem resultado (resposta achada na caixa de entrada) conta como
 * resposta a tratar. Devolve se o agente deve preparar um rascunho de resposta.
 */
export async function recordReply(tx: Tx, actor: Actor, id: string, raw: unknown, at = new Date()): Promise<{ draftReply: boolean; asksAi: boolean }> {
  assertCan(actor, "crm.edit");
  const i = replyInput.parse(raw);
  if (i.resultado === "mais_tarde" && !i.data) throw new ValidationError("Informe quando a empresa pediu para retomar");
  const { m, o, c, stageKey } = await getSalesMessage(tx, actor, id);
  if (m.status !== "enviada") throw new ConflictError("Só uma mensagem enviada pode receber resposta");
  await tx.update(salesMessages).set({ repliedAt: m.repliedAt ?? at, replyText: i.texto ?? m.replyText, replyOutcome: i.resultado ?? m.replyOutcome, updatedAt: new Date() }).where(eq(salesMessages.id, id));
  if (i.texto && i.texto !== m.replyText) await addActivity(tx, actor, { companyId: m.companyId, opportunityId: o.id, type: m.channel === "telefone" ? "call" : "email", subject: "Resposta da empresa", body: i.texto.slice(0, 2000), occurredAt: at });
  // A conversa mudou: um rascunho que ainda esperava envio deixou de fazer sentido (classificar a mesma resposta não muda nada).
  const sameReply = !!m.repliedAt && (!i.texto || i.texto === m.replyText) && (!i.resultado || i.resultado === "interessada");
  if (!sameReply) for (const other of await tx.select().from(salesMessages).where(and(eq(salesMessages.opportunityId, o.id), inArray(salesMessages.status, ["pendente", "aprovada"])))) await closeOpen(tx, actor, other, "A empresa respondeu antes do envio");

  const today = todayISO();
  const early = ["lead", "primeiro_contato"].includes(stageKey);
  const asksAi = asksIfAi(i.texto ?? m.replyText);
  let draftReply = false;
  switch (i.resultado) {
    case "sem_interesse":
      await moveOpportunity(tx, actor, o.id, "perdido", { lostReason: i.texto?.slice(0, 300) || "Sem interesse" });
      break;
    case "nao_contatar":
      await optOutCompany(tx, actor, c.id, "Pediu para não receber contato");
      if (!early) await moveOpportunity(tx, actor, o.id, "perdido", { lostReason: "Pediu para não receber contato" });
      break;
    case "reuniao":
      if (early || stageKey === "em_negociacao") await moveOpportunity(tx, actor, o.id, "reuniao_agendada");
      await setNext(tx, o.id, i.data ? "Fazer a reunião" : "Confirmar data e hora da reunião", i.data ?? today);
      break;
    case "mais_tarde":
      await setNext(tx, o.id, "Retomar: pediu para falar nesta data", i.data!);
      break;
    default:
      if (early) await moveOpportunity(tx, actor, o.id, "em_negociacao");
      await setNext(tx, o.id, asksAi ? "Responder pessoalmente: a pessoa perguntou se fala com uma IA" : "Responder à empresa", today);
      draftReply = !asksAi && !!(i.texto ?? m.replyText) && !sameReply;
  }
  await audit(tx, actor, "sales_message.reply", { entityType: "sales_message", entityId: id, metadata: { resultado: i.resultado ?? null, automatico: !i.resultado } });
  return { draftReply, asksAi };
}

/** Uma pessoa já respondeu à empresa por fora: o sistema para de cobrar a resposta e volta a acompanhar. */
export async function markAnswered(tx: Tx, actor: Actor, id: string, raw?: unknown) {
  assertCan(actor, "crm.edit");
  const detail = z.preprocess(blank, z.string().trim().max(1000).nullish()).parse(raw ?? null);
  const { m, o } = await getSalesMessage(tx, actor, id);
  if (m.status !== "enviada" || !m.repliedAt) throw new ConflictError("Esta empresa ainda não respondeu");
  await insertOutside(tx, actor, m, "resposta", 1, detail);
  await scheduleFollowUp(tx, o.id, 1);
}

async function insertOutside(tx: Tx, actor: Actor, m: SalesMessage, kind: Kind, step: number, detail: string | null | undefined) {
  await tx.insert(salesMessages).values({
    opportunityId: m.opportunityId, companyId: m.companyId, kind, step, channel: m.channel, recipient: m.recipient, status: "enviada",
    body: detail ?? "Contato feito fora do sistema.", reason: "Registrado por uma pessoa", sentAt: new Date(), sentBy: actor.userId, sentVia: "fora",
  });
  await addActivity(tx, actor, { companyId: m.companyId, opportunityId: m.opportunityId, type: "note", subject: "Contato feito fora do sistema", body: detail });
}

// ---------------------------------------------------------------------------
// Tela e resumo
// ---------------------------------------------------------------------------
export async function salesDesk(tx: Tx, actor: Actor) {
  assertCan(actor, "crm.view");
  const mine = can(actor, "crm.view_all") ? undefined : eq(opportunities.ownerId, actor.userId!);
  const base = () => tx.select({ m: salesMessages, company: companies.name, city: companies.city, segment: companies.segment, title: opportunities.title, stage: pipelineStages.name, stageKey: pipelineStages.key, nextActionDate: opportunities.nextActionDate })
    .from(salesMessages).innerJoin(companies, eq(companies.id, salesMessages.companyId)).innerJoin(opportunities, eq(opportunities.id, salesMessages.opportunityId))
    .innerJoin(pipelineStages, eq(pipelineStages.id, opportunities.stageId));
  const open = await base().where(and(inArray(salesMessages.status, OPEN), isNull(opportunities.deletedAt), mine)).orderBy(sql`case ${salesMessages.kind} when 'resposta' then 0 when 'retorno' then 1 when 'retomada' then 2 else 3 end`, asc(salesMessages.createdAt));
  // Última mensagem enviada de cada oportunidade aberta: quem espera resposta, quem respondeu e quem chegou ao limite.
  const lastSent = await base().where(and(eq(salesMessages.status, "enviada"), isNull(opportunities.deletedAt), eq(pipelineStages.kind, "open"), mine,
    sql`not exists (select 1 from sales_messages n where n.opportunity_id = ${salesMessages.opportunityId} and n.status = 'enviada' and n.sent_at > ${salesMessages.sentAt})`)).orderBy(desc(salesMessages.sentAt)).limit(100);
  const notes = open.length ? await tx.select({ id: activities.opportunityId, body: activities.body }).from(activities)
    .where(and(inArray(activities.opportunityId, open.map((r) => r.m.opportunityId)), eq(activities.subject, TRIGGER_NOTE))) : [];
  const withNote = open.map((r) => ({ ...r, note: notes.find((n) => n.id === r.m.opportunityId)?.body ?? null }));
  const isOpen = new Set(open.map((r) => r.m.opportunityId));
  const waiting = lastSent.filter((r) => !r.m.repliedAt);
  const replied = lastSent.filter((r) => r.m.repliedAt && !isOpen.has(r.m.opportunityId) && !HUMAN_STAGES.includes(r.stageKey) && !(r.m.replyOutcome === "mais_tarde" && (r.nextActionDate ?? "") > todayISO()));
  const [{ stock, noChannel }, target] = await Promise.all([pickToday(tx, { novas: 0, retornos: 0 }), weeklyTarget(tx)]);
  return { pending: withNote.filter((r) => r.m.status === "pendente"), ready: withNote.filter((r) => r.m.status !== "pendente"), waiting, replied, stock, noChannel: mine ? [] : noChannel, target };
}

/** Contagens entre duas datas (dias de São Paulo, fim inclusivo). */
export async function salesCounts(tx: Tx, fromISO: string, toISO: string) {
  const from = `${fromISO}T00:00:00-03:00`, to = `${addDaysISO(toISO, 1)}T00:00:00-03:00`;
  const between = (col: string) => sql.raw(`${col} >= '${from}' and ${col} < '${to}'`);
  const [r] = await tx.select({
    prepared: sql<number>`count(*) filter (where ${between("created_at")} and prepared_by_agent is not null)::int`,
    approved: sql<number>`count(*) filter (where ${between("approved_at")})::int`,
    sent: sql<number>`count(*) filter (where ${between("sent_at")})::int`,
    replies: sql<number>`count(*) filter (where ${between("replied_at")})::int`,
    meetings: sql<number>`count(*) filter (where ${between("replied_at")} and reply_outcome = 'reuniao')::int`,
    pending: sql<number>`count(*) filter (where status = 'pendente')::int`,
    ready: sql<number>`count(*) filter (where status in ('aprovada','enviando'))::int`,
  }).from(salesMessages);
  return r;
}
