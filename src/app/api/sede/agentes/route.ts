import { getDb } from "@/server/db/client";
import { getCurrentActor } from "@/server/web/session";
import { can } from "@/server/auth/rbac";
import { getAgentPresence } from "@/server/agents/state";

export const dynamic = "force-dynamic";

/** Presença dos agentes (estado e tarefa atual de cada um), lida pelo menu e pela faixa da sala em todas as telas. */
export async function GET() {
  const actor = await getCurrentActor();
  if (!actor) return Response.json({ error: "Sessão expirada" }, { status: 401 });
  if (!can(actor, "company.view")) return Response.json({ error: "Sem permissão" }, { status: 403 });
  return Response.json(await getAgentPresence(getDb(), actor), { headers: { "Cache-Control": "no-store" } });
}
