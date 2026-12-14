import { getDb } from "@/server/db/client";
import { getCurrentActor } from "@/server/web/session";
import { can } from "@/server/auth/rbac";
import { getCompanyState } from "@/server/agents/state";

export const dynamic = "force-dynamic";

/** Estado real da empresa para o escritório 3D (lido a cada poucos segundos). Exige a permissão company.view. */
export async function GET() {
  const actor = await getCurrentActor();
  if (!actor) return Response.json({ error: "Sessão expirada" }, { status: 401 });
  if (!can(actor, "company.view")) return Response.json({ error: "Sem permissão" }, { status: 403 });
  const state = await getCompanyState(getDb(), actor);
  return Response.json(state, { headers: { "Cache-Control": "no-store" } });
}
