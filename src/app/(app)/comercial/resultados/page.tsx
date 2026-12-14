import Link from "next/link";
import { ChevronLeft, ChevronRight } from "lucide-react";
import { requirePage } from "@/server/web/session";
import { getDb } from "@/server/db/client";
import { can } from "@/server/auth/rbac";
import { currentMonthSaoPaulo, getCommercialResults } from "@/server/modules/commercial-results";
import { ButtonLink, Notice, PageHeader, Panel, Stat } from "@/components/ui";
import { ACTIVITY_TYPES, formatBRL } from "@/lib/format";
import { GoalsForm } from "./GoalsForm";

export const metadata = { title: "Resultados comerciais" };

function shift(month: string, d: number) {
  const [y, m] = month.split("-").map(Number);
  const t = y * 12 + (m - 1) + d;
  return `${Math.floor(t / 12)}-${String((t % 12) + 1).padStart(2, "0")}`;
}

function goalNote(value: number | null, goal: number | null | undefined, money = false) {
  if (goal === null || goal === undefined) return "Meta não definida";
  if (value === null) return null;
  const pct = goal > 0 ? Math.round((value / goal) * 100) : null;
  return `Meta: ${money ? formatBRL(goal) : goal}${pct !== null ? ` · ${pct}%` : ""}`;
}

export default async function ResultsPage({ searchParams }: { searchParams: Promise<{ mes?: string }> }) {
  const actor = await requirePage("crm.view");
  const sp = await searchParams;
  const month = sp.mes && /^\d{4}-(0[1-9]|1[0-2])$/.test(sp.mes) ? sp.mes : currentMonthSaoPaulo();
  const r = await getCommercialResults(getDb(), actor, month);
  const raw = new Date(`${month}-15T12:00:00`).toLocaleDateString("pt-BR", { month: "long", year: "numeric" });
  const label = raw.charAt(0).toUpperCase() + raw.slice(1);
  const g = r.goals;

  return (
    <div className="space-y-6">
      <PageHeader title="Resultados comerciais"
        subtitle={<><Link href="/comercial" className="hover:text-ink">Comercial</Link> · cada etapa medida separadamente: atividade não é faturamento{r.onlyMine ? " · mostrando as suas oportunidades" : ""}</>}
        actions={<div className="flex items-center gap-1">
          <ButtonLink variant="ghost" href={`/comercial/resultados?mes=${shift(month, -1)}`} aria-label="Mês anterior"><ChevronLeft size={16} /></ButtonLink>
          <span className="min-w-36 text-center text-sm font-semibold">{label}</span>
          <ButtonLink variant="ghost" href={`/comercial/resultados?mes=${shift(month, 1)}`} aria-label="Próximo mês"><ChevronRight size={16} /></ButtonLink>
        </div>} />

      <Panel title="Do esforço ao dinheiro">
        <ol className="grid gap-5 sm:grid-cols-2 xl:grid-cols-6">
          <li><Stat label="1 · Atividade registrada" value={r.activity.total} note={r.activity.agentTasksDone !== null ? `${r.activity.agentTasksDone} tarefa(s) concluída(s) pelos agentes` : "contatos, reuniões e anotações"} /></li>
          <li><Stat label="2 · Oportunidades abertas no mês" value={r.opportunities.created} note={goalNote(r.opportunities.created, g?.newOpportunities)} /></li>
          <li><Stat label="3 · Propostas enviadas" value={r.proposalsSent.n ?? "—"} note={r.proposalsSent.valueCents !== null ? formatBRL(r.proposalsSent.valueCents) : goalNote(r.proposalsSent.n, g?.proposalsSent)} /></li>
          <li><Stat label="4 · Em negociação agora" value={r.negotiation.n} note={r.negotiation.valueCents !== null ? `${formatBRL(r.negotiation.valueCents)} estimados` : undefined} /></li>
          <li><Stat label="5 · Contratos fechados" value={r.won.n} tone={r.won.n > 0 ? "done" : undefined} note={goalNote(r.won.n, g?.contractsWon)} /></li>
          <li><Stat label="6 · Dinheiro recebido" value={r.received.valueCents !== null ? formatBRL(r.received.valueCents) : "—"} tone={(r.received.valueCents ?? 0) > 0 ? "done" : undefined}
            note={r.showMoney ? goalNote(r.received.valueCents, g?.receivedCents, true) ?? undefined : "Sem permissão para valores"} /></li>
        </ol>
        <p className="mt-5 text-xs text-ink-3">&quot;Dinheiro recebido&quot; soma só os recebimentos registrados nas oportunidades fechadas. Contrato fechado não é tratado como pago.</p>
      </Panel>

      <div className="grid gap-6 lg:grid-cols-2">
        <Panel title="Atividade por tipo">
          {r.activity.byType.length === 0 ? <p className="text-sm text-ink-2">Nenhuma atividade registrada neste mês.</p> : (
            <ul className="space-y-1.5 text-sm">{r.activity.byType.sort((a, b) => b.n - a.n).map((a) => (
              <li key={a.type} className="flex justify-between gap-4"><span>{ACTIVITY_TYPES[a.type] ?? a.type}</span><span className="tabular font-semibold">{a.n}</span></li>
            ))}</ul>
          )}
        </Panel>
        <Panel title="Funil e contratos">
          <ul className="space-y-1.5 text-sm">
            <li className="flex justify-between gap-4"><span>Oportunidades abertas hoje</span><span className="tabular font-semibold">{r.opportunities.openNow}{r.opportunities.openValueCents !== null && ` · ${formatBRL(r.opportunities.openValueCents)}`}</span></li>
            {r.won.estimatedValueCents !== null && <li className="flex justify-between gap-4"><span>Valor estimado das oportunidades fechadas</span><span className="tabular font-semibold">{formatBRL(r.won.estimatedValueCents)}</span></li>}
            {r.won.acceptedProposals !== null && <li className="flex justify-between gap-4"><span>Propostas aceitas no mês</span><span className="tabular font-semibold">{r.won.acceptedProposals}{r.won.acceptedValueCents !== null && ` · ${formatBRL(r.won.acceptedValueCents)}`}</span></li>}
            {r.showMoney && g?.contractsValueCents != null && <li className="flex justify-between gap-4"><span>Meta de valor fechado</span><span className="tabular font-semibold">{formatBRL(g.contractsValueCents)}</span></li>}
          </ul>
        </Panel>
      </div>

      <Panel title="Metas do mês">
        {can(actor, "company.manage") ? <GoalsForm month={month} goals={g} showMoney={r.showMoney} />
          : g ? <p className="text-sm text-ink-2">Metas definidas pela direção. Elas aparecem ao lado de cada etapa acima.</p>
          : <Notice tone="pending">A direção ainda não definiu metas para este mês.</Notice>}
      </Panel>
    </div>
  );
}
