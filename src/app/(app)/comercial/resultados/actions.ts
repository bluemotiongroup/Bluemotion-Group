"use server";
import { revalidatePath } from "next/cache";
import { getDb } from "@/server/db/client";
import { formToObject, runAction, type ActionState } from "@/server/web/action";
import { setGoals } from "@/server/modules/commercial-results";

export async function setGoalsAction(month: string, _: ActionState, fd: FormData): Promise<ActionState> {
  return runAction(async (actor) => {
    await getDb().transaction((tx) => setGoals(tx, actor, month, formToObject(fd)));
    revalidatePath("/comercial/resultados");
    return { ok: true, message: "Metas do mês salvas." };
  });
}
