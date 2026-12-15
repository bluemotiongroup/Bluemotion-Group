import { getDb } from "@/server/db/client";
import { getCurrentActor } from "@/server/web/session";
import { can } from "@/server/auth/rbac";
import { creativeFor } from "@/server/media/bookings";

export const dynamic = "force-dynamic";

/** Arte de uma reserva: para o anunciante (token do pedido), para a tela que a exibe (token do player) ou para a equipe. */
export async function GET(req: Request, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  if (!/^[0-9a-f-]{36}$/i.test(id)) return new Response("Não encontrado", { status: 404 });
  const token = new URL(req.url).searchParams.get("t");
  const actor = token ? null : await getCurrentActor();
  const c = await creativeFor(getDb(), id, token, Boolean(actor && can(actor, "media.view")));
  if (!c) return new Response("Não encontrado", { status: 404 });
  return new Response(new Uint8Array(c.data), { headers: { "content-type": c.mime, "cache-control": "private, max-age=86400", "x-content-type-options": "nosniff" } });
}
