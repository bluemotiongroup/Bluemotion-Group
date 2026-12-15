import { getDb } from "@/server/db/client";
import { playerSchedule } from "@/server/media/bookings";

export const dynamic = "force-dynamic";

/** Programação atual da tela (anúncios pagos no ar hoje). Também marca a tela como conectada. */
export async function GET(_req: Request, { params }: { params: Promise<{ token: string }> }) {
  const s = await playerSchedule(getDb(), (await params).token);
  if (!s) return Response.json({ error: "Tela não encontrada ou desativada" }, { status: 404 });
  return Response.json(s, { headers: { "cache-control": "no-store" } });
}
