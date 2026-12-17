import Link from "next/link";
import { eq } from "drizzle-orm";
import { notFound } from "next/navigation";
import { requirePage } from "@/server/web/session";
import { getDb } from "@/server/db/client";
import { mediaPoints, mediaScreens } from "@/server/db/schema";
import { PageHeader, Panel } from "@/components/ui";
import { ActionButton } from "@/components/forms";
import { ScreenForm } from "../../ScreenForm";
import { CopyLink } from "../../CopyLink";
import { rotateTokenAction } from "../../actions";

export const metadata = { title: "Tela de LED" };

export default async function ScreenPage({ params }: { params: Promise<{ id: string }> }) {
  await requirePage("media.manage");
  const { id } = await params;
  if (!/^[0-9a-f-]{36}$/i.test(id)) notFound();
  const db = getDb();
  const [s] = await db.select().from(mediaScreens).where(eq(mediaScreens.id, id));
  if (!s) notFound();
  const points = await db.select({ id: mediaPoints.id, name: mediaPoints.name }).from(mediaPoints);
  const url = `${(process.env.APP_URL || "").replace(/\/$/, "")}/tela/${s.playerToken}`;
  return (
    <div className="space-y-6">
      <PageHeader title={s.name} subtitle={<><Link href="/midia" className="hover:text-ink">Mídia LED</Link> · editar tela</>} />
      <Panel title="Dados e preço"><ScreenForm points={points} screen={s} /></Panel>
      <Panel title="Player">
        <p className="break-all text-sm"><code>{url}</code></p>
        <div className="mt-3 flex flex-wrap items-center gap-4">
          <CopyLink url={url} />
          <a href={`/tela/${s.playerToken}`} target="_blank" className="text-[13px] font-semibold text-motion-dark underline">Abrir player</a>
          <ActionButton action={rotateTokenAction.bind(null, s.id)} confirm="Gerar um link novo? O link atual para de funcionar e precisa ser trocado no software da tela.">Gerar link novo</ActionButton>
        </div>
      </Panel>
    </div>
  );
}
