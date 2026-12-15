"use server";
import { getDb } from "@/server/db/client";
import { clientIp } from "@/server/web/session";
import { rateLimit } from "@/server/web/rate-limit";
import { createBooking, reviewBooking } from "@/server/media/bookings";
import { errorMessage } from "@/server/errors";
import { logger } from "@/server/logger";

export type BookingState = { ok: boolean; message?: string; token?: string } | null;

/** Recebe a reserva da página pública. A análise da arte começa em seguida, sem esperar ninguém. */
export async function createBookingAction(fd: FormData): Promise<BookingState> {
  try {
    const ip = await clientIp();
    if (!rateLimit(`anuncie:${ip ?? "?"}`, 6, 60 * 60_000)) return { ok: false, message: "Muitas reservas seguidas deste endereço. Tente de novo em uma hora." };
    const file = fd.get("arte");
    if (!(file instanceof File) || !file.size) return { ok: false, message: "Envie a arte do anúncio." };
    const raw = {
      screenIds: fd.getAll("screenIds").map(String), startDate: String(fd.get("startDate") ?? ""), weeks: String(fd.get("weeks") ?? "1"),
      advertiserName: String(fd.get("advertiserName") ?? ""), doc: String(fd.get("doc") ?? ""), email: String(fd.get("email") ?? ""), phone: String(fd.get("phone") ?? ""),
      category: String(fd.get("category") ?? ""), adDescription: String(fd.get("adDescription") ?? ""), acceptTerms: fd.get("acceptTerms") === "on",
    };
    const db = getDb();
    const b = await createBooking(db, raw, { bytes: new Uint8Array(await file.arrayBuffer()) }, { ip });
    void reviewBooking(db, b.id).catch((e) => logger.warn({ err: (e as Error).message }, "análise imediata falhou; o worker tenta de novo"));
    return { ok: true, token: b.publicToken };
  } catch (e) {
    return { ok: false, message: errorMessage(e) };
  }
}
