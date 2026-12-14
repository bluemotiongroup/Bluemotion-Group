import Link from "next/link";
import { requirePage } from "@/server/web/session";
import { getDb } from "@/server/db/client";
import { getCompanyState } from "@/server/agents/state";
import { PageHeader } from "@/components/ui";
import { OfficeView } from "./OfficeView";

export const metadata = { title: "Escritório 3D" };
export const dynamic = "force-dynamic";

export default async function OfficePage() {
  const actor = await requirePage("company.view");
  const state = await getCompanyState(getDb(), actor);
  return (
    <>
      <PageHeader title="Escritório 3D" subtitle={<>A Bluemotion funcionando: cada sala é um departamento e cada personagem, um agente, no estado registrado agora. <Link className="underline" href="/empresa">Ver em lista</Link></>} />
      <OfficeView initial={JSON.parse(JSON.stringify(state))} />
    </>
  );
}
