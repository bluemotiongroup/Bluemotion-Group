import Link from "next/link";
import { requirePage } from "@/server/web/session";
import { getDb } from "@/server/db/client";
import { can } from "@/server/auth/rbac";
import { conversationDetail } from "@/server/whatsapp/conversations";
import { requireId } from "@/server/modules/companies";
import { ActionButton } from "@/components/forms";
import { Badge, KeyValues, Notice, PageHeader, Panel, cx } from "@/components/ui";
import { formatDateTime } from "@/lib/format";
import { optOutAction, releaseAction, takeOverAction } from "../actions";
import { AUTHOR, CONSENT, STATUS } from "../labels";
import { AutoRefresh, ReplyForm } from "../forms";

export const metadata = { title: "Conversa no WhatsApp" };

export default async function ConversationPage({ params }: { params: Promise<{ id: string }> }) {
  const actor = await requirePage("whatsapp.view");
  const { id } = await params;
  const { contact: c, messages } = await conversationDetail(getDb(), actor, requireId(id, "conversa"));
  const reply = can(actor, "whatsapp.reply");
  const windowEnds = c.lastInboundAt ? new Date(c.lastInboundAt.getTime() + 24 * 3_600_000) : null;
  return (
    <div className="space-y-6">
      <AutoRefresh seconds={10} />
      <PageHeader title={c.display} subtitle={<><Link href="/whatsapp" className="hover:text-ink">WhatsApp</Link> · +{c.waId}</>}
        actions={reply ? <>
          {c.mode === "agente"
            ? <ActionButton action={takeOverAction.bind(null, c.id)}>Assumir conversa</ActionButton>
            : <ActionButton action={releaseAction.bind(null, c.id)} confirm="Devolver ao agente? Ele volta a responder sozinho.">Devolver ao agente</ActionButton>}
          {c.consent !== "recusado" && <ActionButton variant="ghost" action={optOutAction.bind(null, c.id)} confirm="Registrar que esta pessoa não quer receber mensagens da Bluemotion?">Não quer mensagens</ActionButton>}
        </> : undefined} />

      {c.mode === "humano" && (c.autoResumeAt
        ? <Notice tone="pending"><b>{c.handoffReason ?? "Respondida pela equipe fora do sistema"}.</b> O agente fica quieto até {formatDateTime(c.autoResumeAt)}; se a pessoa escrever depois disso, ele volta a responder.</Notice>
        : <Notice tone="pending"><b>Com a equipe:</b> {c.handoffReason ?? "assumida"}. O agente não responde até alguém devolver a conversa.</Notice>)}

      <div className="grid gap-6 lg:grid-cols-[1fr_320px]">
        <Panel title="Conversa">
          <ol className="space-y-3">
            {messages.length === 0 && <li className="text-sm text-ink-2">Sem mensagens.</li>}
            {messages.map((m) => (
              <li key={m.id} className={cx("max-w-[85%] rounded-lg px-3 py-2 text-sm", m.direction === "in" ? "bg-canvas" : "ml-auto bg-motion/10")}>
                <p className="whitespace-pre-wrap break-words">{m.body}</p>
                <p className="mt-1 text-[11px] text-ink-3">
                  {AUTHOR[m.author] ?? m.author} · {formatDateTime(m.createdAt)}{m.direction === "out" ? ` · ${STATUS[m.status] ?? m.status}` : ""}
                  {m.templateName ? ` · modelo ${m.templateName}` : ""}
                </p>
                {m.error && <p className="mt-1 text-[11px] font-medium text-rec">{m.error}</p>}
              </li>
            ))}
          </ol>
          <div className="mt-5 border-t border-line pt-4">
            {!reply ? <p className="text-sm text-ink-3">Você pode acompanhar, mas não responder.</p>
              : c.windowOpen ? <ReplyForm id={c.id} />
              : <p className="text-sm text-ink-2">A janela de 24 h fechou. Pelas regras do WhatsApp, a conversa reabre quando a pessoa escrever de novo{c.consent === "aceito" ? " ou pela retomada automática com modelo aprovado" : ""}.</p>}
          </div>
        </Panel>

        <Panel title="Situação">
          <KeyValues items={[
            { label: "Atendimento", value: c.mode === "agente" ? <Badge tone="motion">Agente</Badge> : <Badge tone="pending">Equipe</Badge> },
            { label: "Janela para responder", value: c.windowOpen && windowEnds ? `aberta até ${formatDateTime(windowEnds)}` : "fechada" },
            { label: "Mensagens da empresa", value: <><Badge tone={CONSENT[c.consent].tone}>{CONSENT[c.consent].label}</Badge>{c.consentSource && <span className="block text-xs text-ink-3">{c.consentSource}{c.consentAt ? ` · ${formatDateTime(c.consentAt)}` : ""}</span>}</> },
            { label: "Nome no WhatsApp", value: c.profileName ?? "—" },
            { label: "CRM", value: c.companyId ? <span className="flex flex-col gap-1"><Link href={`/clientes/${c.companyId}`} className="text-motion-dark">Ver cliente</Link>{c.opportunityId && <Link href={`/comercial/${c.opportunityId}`} className="text-motion-dark">Ver oportunidade</Link>}</span> : "ainda não é lead" },
            { label: "Retomadas enviadas", value: c.followupCount },
          ]} />
        </Panel>
      </div>
    </div>
  );
}
