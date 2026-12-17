import Link from "next/link";
import { Settings } from "lucide-react";
import { requirePage } from "@/server/web/session";
import { getDb } from "@/server/db/client";
import { can } from "@/server/auth/rbac";
import { listConversations, whatsappOverview, whatsappStatus } from "@/server/whatsapp/conversations";
import { Badge, ButtonLink, Notice, PageHeader, Panel, Stat, Table, Tabs, td, th } from "@/components/ui";
import { formatBRL, formatDateTime } from "@/lib/format";
import { CONSENT, e4ToBRL } from "./labels";
import { AutoRefresh } from "./forms";

export const metadata = { title: "WhatsApp" };

export default async function WhatsAppPage({ searchParams }: { searchParams: Promise<{ f?: string }> }) {
  const actor = await requirePage("whatsapp.view");
  const { f } = await searchParams;
  const filter = f === "equipe" || f === "agente" ? f : "todas";
  const db = getDb();
  const [o, status, rows] = await Promise.all([whatsappOverview(db, actor), whatsappStatus(db), listConversations(db, actor, { filter })]);
  return (
    <div className="space-y-6">
      <AutoRefresh seconds={20} />
      <PageHeader title="WhatsApp" subtitle="O agente de atendimento responde quem escreve para a Bluemotion, registra os leads no CRM e chama a equipe quando precisa."
        actions={can(actor, "whatsapp.manage") ? <ButtonLink variant="secondary" href="/whatsapp/configuracoes"><Settings size={15} />Configurações</ButtonLink> : undefined} />

      {status.active
        ? <Notice tone="done"><b>Atendimento automático ligado.</b> {o.lastInboundAt ? `Última mensagem recebida em ${formatDateTime(o.lastInboundAt)}.` : "Nenhuma mensagem recebida ainda."}</Notice>
        : <Notice tone="pending"><b>Atendimento automático parado:</b> {status.reasons.join("; ")}.</Notice>}

      <Panel>
        <div className="grid gap-5 sm:grid-cols-3 lg:grid-cols-6">
          <Stat label="Pessoas no mês" value={o.contacts.people} note={`${o.messages.inbound} mensagem(ns) recebida(s)`} />
          <Stat label="Respostas do agente" value={o.messages.agent} note={`${o.messages.team} da equipe`} />
          <Stat label="Leads criados no mês" value={o.contacts.leads} tone={o.contacts.leads > 0 ? "done" : undefined} />
          <Stat label="Aguardando a equipe" value={o.contacts.waitingTeam} tone={o.contacts.waitingTeam > 0 ? "rec" : undefined} />
          <Stat label="Gasto estimado no mês" value={e4ToBRL(o.spendE4)} note={o.cfg.monthlyCapCents === null ? "sem teto" : `teto ${formatBRL(o.cfg.monthlyCapCents)}`} />
          <Stat label="Aceitaram mensagens" value={o.contacts.optIn} note={o.messages.failed ? `${o.messages.failed} envio(s) falharam` : undefined} />
        </div>
      </Panel>

      <Tabs current={filter} items={[
        { key: "todas", label: "Todas", href: "/whatsapp" },
        { key: "equipe", label: "Com a equipe", href: "/whatsapp?f=equipe" },
        { key: "agente", label: "Com o agente", href: "/whatsapp?f=agente" },
      ]} />

      <Panel padded={false}>
        {rows.length === 0 ? <p className="px-5 py-4 text-sm text-ink-2">Nenhuma conversa {filter === "todas" ? "ainda" : "neste filtro"}.</p> : (
          <Table>
            <thead><tr><th className={th}>Pessoa</th><th className={th}>Última mensagem</th><th className={th}>Atendimento</th><th className={th}>Permissão</th></tr></thead>
            <tbody>{rows.map((c) => (
              <tr key={c.id}>
                <td className={td}><Link href={`/whatsapp/${c.id}`} className="font-semibold text-motion-dark">{c.display}</Link><span className="block text-xs text-ink-3">+{c.waId}</span></td>
                <td className={td}><span className="line-clamp-2 max-w-md text-sm">{c.lastAuthor && c.lastAuthor !== "cliente" ? <span className="text-ink-3">Bluemotion: </span> : null}{c.lastBody}</span><span className="block text-xs text-ink-3">{formatDateTime(c.lastAt)}</span></td>
                <td className={td}>
                  {c.mode === "agente" ? <Badge tone="motion">Agente</Badge> : <Badge tone="pending">Equipe</Badge>}
                  {c.waiting && c.mode === "humano" && c.windowOpen && <Badge tone="rec" className="ml-1">Aguardando resposta</Badge>}
                </td>
                <td className={td}><Badge tone={CONSENT[c.consent].tone}>{CONSENT[c.consent].label}</Badge></td>
              </tr>
            ))}</tbody>
          </Table>
        )}
      </Panel>
    </div>
  );
}
