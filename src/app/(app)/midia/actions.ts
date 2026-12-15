"use server";
import { revalidatePath } from "next/cache";
import { getDb } from "@/server/db/client";
import { formToObject, runAction, type ActionState } from "@/server/web/action";
import { cancelBooking, rotatePlayerToken, savePoint, saveScreen, setRestrictions } from "@/server/media/bookings";
import { requireId } from "@/server/modules/companies";

export async function saveScreenAction(id: string | null, _: ActionState, fd: FormData): Promise<ActionState> {
  return runAction(async (actor) => {
    const d = formToObject(fd);
    d.active = fd.get("active") === "on";
    const row = await saveScreen(getDb(), actor, id ? requireId(id, "tela") : null, d);
    revalidatePath("/midia");
    revalidatePath("/anuncie");
    return { ok: true, message: id ? "Tela atualizada." : "Tela cadastrada. Copie o link do player na lista.", data: { id: row.id } };
  });
}

export async function rotateTokenAction(id: string): Promise<ActionState> {
  return runAction(async (actor) => {
    await rotatePlayerToken(getDb(), actor, requireId(id, "tela"));
    revalidatePath(`/midia/telas/${id}`);
    return { ok: true, message: "Link novo gerado. Atualize o endereço no software da tela." };
  });
}

export async function savePointAction(id: string, _: ActionState, fd: FormData): Promise<ActionState> {
  return runAction(async (actor) => {
    const d = formToObject(fd);
    d.applyShoppingRestriction = fd.get("applyShoppingRestriction") === "on";
    d.active = fd.get("active") === "on";
    await savePoint(getDb(), actor, requireId(id, "ponto"), d);
    revalidatePath("/midia", "layout");
    revalidatePath("/anuncie");
    return { ok: true, message: "Ponto salvo." };
  });
}

export async function setRestrictionsAction(_: ActionState, fd: FormData): Promise<ActionState> {
  return runAction(async (actor) => {
    await getDb().transaction((tx) => setRestrictions(tx, actor, String(fd.get("lista") ?? "")));
    revalidatePath("/midia/regras");
    revalidatePath("/anuncie");
    return { ok: true, message: "Lista salva. Vale para as próximas verificações." };
  });
}

export async function cancelBookingAction(id: string, reason: string): Promise<ActionState> {
  return runAction(async (actor) => {
    await cancelBooking(getDb(), actor, requireId(id, "reserva"), reason);
    revalidatePath(`/midia/reservas/${id}`);
    revalidatePath("/midia");
  });
}
