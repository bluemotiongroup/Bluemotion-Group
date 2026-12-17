import Link from "next/link";
import { notFound } from "next/navigation";
import { requirePage } from "@/server/web/session";
import { getDb } from "@/server/db/client";
import { can } from "@/server/auth/rbac";
import { bookingDetail } from "@/server/media/bookings";
import { Badge, KeyValues, PageHeader, Panel } from "@/components/ui";
import { ReasonButton } from "@/components/forms";
import { formatBRL, formatDate, formatDateTime } from "@/lib/format";
import { cancelBookingAction } from "../../actions";
import { BOOKING_STATUS } from "../../labels";

export const metadata = { title: "Reserva de mídia" };

const PHASE: Record<string, string> = { agendado: "Pago · aguardando início", no_ar: "No ar", encerrado: "Encerrado" };
const INVOICE: Record<string, string> = { agendada: "Agendada no Asaas", nao_configurada: "Não emitida: configuração fiscal pendente", erro: "Erro ao agendar (veja notificações)" };

export default async function BookingPage({ params }: { params: Promise<{ id: string }> }) {
  const actor = await requirePage("media.view");
  const { id } = await params;
  if (!/^[0-9a-f-]{36}$/i.test(id)) notFound();
  const v = await bookingDetail(getDb(), actor, id);
  const { booking: b, screens, plays, phase, review } = v;
  const st = BOOKING_STATUS[b.status];
  const total = plays.reduce((a, p) => a + p.plays, 0);
  return (
    <div className="space-y-6">
      <PageHeader title={`Reserva #${b.number} · ${b.advertiserName}`} subtitle={<><Link href="/midia" className="hover:text-ink">Mídia LED</Link> · <Badge tone={st.tone}>{PHASE[phase] ?? st.label}</Badge></>}
        actions={can(actor, "media.manage") && ["em_analise", "aguardando_pagamento"].includes(b.status)
          ? <ReasonButton action={cancelBookingAction.bind(null, b.id)} title="Cancelar reserva" fieldLabel="Motivo" variant="danger">Cancelar reserva</ReasonButton> : undefined} />
      <div className="grid gap-6 lg:grid-cols-[minmax(0,1.4fr)_minmax(0,1fr)]">
        <Panel title="Reserva">
          <KeyValues items={[
            { label: "Anunciante", value: `${b.advertiserName} · ${b.advertiserDoc.length === 14 ? "CNPJ" : "CPF"} ${b.advertiserDoc}` },
            { label: "Contato", value: `${b.advertiserEmail}${b.advertiserPhone ? ` · ${b.advertiserPhone}` : ""}` },
            { label: "Categoria", value: b.category },
            { label: "O que divulga", value: b.adDescription },
            { label: "Período", value: `${formatDate(b.startDate)} a ${formatDate(b.endDate)} (${b.weeks} semana(s))` },
            { label: "Telas", value: screens.map((s) => `${s.name} (${s.point})`).join("; ") },
            { label: "Valor", value: formatBRL(b.totalCents) },
            { label: "Pago", value: b.paidAt ? `${formatBRL(b.paidCents)} em ${formatDateTime(b.paidAt)}` : null },
            { label: "Cobrança no Asaas", value: b.asaasPaymentId ? <a href={b.invoiceUrl ?? "#"} target="_blank" rel="noopener noreferrer" className="text-motion-dark underline">{b.asaasPaymentId}</a> : null },
            { label: "Nota fiscal", value: b.invoiceStatus ? INVOICE[b.invoiceStatus] ?? b.invoiceStatus : null },
            { label: "Cliente no CRM", value: b.companyId ? <Link href={`/clientes/${b.companyId}`} className="text-motion-dark underline">abrir ficha</Link> : null },
            { label: "Termos aceitos", value: `versão ${b.termsVersion} em ${formatDateTime(b.acceptedTermsAt)}` },
          ]} />
        </Panel>
        <div className="space-y-6">
          <Panel title="Arte">
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img src={`/api/midia/arte/${b.id}`} alt="Arte do anúncio" className="w-full rounded border border-line bg-black object-contain" />
          </Panel>
          <Panel title="Verificação automática">
            {!review ? <p className="text-sm text-ink-2">Ainda não analisada{b.reviewAttempts ? ` (${b.reviewAttempts} tentativa(s) sem resposta da IA)` : ""}.</p> : (
              <div className="text-sm">
                <p><Badge tone={review.decisao === "aprovado" ? "done" : "rec"}>{review.decisao === "aprovado" ? "Aprovado" : "Recusado"}</Badge>{b.reviewedAt && <span className="ml-2 text-ink-3">{formatDateTime(b.reviewedAt)}</span>}</p>
                {review.o_que_anuncia && <p className="mt-2">Anuncia: {review.o_que_anuncia}</p>}
                {review.motivos?.length > 0 && <ul className="mt-2 list-disc pl-5">{review.motivos.map((m) => <li key={m}>{m}</li>)}</ul>}
                {review.regra && <p className="mt-2 text-ink-3">Regra: {review.regra}</p>}
              </div>
            )}
          </Panel>
          <Panel title={`Exibições registradas: ${total.toLocaleString("pt-BR")}`}>
            {plays.length === 0 ? <p className="text-sm text-ink-2">Nenhuma ainda.</p> : (
              <ul className="space-y-1 text-sm">{plays.map((p) => <li key={`${p.screenId}${p.day}`} className="flex justify-between"><span>{formatDate(p.day)} · {screens.find((s) => s.id === p.screenId)?.name}</span><span className="tabular">{p.plays}</span></li>)}</ul>
            )}
          </Panel>
        </div>
      </div>
    </div>
  );
}
