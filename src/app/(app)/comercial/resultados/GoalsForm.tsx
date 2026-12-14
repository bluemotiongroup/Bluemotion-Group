"use client";
import { ActionForm } from "@/components/forms";
import { Field, Input } from "@/components/ui";
import { setGoalsAction } from "./actions";

type Goals = { newOpportunities: number | null; proposalsSent: number | null; contractsWon: number | null; contractsValueCents: number | null; receivedCents: number | null } | null;
const brl = (c: number | null | undefined) => (c === null || c === undefined ? "" : (c / 100).toLocaleString("pt-BR", { minimumFractionDigits: 2 }));

export function GoalsForm({ month, goals, showMoney }: { month: string; goals: Goals; showMoney: boolean }) {
  return (
    <ActionForm action={setGoalsAction.bind(null, month)} submitLabel="Salvar metas do mês">
      {(e) => (
        <div className="grid gap-3 sm:grid-cols-3 lg:grid-cols-5">
          <Field label="Novas oportunidades" error={e.newOpportunities}><Input name="newOpportunities" inputMode="numeric" defaultValue={goals?.newOpportunities ?? ""} /></Field>
          <Field label="Propostas enviadas" error={e.proposalsSent}><Input name="proposalsSent" inputMode="numeric" defaultValue={goals?.proposalsSent ?? ""} /></Field>
          <Field label="Contratos fechados" error={e.contractsWon}><Input name="contractsWon" inputMode="numeric" defaultValue={goals?.contractsWon ?? ""} /></Field>
          {showMoney && <Field label="Valor fechado (R$)" error={e.contractsValueCents}><Input name="contractsValueCents" inputMode="decimal" defaultValue={brl(goals?.contractsValueCents)} /></Field>}
          {showMoney && <Field label="Dinheiro recebido (R$)" error={e.receivedCents}><Input name="receivedCents" inputMode="decimal" defaultValue={brl(goals?.receivedCents)} /></Field>}
        </div>
      )}
    </ActionForm>
  );
}
