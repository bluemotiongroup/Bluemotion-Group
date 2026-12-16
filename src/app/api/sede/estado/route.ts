import { getDb } from "@/server/db/client";
import { getCurrentActor } from "@/server/web/session";
import { can } from "@/server/auth/rbac";
import { getHeadquartersState } from "@/server/hq/state";

export const dynamic = "force-dynamic";

/** Estado real da Sede Digital (agentes, mensagens e painéis das salas), lido a cada poucos segundos. Exige company.view. */
export async function GET() {
  const actor = await getCurrentActor();
  if (!actor) return Response.json({ error: "Sessão expirada" }, { status: 401 });
  if (!can(actor, "company.view")) return Response.json({ error: "Sem permissão" }, { status: 403 });
  const state = await getHeadquartersState(getDb(), actor);
  return Response.json(state, { headers: { "Cache-Control": "no-store" } });
}
