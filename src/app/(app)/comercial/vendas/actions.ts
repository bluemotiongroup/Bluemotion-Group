"use server";
import { revalidatePath } from "next/cache";
import { getDb } from "@/server/db/client";
import { runAction, formToObject, type ActionState } from "@/server/web/action";
import { requireId } from "@/server/modules/companies";
import { decideApproval } from "@/server/modules/approvals-decide";
import { ConflictError } from "@/server/errors";
import type { Actor } from "@/server/auth/rbac";
import { editSalesMessage, getSalesMessage, markAnswered, recordReply, recordSent, releaseSending, setWeeklyTarget, skipSalesMessage } from "@/server/sales/messages";
import { queueReplyDraft, queueToday } from "@/server/sales/queue";
import { sendByOutlook } from "@/server/sales/outlook";
import { assertCan } from "@/server/auth/rbac";

const mid = (id: string) => requireId(id, "mensagem");
const act = (fn: (actor: Actor) => Promise<ActionState | void>) => runAction(async (actor) => { const r = await fn(actor); revalidatePath("/", "layout"); return r; });

async function approve(actor: Actor, id: string) {
  const { m } = await getSalesMessage(getDb(), actor, id);
  if (!m.approvalId) throw new ConflictError("Mensagem sem pedido de aprovação");
  await decideApproval(getDb(), actor, m.approvalId, "approve");
}

export async function approveAction(id: string): Promise<ActionState> {
  return act(async (actor) => { await approve(actor, mid(id)); });
}

/** Com o Outlook conectado: a mesma decisão aprova e envia. */
export async function approveAndSendAction(id: string): Promise<ActionState> {
  return act(async (actor) => {
    assertCan(actor, "email.send");
    await approve(actor, mid(id));
    await sendByOutlook(getDb(), actor, mid(id)).catch((e) => { revalidatePath("/", "layout"); throw e; });
  });
}

export async function sendAction(id: string): Promise<ActionState> {
  return act(async (actor) => { await sendByOutlook(getDb(), actor, mid(id)); });
}

export async function sentAction(id: string): Promise<ActionState> {
  return act(async (actor) => { await getDb().transaction((tx) => recordSent(tx, actor, mid(id), "pessoa")); });
}

export async function notSentAction(id: string): Promise<ActionState> {
  return act(async (actor) => { await getDb().transaction((tx) => releaseSending(tx, actor, mid(id))); });
}

export async function editAction(id: string, _: ActionState, fd: FormData): Promise<ActionState> {
  return act(async (actor) => { await getDb().transaction((tx) => editSalesMessage(tx, actor, mid(id), formToObject(fd))); return { ok: true, message: "Mensagem salva." }; });
}

export async function skipAction(id: string, _: ActionState, fd: FormData): Promise<ActionState> {
  return act(async (actor) => {
    await getDb().transaction(async (tx) => {
      const { m } = await getSalesMessage(tx, actor, mid(id));
      if ((await skipSalesMessage(tx, actor, mid(id), formToObject(fd))) === "reescrever") await queueReplyDraft(tx, m.opportunityId);
    });
    return { ok: true };
  });
}

export async function replyAction(id: string, _: ActionState, fd: FormData): Promise<ActionState> {
  return act(async (actor) => {
    await getDb().transaction(async (tx) => {
      const { m } = await getSalesMessage(tx, actor, mid(id));
      const r = await recordReply(tx, actor, mid(id), formToObject(fd));
      if (r.draftReply) await queueReplyDraft(tx, m.opportunityId);
    });
    return { ok: true };
  });
}

export async function answeredAction(id: string, detail: string): Promise<ActionState> {
  return act(async (actor) => { await getDb().transaction((tx) => markAnswered(tx, actor, mid(id), detail)); });
}

/** Pede as mensagens de hoje agora, sem esperar as 8h. */
export async function prepareNowAction(): Promise<ActionState> {
  return act(async (actor) => {
    assertCan(actor, "company.manage");
    const r = await getDb().transaction((tx) => queueToday(tx));
    if ("skip" in r) return { ok: false, message: r.skip };
    return { ok: true, message: `O agente está escrevendo ${r.picks.length} mensagem(ns). Elas aparecem aqui em alguns minutos.` };
  });
}

export async function targetAction(value: string): Promise<ActionState> {
  return act(async (actor) => { await getDb().transaction((tx) => setWeeklyTarget(tx, actor, value)); });
}
