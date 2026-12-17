import Link from "next/link";
import { ExternalLink, ListChecks } from "lucide-react";
import { requirePage } from "@/server/web/session";
import { getDb } from "@/server/db/client";
import { can } from "@/server/auth/rbac";
import { listBookings, mediaOverview, salesStatus } from "@/server/media/bookings";
import { Badge, ButtonLink, Notice, PageHeader, Panel, Stat, Table, td, th } from "@/components/ui";
import { formatBRL, formatDate } from "@/lib/format";
import { ScreenForm } from "./ScreenForm";
import { CopyLink } from "./CopyLink";
import { BOOKING_STATUS } from "./labels";

export const metadata = { title: "Mídia LED" };

export default async function MediaPage() {
  const actor = await requirePage("media.view");
  const db = getDb();
  const [o, status, bookings] = await Promise.all([mediaOverview(db, actor), salesStatus(db), listBookings(db, actor, { limit: 30 })]);
  const manage = can(actor, "media.manage");
  const base = (process.env.APP_URL || "").replace(/\/$/, "");
  return (
    <div className="space-y-6">
      <PageHeader title="Mídia LED" subtitle="Venda automática: o anunciante reserva, a arte é verificada, o Asaas cobra e a tela exibe — sem aprovação manual."
        actions={<>
          {manage && <ButtonLink variant="ghost" href="/midia/regras"><ListChecks size={15} />Regras de conteúdo</ButtonLink>}
          <ButtonLink variant="secondary" href="/anuncie" target="_blank"><ExternalLink size={15} />Página pública</ButtonLink>
        </>} />

      {status.open
        ? <Notice tone="done"><b>Vendas abertas.</b> {status.sellableScreens} tela(s) à venda em {base}/anuncie</Notice>
        : <Notice tone="pending"><b>Vendas fechadas:</b> {status.reasons.join("; ")}. A página pública mostra as telas, mas só aceita reservas quando tudo estiver pronto.</Notice>}

      <Panel>
        <div className="grid gap-5 sm:grid-cols-3 lg:grid-cols-6">
          <Stat label="Recebido no mês" value={formatBRL(o.revenueMonthCents)} tone={o.revenueMonthCents > 0 ? "done" : undefined} />
          <Stat label="Recebido no total" value={formatBRL(o.revenueTotalCents)} note={`${o.paidCount} reserva(s) paga(s)`} />
          <Stat label="Em análise" value={o.pipeline.review} />
          <Stat label="Aguardando pagamento" value={o.pipeline.waiting} />
          <Stat label="Recusadas" value={o.pipeline.rejected} note="sem cobrança" />
          <Stat label="Telas" value={o.screens.length} note={`${o.screens.filter((s) => s.online).length} conectada(s) agora`} />
        </div>
      </Panel>

      <Panel title="Telas" padded={false}>
        {o.screens.length === 0 ? <p className="px-5 py-4 text-sm text-ink-2">Nenhuma tela cadastrada. Cadastre abaixo cada tela de LED com tamanho, ciclo e preço por semana.</p> : (
          <Table>
            <thead><tr><th className={th}>Tela</th><th className={th}>Tamanho</th><th className={th}>Preço/semana</th><th className={th}>Vagas hoje</th><th className={th}>Situação</th><th className={th}>Player</th></tr></thead>
            <tbody>{o.screens.map((s) => (
              <tr key={s.id}>
                <td className={td}>{manage ? <Link href={`/midia/telas/${s.id}`} className="font-semibold text-motion-dark">{s.name}</Link> : <b>{s.name}</b>}<span className="block text-xs text-ink-3">{s.pointName} · {s.placement}</span></td>
                <td className={td}>{s.widthPx}×{s.heightPx}<span className="block text-xs text-ink-3">{s.slotSeconds} s a cada {s.loopSeconds} s</span></td>
                <td className={td}>{s.weeklyPriceCents !== null ? formatBRL(s.weeklyPriceCents) : <Badge tone="pending">Sem preço</Badge>}</td>
                <td className={td}><span className="tabular">{s.usedToday} de {s.capacity}</span></td>
                <td className={td}>{!s.active ? <Badge>Inativa</Badge> : s.online ? <Badge tone="done">Conectada</Badge> : s.lastSeenAt ? <Badge tone="rec">Sem sinal desde {formatDate(s.lastSeenAt, { day: "2-digit", month: "2-digit", hour: "2-digit", minute: "2-digit" })}</Badge> : <Badge tone="pending">Nunca conectou</Badge>}</td>
                <td className={td}>{manage ? <CopyLink url={`${base}/tela/${s.playerToken}`} /> : "—"}</td>
              </tr>
            ))}</tbody>
          </Table>
        )}
      </Panel>

      {manage && (
        <Panel title="Cadastrar tela">
          <ScreenForm points={o.points.map((p) => ({ id: p.id, name: p.name }))} />
          <p className="mt-3 text-xs text-ink-3">Depois de cadastrar, copie o link do player e coloque como página web, em tela cheia, no software que controla a tela (NovaStar, Colorlight, Xibo ou outro). Uma vez só; a programação atualiza sozinha.</p>
        </Panel>
      )}

      <Panel title="Reservas recentes" padded={false}>
        {bookings.length === 0 ? <p className="px-5 py-4 text-sm text-ink-2">Nenhuma reserva ainda.</p> : (
          <Table>
            <thead><tr><th className={th}>#</th><th className={th}>Anunciante</th><th className={th}>Período</th><th className={th}>Valor</th><th className={th}>Situação</th></tr></thead>
            <tbody>{bookings.map((b) => (
              <tr key={b.id}>
                <td className={td}><Link href={`/midia/reservas/${b.id}`} className="font-semibold text-motion-dark">#{b.number}</Link></td>
                <td className={td}>{b.advertiserName}<span className="block text-xs text-ink-3">{b.category}</span></td>
                <td className={td}>{formatDate(b.startDate)} a {formatDate(b.endDate)}</td>
                <td className={td}><span className="tabular">{formatBRL(b.totalCents)}</span></td>
                <td className={td}><Badge tone={BOOKING_STATUS[b.status].tone}>{BOOKING_STATUS[b.status].label}</Badge></td>
              </tr>
            ))}</tbody>
          </Table>
        )}
      </Panel>
    </div>
  );
}
