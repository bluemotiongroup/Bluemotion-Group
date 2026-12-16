import { redirect } from "next/navigation";
import { requireActor } from "@/server/web/session";
import { can } from "@/server/auth/rbac";
import { getDb } from "@/server/db/client";
import { getHeadquartersState } from "@/server/hq/state";
import { DEPARTMENTS } from "@/lib/agency";
import { ZONE_BY_KEY, type ZoneKey } from "@/lib/hq-layout";
import { SedeView } from "./sede/SedeView";

export const metadata = { title: "Sede" };
export const dynamic = "force-dynamic";

function greeting() {
  const h = Number(new Intl.DateTimeFormat("pt-BR", { hour: "numeric", hour12: false, timeZone: "America/Sao_Paulo" }).format(new Date()));
  return h < 12 ? "Bom dia" : h < 18 ? "Boa tarde" : "Boa noite";
}

/**
 * A página inicial é a própria sede: você entra pela recepção e vê a empresa funcionando.
 * Quem não tem acesso à visão da empresa vai direto para o primeiro módulo que pode usar.
 */
export default async function Home({ searchParams }: { searchParams: Promise<{ sala?: string; caminhar?: string; experiencia?: string }> }) {
  const actor = await requireActor();
  if (!can(actor, "company.view")) {
    const first = DEPARTMENTS.flatMap((d) => d.modules).find((m) => m.href !== "/" && m.perm && can(actor, m.perm));
    redirect(first?.href ?? "/notificacoes");
  }
  const sp = await searchParams;
  const sala = sp.sala && ZONE_BY_KEY.has(sp.sala as ZoneKey) ? (sp.sala as ZoneKey) : null;
  const state = await getHeadquartersState(getDb(), actor);
  // Telas que a pessoa pode abrir (a Bluemotion Experience só atravessa telas permitidas a quem assiste)
  const allowed = DEPARTMENTS.flatMap((d) => d.modules).filter((m) => !m.perm || can(actor, m.perm)).map((m) => m.href.split("?")[0]);
  return <SedeView initial={JSON.parse(JSON.stringify(state))} greeting={`${greeting()}, ${actor.name.split(" ")[0]}.`} focus={sala} walk={!!sala && sp.caminhar === "1"} allowed={allowed} experience={sp.experiencia === "1"} />;
}
