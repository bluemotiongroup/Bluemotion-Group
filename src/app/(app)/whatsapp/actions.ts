"use server";
import { revalidatePath } from "next/cache";
import { getDb } from "@/server/db/client";
import { formToObject, runAction, type ActionState } from "@/server/web/action";
import { requireId } from "@/server/modules/companies";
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
