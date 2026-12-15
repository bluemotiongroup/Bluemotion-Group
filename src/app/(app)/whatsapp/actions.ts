"use server";
import { revalidatePath } from "next/cache";
import { getDb } from "@/server/db/client";
import { formToObject, runAction, type ActionState } from "@/server/web/action";
import { requireId } from "@/server/modules/companies";
import { connectD360Webhook } from "@/server/whatsapp/cloud";
import { assertCan } from "@/server/auth/rbac";
import { audit } from "@/server/audit";
import { markOptOut, processContact, releaseToAgent, replyAsHuman, saveWaConfig, takeOver } from "@/server/whatsapp/conversations";

const refresh = (id?: string) => { revalidatePath("/whatsapp"); if (id) revalidatePath(`/whatsapp/${id}`); };

export async function replyAction(id: string, _: ActionState, fd: FormData): Promise<ActionState> {
  return runAction(async (actor) => {
    await replyAsHuman(getDb(), actor, requireId(id, "conversa"), String(fd.get("text") ?? ""));
    refresh(id);
    return { ok: true, message: "Enviada. A conversa fica com você até devolver ao agente." };
  });
}

export async function takeOverAction(id: string): Promise<ActionState> {
  return runAction(async (actor) => {
    await getDb().transaction((tx) => takeOver(tx, actor, requireId(id, "conversa")));
    refresh(id);
  });
}

export async function releaseAction(id: string): Promise<ActionState> {
  return runAction(async (actor) => {
    const db = getDb();
    await db.transaction((tx) => releaseToAgent(tx, actor, requireId(id, "conversa")));
    await processContact(db, id).catch(() => undefined); // se havia mensagem sem resposta, o agente responde agora
    refresh(id);
  });
}

export async function optOutAction(id: string): Promise<ActionState> {
  return runAction(async (actor) => {
    await getDb().transaction((tx) => markOptOut(tx, actor, requireId(id, "conversa")));
    refresh(id);
  });
}

export async function saveConfigAction(_: ActionState, fd: FormData): Promise<ActionState> {
  return runAction(async (actor) => {
    const d = formToObject(fd);
    await getDb().transaction((tx) => saveWaConfig(tx, actor, {
      ...d, autoReply: fd.get("autoReply") === "on", followupEnabled: fd.get("followupEnabled") === "on", useName: fd.get("useName") === "on",
    } as never));
    revalidatePath("/whatsapp", "layout");
    return { ok: true, message: "Configuração salva." };
  });
}

/** 360dialog: aponta o webhook do número para este sistema (com o cabeçalho secreto). */
export async function connectWebhookAction(): Promise<ActionState> {
  return runAction(async (actor) => {
    assertCan(actor, "whatsapp.manage");
    const base = (process.env.APP_URL || "").replace(/\/$/, "");
    if (!base.startsWith("https://")) return { ok: false, message: "APP_URL precisa ser o endereço https do sistema." };
    try { await connectD360Webhook(`${base}/api/whatsapp/webhook`); }
    catch (e) { return { ok: false, message: (e as Error).message }; }
    await audit(getDb(), actor, "whatsapp.webhook_connected", { entityType: "setting", entityId: "whatsapp.webhook" });
    return { ok: true, message: "Webhook conectado. Mande uma mensagem para o número e veja se ela aparece aqui." };
  });
}
