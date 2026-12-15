import { getDb } from "@/server/db/client";
import { recordPlays } from "@/server/media/bookings";
import { rateLimit } from "@/server/web/rate-limit";

export const dynamic = "force-dynamic";

/** Comprovante de exibição: o player envia, a cada minuto, quantas vezes exibiu cada anúncio. */
export async function POST(req: Request, { params }: { params: Promise<{ token: string }> }) {
  const token = (await params).token;
  if (!rateLimit(`plays:${token}`, 10, 60_000)) return Response.json({ error: "muitas requisições" }, { status: 429 });
  try {
    const body = (await req.json()) as { counts?: unknown };
    const n = await recordPlays(getDb(), token, body.counts ?? []);
    return Response.json({ recorded: n });
  } catch {
    return Response.json({ error: "dados inválidos" }, { status: 400 });
  }
}
