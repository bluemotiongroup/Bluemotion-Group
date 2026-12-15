import Link from "next/link";
import { asc } from "drizzle-orm";
import { requirePage } from "@/server/web/session";
import { getDb } from "@/server/db/client";
import { mediaPoints } from "@/server/db/schema";
import { getRestrictions } from "@/server/media/bookings";
import { GLOBAL_FORBIDDEN } from "@/server/media/rules";
import { PageHeader, Panel } from "@/components/ui";
import { PointForm, RestrictionsForm } from "./forms";

export const metadata = { title: "Regras de conteúdo" };

export default async function RulesPage() {
  await requirePage("media.manage");
  const db = getDb();
  const [list, points] = await Promise.all([getRestrictions(db), db.select().from(mediaPoints).orderBy(asc(mediaPoints.sort))]);
  return (
    <div className="space-y-6">
      <PageHeader title="Regras de conteúdo" subtitle={<><Link href="/midia" className="hover:text-ink">Mídia LED</Link> · aplicadas sozinhas, antes de qualquer cobrança</>} />
      <Panel title="Produtos e serviços vendidos nos shoppings (não podem ser anunciados)">
        <p className="mb-3 text-sm text-ink-2">Uma linha por item. Vale nos pontos com a restrição ligada, para todos os anunciantes, inclusive as lojas do shopping. A verificação automática recusa qualquer arte que divulgue algo desta lista.</p>
        <RestrictionsForm value={list.join("\n")} />
      </Panel>
      <Panel title="Proibido em qualquer tela (fixo)">
        <ul className="list-disc space-y-1 pl-5 text-sm text-ink-2">{GLOBAL_FORBIDDEN.map((r) => <li key={r}>{r}</li>)}</ul>
      </Panel>
      <Panel title="Pontos">
        <div className="space-y-6">{points.map((p) => <PointForm key={p.id} point={p} />)}</div>
      </Panel>
    </div>
  );
}
