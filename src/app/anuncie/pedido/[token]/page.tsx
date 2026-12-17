import Link from "next/link";
import { notFound } from "next/navigation";
import { getDb } from "@/server/db/client";
import { bookingByToken } from "@/server/media/bookings";
import { formatBRL, formatDate } from "@/lib/format";
import { AutoRefresh } from "./AutoRefresh";

export const dynamic = "force-dynamic";
export const metadata = { title: "Seu anúncio", robots: { index: false, follow: false } };

const PHASE: Record<string, { label: string; text: string }> = {
  em_analise: { label: "Verificando a arte", text: "Estamos conferindo a arte com as regras de veiculação. Em geral leva menos de um minuto; esta página se atualiza sozinha." },
  recusado: { label: "Arte recusada", text: "A arte não pode ser veiculada. Nada foi cobrado. Você pode fazer uma nova reserva com outra arte." },
  aguardando_pagamento: { label: "Aguardando pagamento", text: "A arte foi aprovada. Pague até o vencimento para garantir a vaga; depois disso ela é liberada." },
  agendado: { label: "Pago · aguardando a data de início", text: "Tudo certo. O anúncio entra na programação sozinho no primeiro dia do período." },
  no_ar: { label: "No ar", text: "O anúncio está passando nas telas escolhidas. As exibições abaixo são enviadas pelas próprias telas." },
  encerrado: { label: "Encerrado", text: "O período contratado terminou. Obrigado por anunciar com a Bluemotion." },
  expirado: { label: "Reserva expirada", text: "O pagamento não foi identificado no prazo e a vaga foi liberada. Faça uma nova reserva se quiser." },
  cancelado: { label: "Cancelado", text: "Esta reserva foi cancelada." },
};

export default async function OrderPage({ params }: { params: Promise<{ token: string }> }) {
  const { token } = await params;
  const v = await bookingByToken(getDb(), token);
  if (!v) notFound();
  const { booking: b, screens, plays, phase, review } = v;
  const ph = PHASE[phase] ?? PHASE.em_analise;
  const totalPlays = plays.reduce((a, p) => a + p.plays, 0);
  return (
    <div className="mx-auto max-w-3xl space-y-5">
      {phase === "em_analise" && <AutoRefresh seconds={5} />}
      <p className="text-sm text-ink-3"><Link href="/anuncie" className="hover:text-ink">Telas de LED</Link> / Reserva #{b.number}</p>
      <div className="rounded-[var(--radius-panel)] border border-line bg-panel p-5">
        <p className="text-sm font-semibold text-motion-dark" data-testid="fase">{ph.label}</p>
        <p className="mt-1 text-sm text-ink-2">{ph.text}</p>
        {phase === "recusado" && review?.motivos?.length ? <ul className="mt-3 list-disc pl-5 text-sm text-rec">{review.motivos.map((m) => <li key={m}>{m}</li>)}</ul> : null}
        {phase === "aguardando_pagamento" && b.invoiceUrl && (
          <a href={b.invoiceUrl} target="_blank" rel="noopener noreferrer" className="mt-4 inline-flex h-10 items-center rounded-[var(--radius-control)] bg-motion px-4 text-sm font-semibold text-white">Pagar {formatBRL(b.totalCents)} (Pix, boleto ou cartão)</a>
        )}
        {b.paymentDueDate && phase === "aguardando_pagamento" && <p className="mt-2 text-xs text-ink-3">Vencimento: {formatDate(b.paymentDueDate)}</p>}
      </div>
      <div className="grid gap-5 sm:grid-cols-[1fr_200px]">
        <div className="rounded-[var(--radius-panel)] border border-line bg-panel p-5 text-sm">
          <p><b>{b.advertiserName}</b> · {b.category}</p>
          <p className="mt-1 text-ink-2">{b.adDescription}</p>
          <p className="mt-3">Período: {formatDate(b.startDate)} a {formatDate(b.endDate)} ({b.weeks} semana{b.weeks > 1 ? "s" : ""})</p>
          <ul className="mt-2 space-y-1">{screens.map((s) => <li key={s.id} className="flex justify-between gap-3"><span>{s.name} · {s.point}</span><span className="tabular">{formatBRL(s.priceCents)}</span></li>)}</ul>
          <p className="mt-2 border-t border-line pt-2 text-right font-semibold tabular">Total {formatBRL(b.totalCents)}</p>
        </div>
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img src={`/api/midia/arte/${b.id}?t=${encodeURIComponent(token)}`} alt="Arte enviada" className="w-full rounded-[var(--radius-panel)] border border-line bg-black object-contain" />
      </div>
      {b.status === "pago" && (
        <div className="rounded-[var(--radius-panel)] border border-line bg-panel p-5 text-sm">
          <p className="font-semibold">Exibições registradas pelas telas: <span className="tabular">{totalPlays.toLocaleString("pt-BR")}</span></p>
          {plays.length === 0 ? <p className="mt-1 text-ink-2">Ainda não há exibições registradas.</p> : (
            <ul className="mt-2 space-y-1">{plays.map((p) => <li key={`${p.screenId}${p.day}`} className="flex justify-between"><span>{formatDate(p.day)} · {screens.find((s) => s.id === p.screenId)?.name}</span><span className="tabular">{p.plays}</span></li>)}</ul>
          )}
        </div>
      )}
      <p className="text-xs text-ink-3">Guarde o endereço desta página: ele é o acompanhamento da sua reserva.</p>
    </div>
  );
}
