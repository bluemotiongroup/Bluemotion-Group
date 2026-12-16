import { requirePage } from "@/server/web/session";
import { getDb } from "@/server/db/client";
import { getHeadquartersState } from "@/server/hq/state";
import { SedeView } from "./SedeView";

export const metadata = { title: "Sede digital" };
export const dynamic = "force-dynamic";

export default async function SedePage() {
  const actor = await requirePage("company.view");
  const state = await getHeadquartersState(getDb(), actor);
  return <SedeView initial={JSON.parse(JSON.stringify(state))} />;
}
