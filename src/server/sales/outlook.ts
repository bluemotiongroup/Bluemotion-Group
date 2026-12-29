import { and, eq, gte, isNotNull, isNull } from "drizzle-orm";
import type { getDb } from "../db/client";
import { salesMessages } from "../db/schema";
import { actorForUser, assertCan, type Actor } from "../auth/rbac";
import { AppError, ConflictError, ValidationError } from "../errors";
import { getConnection, getMicrosoftAccessToken, msConfigured } from "../integrations/microsoft/oauth";
import { graph } from "../integrations/microsoft/graph";
import { notify } from "../modules/notifications";
import { logger } from "../logger";
import { SALES_PATH, getSalesMessage, recordReply, recordSent } from "./messages";
import { queueReplyDraft } from "./queue";

/**
 * Envio e leitura de respostas pelo Outlook de quem aprova. Só funciona depois que o Microsoft 365 for configurado e
 * a pessoa conectar a conta; sem isso, a tela abre o e-mail pronto no aparelho e a pessoa registra o envio.
 */
type DB = ReturnType<typeof getDb>;

export async function outlookReady(db: DB, userId: string): Promise<boolean> {
  return msConfigured() && (await getConnection(db, userId))?.status === "active";
}

const escapeHtml = (s: string) => s.replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" })[c]!);

/**
 * Envia uma mensagem já aprovada. A trava "enviando" é gravada antes da chamada: se o servidor cair no meio, a mensagem
 * fica marcada para conferência e nunca é reenviada sozinha.
 */
export async function sendByOutlook(db: DB, actor: Actor, id: string) {
  assertCan(actor, "email.send");
  const { m } = await getSalesMessage(db, actor, id);
  if (m.channel !== "email" || !m.recipient) throw new ValidationError("Esta mensagem não é um e-mail");
  const token = await getMicrosoftAccessToken(db, actor.userId!);
  const [locked] = await db.update(salesMessages).set({ status: "enviando", error: null, updatedAt: new Date() }).where(and(eq(salesMessages.id, id), eq(salesMessages.status, "aprovada"))).returning();
  if (!locked) throw new ConflictError("Só uma mensagem aprovada pode ser enviada");
  try {
    await graph.sendMail(token, { to: [locked.recipient!], subject: locked.subject ?? "Bluemotion", html: escapeHtml(locked.body).replace(/\n/g, "<br>") });
  } catch (e) {
    // Recusa clara do Outlook (4xx): nada saiu, volta para a fila. Qualquer outra falha é incerta: uma pessoa confere.
    const refused = e instanceof AppError && e.status === 400;
    await db.update(salesMessages).set({ status: refused ? "aprovada" : "enviando", error: (e as Error).message.slice(0, 500), updatedAt: new Date() }).where(eq(salesMessages.id, id));
    throw refused ? e : new AppError("O Outlook não confirmou o envio. Confira a pasta Itens enviados antes de tentar de novo.", "send_uncertain", 502);
  }
  return db.transaction((tx) => recordSent(tx, actor, id, "outlook"));
}

const AUTO_REPLY = /^(resposta autom[áa]tica|automatic reply|out of office|aus[êe]ncia|fora do escrit[óo]rio|auto:)/i;

/** Procura, na caixa de quem enviou, respostas dos endereços que receberam mensagens nos últimos 45 dias. */
export async function checkReplies(db: DB, limit = 40) {
  const result = { verificadas: 0, respostas: 0, motivo: null as string | null };
  if (!msConfigured()) return { ...result, motivo: "Microsoft 365 não configurado: registre as respostas em Vendas do dia" };
  const rows = await db.select().from(salesMessages).where(and(eq(salesMessages.status, "enviada"), eq(salesMessages.channel, "email"), isNull(salesMessages.repliedAt), isNotNull(salesMessages.sentBy), isNotNull(salesMessages.recipient),
    gte(salesMessages.sentAt, new Date(Date.now() - 45 * 86400_000)))).orderBy(salesMessages.sentAt);
  // Vale a mensagem mais recente para cada endereço.
  const latest = [...new Map(rows.map((m) => [m.recipient!.toLowerCase(), m])).values()].slice(-limit);
  const tokens = new Map<string, string | null>();
  for (const m of latest) {
    if (!tokens.has(m.sentBy!)) tokens.set(m.sentBy!, await getMicrosoftAccessToken(db, m.sentBy!).catch(() => null));
    const token = tokens.get(m.sentBy!);
    if (!token) continue;
    try {
      result.verificadas++;
      const found = (await graph.messagesFrom(token, m.recipient!, m.sentAt!)).find((x) => !AUTO_REPLY.test(x.subject));
      if (!found) continue;
      const actor = await actorForUser(db, m.sentBy!);
      const { draftReply, asksAi } = await db.transaction(async (tx) => {
        const r = await recordReply(tx, actor, m.id, { texto: found.text.slice(0, 6000) }, new Date(found.receivedAt));
        const { c } = await getSalesMessage(tx, actor, m.id);
        await notify(tx, { userId: m.sentBy!, kind: "sales_reply", title: `${c.name} respondeu`, body: r.asksAi ? "A pessoa perguntou se fala com uma IA. Responda pessoalmente." : "O rascunho da resposta fica pronto em Vendas do dia.", link: SALES_PATH, entityType: "opportunity", entityId: m.opportunityId, dedupeKey: `sales-reply:${m.id}` });
        return r;
      });
      result.respostas++;
      if (draftReply && !asksAi) await db.transaction((tx) => queueReplyDraft(tx, m.opportunityId));
    } catch (e) {
      logger.warn({ err: (e as Error).message, mensagem: m.id }, "não foi possível verificar respostas");
    }
  }
  return result;
}
